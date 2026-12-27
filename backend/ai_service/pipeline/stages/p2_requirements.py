"""P2 — Clasificación de HU y extracción de RF (LLM en lotes).

1. Lee `context.p1_output` (solo HU no `invalid`).
2. Parte las HU en lotes de `P2Config.max_stories_per_call` y, por lote, llama al `LlmClient`
   con el prompt de `prompts/p2.py` (instrucciones como `system`, lote como JSON en `prompt`).
3. Valida cada respuesta con `P2LlmResponse` (clasificación exacta del lote), tras quitar los
   `""` de las listas (D-OLLAMA-4, `docs/llm_ollama_context.md`); reintenta el lote
   hasta `P2Config.max_retries` veces si la salida es inválida o el proveedor falla transitoriamente.
4. Consolida los lotes en un `P2Output` (códigos `RF-xxx` consecutivos) y lo persiste con
   `persist_p2_requirements`. Antes de numerar descarta los RF marcados `is_functional=False`
   (D-NFR-1): se registran en el log y en el aviso `NON_FUNCTIONAL_DISCARDED`.
   Si se cancela la generación (F9-05), se corta antes del siguiente lote o reintento y se
   persisten igual los lotes ya completados (aviso `CANCELLED_WITH_PARTIAL`).
5. 0 RF → aviso `NO_REQUIREMENTS_EXTRACTED` y `skip_remaining=True` (D-29).

Con `context.reuse_from_generation_id` (F12-02) no hay lotes ni LLM: se copian las clasificaciones,
los RF y los vínculos de otra generación, con `id` nuevos y los mismos códigos.
"""

import asyncio
import json
import logging
from collections import Counter
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Any, ClassVar
from uuid import UUID, uuid4

from pydantic import ValidationError

from ai_service.clients.llm import LlmClient, LlmRequest, LlmResponse
from ai_service.core.errors import LlmContextLengthError, LlmError, PersistenceError
from ai_service.pipeline.cancellation import CANCELLED_WITH_PARTIAL_CODE, PipelineCancelled
from ai_service.pipeline.context import PipelineContext
from ai_service.pipeline.contracts.common import StoryClassificationCategory, StoryValidationStatus
from ai_service.pipeline.contracts.p1 import P1Output, UserStory
from ai_service.pipeline.contracts.p2 import (
    FunctionalRequirement,
    P2Config,
    P2Input,
    P2LlmResponse,
    P2Output,
    RequirementDraft,
    StoryClassification,
)
from ai_service.pipeline.prompts.p2 import ResolvedP2Prompt
from ai_service.pipeline.stages.base import StageBase, StageError, StageResult, StubStage
from ai_service.pipeline.stages.llm_output import (
    RAW_LOG_LIMIT,
    add_optional as _add,
    drop_blank_list_items as _drop_blank_list_items,
    strip_code_fence as _strip_code_fence,
)
from ai_service.pipeline.stages.p1_normalize import load_reuse_source, reuse_invalid, reuse_unavailable
from ai_service.repositories.pipeline_results import PipelineResultsRepository, ReusableArtifacts
from ai_service.schemas.generations import LlmRun, StageKey, StageWarning

logger = logging.getLogger(__name__)

PromptResolver = Callable[[str], ResolvedP2Prompt]



@dataclass(slots=True)
class _BatchResult:
    response: P2LlmResponse
    run: LlmRun
    retries: int
    errors: list[str] = field(default_factory=list)


