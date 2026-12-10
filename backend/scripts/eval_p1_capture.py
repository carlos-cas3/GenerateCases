r"""Banco de evaluación offline de P1 (F10-01 §4.1): captura y beneficio por versión de reglas.

Reutiliza la segmentación real de P1 (`NormalizeStage.segment`, con su identificación de bloque
y el parser puro `p1_statement`) sin servidor, sin Supabase y sin LLM. Por cada documento y cada
versión imprime una línea `clave=valor`:

    doc=US21 version=v2 historias=115 capturadas=113 fragmentos=2 con_beneficio=… missing_benefit=…

Uso:
    py scripts/eval_p1_capture.py                       # datasets/pyunml/calibration_doc_*.txt
    py scripts/eval_p1_capture.py tests/fixtures/p1_variantes.txt --versions v2 v4
    py scripts/eval_p1_capture.py --detail              # lista fragmentos y HU sin beneficio

Los `.txt` de PyUNML son datos de terceros y no se commitean (`datasets/README.md`); en CI
solo existe el fixture sintético `tests/fixtures/p1_variantes.txt`.
"""

from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ai_service.config import Settings  # noqa: E402
from ai_service.pipeline.contracts.p1 import P1Config, P1Output  # noqa: E402
from ai_service.pipeline.stages import NormalizeStage, StageError  # noqa: E402
from ai_service.pipeline.stages.p1_normalize import PREAMBLE_REASON  # noqa: E402
from ai_service.pipeline.stages.p1_statement import SUPPORTED_RULES_VERSIONS  # noqa: E402

BACKEND = Path(__file__).resolve().parent.parent
DEFAULT_GLOB = "datasets/pyunml/calibration_doc_*.txt"
_DOC_LABEL = re.compile(r"calibration_doc_(\w+)$")


@dataclass(frozen=True, slots=True)
class CaptureRow:
    doc: str
    version: str
    historias: int
    capturadas: int
    fragmentos: int
    con_beneficio: int
    missing_benefit: int

    def line(self) -> str:
        return (
            f"doc={self.doc} version={self.version} historias={self.historias} "
            f"capturadas={self.capturadas} fragmentos={self.fragmentos} "
            f"con_beneficio={self.con_beneficio} missing_benefit={self.missing_benefit}"
        )


def _stage(version: str) -> NormalizeStage:
    defaults = Settings.model_fields
    config = P1Config(
        rules_version=version,
        language=defaults["p1_language"].default,
        story_delimiter_pattern=defaults["p1_story_delimiter_pattern"].default,
        max_story_chars=defaults["p1_max_story_chars"].default,
    )
    # `segment` es puro: solo usa la configuración; los puertos de E/S no se tocan.
    return NormalizeStage(documents=None, storage=None, extractor=None, results=None, config=config)  # type: ignore[arg-type]


def segment(text: str, version: str) -> tuple[P1Output | None, int]:
    """`(salida, bloques)`; la salida es `None` si P1 muere con `NO_STORIES_FOUND`."""
    stage = _stage(version)
    try:
        return stage.segment(text)
    except StageError as exc:
        if exc.code != "NO_STORIES_FOUND":
            raise
        return None, int(exc.details["blocks_found"])


def evaluate(text: str, version: str, doc: str) -> CaptureRow:
    output, blocks = segment(text, version)
    if output is None:
        return CaptureRow(doc, version, blocks, 0, blocks, 0, 0)
    stories = output.user_stories
    fragments = [f for f in output.unresolved_fragments if f.reason != PREAMBLE_REASON]
    missing = sum(any(i.rule_code == "MISSING_BENEFIT" for i in s.issues) for s in stories)
    return CaptureRow(
        doc=doc,
        version=version,
        historias=blocks,
        capturadas=len(stories),
        fragmentos=len(fragments),
        con_beneficio=sum(s.benefit is not None for s in stories),
        missing_benefit=missing,
    )


def detail(text: str, version: str) -> list[str]:
    output, _ = segment(text, version)
    if output is None:
        return ["  (NO_STORIES_FOUND)"]
    lines = [
        f"  fragmento pos={f.position}: {' '.join(f.text.split())[:160]}"
        for f in output.unresolved_fragments
        if f.reason != PREAMBLE_REASON
    ]
    lines += [f"  sin_beneficio {s.code}: {s.normalized_text[:160]}" for s in output.user_stories if s.benefit is None]
    return lines


def doc_label(path: Path) -> str:
    match = _DOC_LABEL.match(path.stem)
    return match.group(1) if match else path.stem


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("docs", nargs="*", type=Path, help=f"documentos .txt (default: {DEFAULT_GLOB})")
    parser.add_argument("--versions", nargs="+", default=sorted(SUPPORTED_RULES_VERSIONS))
    parser.add_argument("--detail", action="store_true", help="lista fragmentos y HU sin beneficio")
    args = parser.parse_args(argv)

    docs = args.docs or sorted(BACKEND.glob(DEFAULT_GLOB))
    if not docs:
        print(f"No hay documentos en {DEFAULT_GLOB} (datos locales, no se commitean).", file=sys.stderr)
        return 2
    for path in docs:
        text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
        for version in args.versions:
            print(evaluate(text, version, doc_label(path)).line())
            if args.detail:
                print("\n".join(detail(text, version)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