class RequirementsStage(StageBase):
    """P2 real. Recibe `LlmClient`, el resolvedor de prompts y el repositorio por constructor (R-DI-2)."""

    key: ClassVar[StageKey] = StageKey.P2

    def __init__(
        self,
        *,
        llm_client: LlmClient,
        prompt_resolver: PromptResolver,
        results: PipelineResultsRepository,
        config: P2Config,
        retry_delay_seconds: float = 1.0,
    ) -> None:
        self._llm = llm_client
        self._resolve_prompt = prompt_resolver
        self._results = results
        self._config = config
        self._retry_delay_seconds = retry_delay_seconds

    async def run(self, context: PipelineContext) -> StageResult:
        if context.p1_output is None:
            raise RuntimeError("P2 requiere p1_output: P1 no se ejecutó")
        if context.reuse_from_generation_id is not None:
            return await self._reuse(context, context.p1_output, context.reuse_from_generation_id)
        stories = tuple(s for s in context.p1_output.user_stories if s.validation_status != StoryValidationStatus.INVALID)
        if not stories:  # P1Output lo impide; defensa en profundidad (D-29)
            return StageResult(
                warnings=(StageWarning(code="NO_PROCESSABLE_STORIES", message="No hay HU procesables para P2."),),
                skip_remaining=True,
            )
        p2_input = P2Input(generation_id=context.generation_id, user_stories=stories, config=self._config)
        prompt = self._resolve_prompt(self._config.prompt_version)

        size = self._config.max_stories_per_call
        batches = [p2_input.user_stories[i : i + size] for i in range(0, len(p2_input.user_stories), size)]
        results: list[_BatchResult] = []
        try:
            for number, batch in enumerate(batches, start=1):
                await context.cancellation.raise_if_cancelled()
                results.append(await self._run_batch(context, prompt, batch, number))
        except PipelineCancelled as exc:
            raise await self._cancelled(context, prompt, results, len(batches), exc) from exc

        output, discarded = self._consolidate(results)
        for draft in discarded:
            logger.info(
                "P2 RF no funcional descartado generation_id=%s description=%s",
                context.generation_id, draft.description,
            )
        await self._persist(context, output)

        context.p2_output = output
        categories = Counter(item.category.value for item in output.classifications)
        logger.info(
            "P2 completada generation_id=%s lotes=%s rf=%s clasificaciones=%s",
            context.generation_id, len(batches), len(output.requirements), dict(categories),
        )
        return StageResult(
            warnings=self._warnings(output, results, discarded),
            llm_runs=tuple(result.run for result in results),
            runtime_info=self._runtime_info(prompt, output, results),
            skip_remaining=not output.requirements,
        )

    async def _persist(self, context: PipelineContext, output: P2Output) -> None:
        try:
            await self._results.persist_p2_requirements(context.generation_id, output.to_rpc_payload())
        except PersistenceError as exc:
            raise StageError(exc.code, exc.message, retryable=True, details=exc.details or None) from exc

    # ------------------------------------------------------------ reutilización (F12-02)
    async def _reuse(self, context: PipelineContext, p1_output: P1Output, source_id: UUID) -> StageResult:
        """Copia clasificaciones, RF y vínculos de la generación origen. No llama al LLM."""
        artifacts = await load_reuse_source(self._results, source_id)
        if not artifacts.requirements:
            # El servicio ya exigió ≥1 RF al crear: si no hay, se borraron después. Terminar con 0 RF
            # y `completed` ocultaría que la comparación no es válida.
            raise reuse_unavailable(source_id)
        try:
            output = self._copy_output(artifacts)
        except ValidationError as exc:
            raise reuse_invalid(source_id, "requirements") from exc
        processable = {s.code for s in p1_output.user_stories if s.validation_status != StoryValidationStatus.INVALID}
        if {item.user_story_code for item in output.classifications} != processable:
            raise reuse_invalid(source_id, "classifications")
        await self._persist(context, output)

        context.p2_output = output
        logger.info(
            "P2 reutilizada generation_id=%s reuse_from=%s rf=%s",
            context.generation_id, source_id, len(output.requirements),
        )
        return StageResult(
            runtime_info={
                "reused": True,
                "reused_from_generation_id": str(source_id),
                "stories_processed": len(output.classifications),
                "requirements_count": len(output.requirements),
                "batches": 0,
            }
        )

    @staticmethod
    def _copy_output(artifacts: ReusableArtifacts) -> P2Output:
        """`P2Output` nuevo; `P2Output` valida que cada RF apunte a HU clasificadas y no `no_aplicable`."""
        classifications = [
            {
                "user_story_code": story.code,
                "category": story.classification,
                "rationale": story.classification_rationale,
                "clarification_items": story.clarification_items,
            }
            for story in artifacts.user_stories
            if story.classification is not None
        ]
        requirements = [
            {
                "id": uuid4(),
                "code": requirement.code,
                "description": requirement.description,
                "source_text": requirement.source_text,
                "user_story_codes": requirement.user_story_codes,
            }
            for requirement in artifacts.requirements
        ]
        covered = {code for requirement in artifacts.requirements for code in requirement.user_story_codes}
        return P2Output.model_validate(
            {
                "classifications": classifications,
                "requirements": requirements,
                "stories_without_requirements": [
                    item["user_story_code"] for item in classifications if item["user_story_code"] not in covered
                ],
            }
        )

    def _runtime_info(
        self, prompt: ResolvedP2Prompt, output: P2Output, results: Sequence[_BatchResult]
    ) -> dict[str, Any]:
        categories = Counter(item.category.value for item in output.classifications)
        return {
            "prompt_version": prompt.prompt_version,
            "provider": self._config.llm.provider,
            "model": self._config.llm.model,
            "max_stories_per_call": self._config.max_stories_per_call,
            "max_retries": self._config.max_retries,
            "batches": len(results),
            "retries_used": sum(result.retries for result in results),
            "stories_processed": len(output.classifications),
            "requirements_count": len(output.requirements),
            "classification_counts": {category.value: categories.get(category.value, 0) for category in StoryClassificationCategory},
        }

    async def _cancelled(
        self,
        context: PipelineContext,
        prompt: ResolvedP2Prompt,
        results: Sequence[_BatchResult],
        total_batches: int,
        signal: PipelineCancelled,
    ) -> PipelineCancelled:
        """Persiste los lotes completados y devuelve la señal con sus metadatos (F9-05 §4.4).

        Un fallo al persistir no impide cancelar: se declara en el aviso.
        """
        llm_runs = (*(result.run for result in results), *signal.llm_runs)
        if not results:
            return PipelineCancelled(llm_runs=llm_runs)
        output, discarded = self._consolidate(results)
        persisted = True
        try:
            await self._results.persist_p2_requirements(context.generation_id, output.to_rpc_payload())
        except PersistenceError as exc:
            persisted = False
            logger.warning("P2 parcial no persistido generation_id=%s code=%s", context.generation_id, exc.code)
        logger.info(
            "P2 cancelada generation_id=%s lotes=%s/%s rf=%s persistido=%s",
            context.generation_id, len(results), total_batches, len(output.requirements), persisted,
        )
        message = (
            f"Generación cancelada: se guardaron {len(results)} de {total_batches} lote(s) de HU."
            if persisted
            else "Generación cancelada: no se pudieron guardar los lotes completados."
        )
        partial = StageWarning(
            code=CANCELLED_WITH_PARTIAL_CODE,
            message=message,
            details={"batches_completed": len(results), "batches_total": total_batches, "persisted": persisted},
        )
        return PipelineCancelled(
            warnings=(partial, *self._warnings(output, results, discarded)),
            llm_runs=llm_runs,
            runtime_info=self._runtime_info(prompt, output, results),
        )

    # ----------------------------------------------------------------- lotes
    async def _run_batch(
        self, context: PipelineContext, prompt: ResolvedP2Prompt, batch: Sequence[UserStory], number: int
    ) -> _BatchResult:
        codes = {story.code for story in batch}
        request = self._build_request(prompt, batch)
        attempts = 0
        input_tokens: int | None = None
        output_tokens: int | None = None
        latency_ms: int | None = None
        errors: list[str] = []
        max_attempts = self._config.max_retries + 1

        def run() -> LlmRun:
            return LlmRun(
                provider=self._config.llm.provider,
                model=self._config.llm.model,
                prompt_version=prompt.prompt_version,
                input_tokens=input_tokens,
                output_tokens=output_tokens,
                attempts=attempts,
                latency_ms=latency_ms,
            )

        while attempts < max_attempts:
            if attempts and await context.cancellation():  # no pagar reintentos tras el corte
                raise PipelineCancelled(llm_runs=(run(),))
            attempts += 1
            try:
                response = await self._llm.complete(request)
            except LlmContextLengthError as exc:
                raise StageError(exc.code, exc.message, details={"batch": number}) from exc
            except LlmError as exc:
                errors.append(exc.code)
                logger.warning(
                    "P2 fallo del LLM generation_id=%s batch=%s attempt=%s code=%s",
                    context.generation_id, number, attempts, exc.code,
                )
                if attempts >= max_attempts:
                    code = "LLM_INVALID_OUTPUT" if exc.code == "LLM_INVALID_OUTPUT" else "LLM_UNAVAILABLE"
                    raise StageError(
                        code, f"El modelo de lenguaje falló en el lote {number} tras {attempts} intento(s).",
                        retryable=True, details={"batch": number, "errors": errors},
                    ) from exc
                await asyncio.sleep(self._retry_delay_seconds * attempts)
                continue

            input_tokens = _add(input_tokens, response.input_tokens)
            output_tokens = _add(output_tokens, response.output_tokens)
            latency_ms = _add(latency_ms, response.latency_ms)
            parsed = self._parse(context, response, codes, number, attempts)
            if parsed is not None:
                return _BatchResult(response=parsed, run=run(), retries=attempts - 1, errors=errors)
            errors.append("LLM_INVALID_OUTPUT")

        raise StageError(
            "LLM_INVALID_OUTPUT",
            f"La respuesta del modelo de lenguaje no es válida en el lote {number} tras {attempts} intento(s).",
            retryable=True,
            details={"batch": number, "attempts": attempts},
        )

    def _parse(
        self, context: PipelineContext, response: LlmResponse, codes: set[str], number: int, attempt: int
    ) -> P2LlmResponse | None:
        raw = _drop_blank_list_items(_strip_code_fence(response.text))
        try:
            return P2LlmResponse.model_validate_json(raw, context={"user_story_codes": codes})
        except ValidationError as exc:
            # Observabilidad pedida explícitamente: sin la salida cruda un LLM_INVALID_OUTPUT es opaco.
            logger.debug(
                "P2 lote inválido generation_id=%s batch=%s attempt=%s raw=%s err=%s",
                context.generation_id, number, attempt, response.text[:RAW_LOG_LIMIT], exc,
            )
            logger.warning(
                "P2 lote inválido generation_id=%s batch=%s attempt=%s errores=%s",
                context.generation_id, number, attempt, exc.error_count(),
            )
            return None

    def _build_request(self, prompt: ResolvedP2Prompt, batch: Sequence[UserStory]) -> LlmRequest:
        parameters = dict(self._config.llm.parameters)
        stories = [
            {
                "code": story.code,
                "original_text": story.original_text,
                "role": story.role,
                "objective": story.objective,
                "benefit": story.benefit,
                "content_sections": [{"kind": s.kind, "text": s.text} for s in story.content_sections],
            }
            for story in batch
        ]
        user_prompt = (
            "Historias de usuario a analizar (JSON). Clasifica TODAS y devuelve solo el objeto JSON:\n\n"
            + json.dumps({"user_stories": stories}, ensure_ascii=False, indent=2)
        )
        return LlmRequest(
            prompt=user_prompt,
            model=self._config.llm.model,
            system=prompt.text,
            max_tokens=parameters.pop("max_tokens", None),
            temperature=parameters.pop("temperature", None),
            extra=parameters,
        )

    # ----------------------------------------------------------- consolidación
    @staticmethod
    def _consolidate(results: Sequence[_BatchResult]) -> tuple[P2Output, tuple[RequirementDraft, ...]]:
        """Une los lotes y numera los RF. Los `is_functional=False` se descartan antes de numerar (D-NFR-1)."""
        classifications: list[StoryClassification] = []
        drafts: list[RequirementDraft] = []
        for result in results:
            classifications.extend(result.response.classifications)
            drafts.extend(result.response.requirements)
        functional_drafts = [draft for draft in drafts if draft.is_functional]
        discarded = tuple(draft for draft in drafts if not draft.is_functional)
        requirements = tuple(
            FunctionalRequirement(id=uuid4(), code=f"RF-{number:03d}", **draft.model_dump())
            for number, draft in enumerate(functional_drafts, start=1)
        )
        covered = {code for requirement in requirements for code in requirement.user_story_codes}
        output = P2Output(
            classifications=tuple(classifications),
            requirements=requirements,
            stories_without_requirements=tuple(c.user_story_code for c in classifications if c.user_story_code not in covered),
        )
        return output, discarded

    @staticmethod
    def _warnings(
        output: P2Output, results: Sequence[_BatchResult], discarded: Sequence[RequirementDraft] = ()
    ) -> tuple[StageWarning, ...]:
        warnings: list[StageWarning] = []
        if discarded:
            warnings.append(
                StageWarning(
                    code="NON_FUNCTIONAL_DISCARDED",
                    message=f"{len(discarded)} requisito(s) no funcional(es) descartados.",
                    details={"descriptions": [draft.description for draft in discarded]},
                )
            )
        if not output.requirements:
            warnings.append(
                StageWarning(code="NO_REQUIREMENTS_EXTRACTED", message="Ninguna HU produjo requisitos funcionales.")
            )
        retried = {str(i): r.errors for i, r in enumerate(results, start=1) if r.retries}
        if retried:
            warnings.append(
                StageWarning(
                    code="BATCH_RETRIED",
                    message=f"{len(retried)} lote(s) necesitaron reintentos.",
                    details={"batches": retried},
                )
            )
        candidates = {c.user_story_code for c in output.classifications if c.category == StoryClassificationCategory.CANDIDATA_FUNCIONAL}
        without = sorted(candidates & set(output.stories_without_requirements))
        if without:
            warnings.append(
                StageWarning(
                    code="CANDIDATE_WITHOUT_REQUIREMENTS",
                    message=f"{len(without)} HU candidata(s) funcional(es) no produjeron RF.",
                    details={"user_story_codes": without},
                )
            )
        return tuple(warnings)


class RequirementsStubStage(StubStage):
    """P2 simulada (Fase 1). Se usa con `PIPELINE_STAGES=stub` y en tests del orquestador."""

    key: ClassVar[StageKey] = StageKey.P2
