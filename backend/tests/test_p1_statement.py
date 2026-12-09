"""Parser puro de la declaración canónica (`p1_statement`), en especial P1 v3 (`issue_v3_p1.md` §6.1, §6.3)."""

from uuid import uuid4

import pytest
from pydantic import ValidationError

from ai_service.pipeline.contracts.common import StoryValidationStatus
from ai_service.pipeline.contracts.p1 import UserStory
from ai_service.pipeline.stages.p1_statement import (
    SUPPORTED_RULES_VERSIONS,
    MarkerCandidate,
    ParsedStatement,
    find_candidates,
    parse_statement,
)

PREFIX = "Como usuario, quiero exportar los datos"


def _v3(statement: str, **kwargs) -> ParsedStatement:
    parsed = parse_statement(statement, "v3", **kwargs)
    assert parsed is not None
    return parsed


def test_supported_versions() -> None:
    assert SUPPORTED_RULES_VERSIONS == {"v1", "v2", "v3", "v4"}  # v4: F10-03


def test_unknown_version_is_rejected() -> None:
    with pytest.raises(ValueError, match="P1_RULES_VERSION"):
        parse_statement("Como usuario, quiero entrar", "v9")


@pytest.mark.parametrize(
    ("tail", "objective", "benefit", "marker", "strength"),
    [
        (", para que haya menos discrepancias", "exportar los datos", "haya menos discrepancias", "para que", "strong"),
        (
            " con el fin de que otro equipo los analice",
            "exportar los datos", "otro equipo los analice", "con el fin de que", "strong",
        ),
        (" con el objetivo de evitar errores", "exportar los datos", "evitar errores", "con el objetivo de", "strong"),
        (
            " con la finalidad de que se registre",
            "exportar los datos", "se registre", "con la finalidad de que", "strong",
        ),
        (
            " a fin de que se reduzcan los tiempos",
            "exportar los datos", "se reduzcan los tiempos", "a fin de que", "strong",
        ),
        (" para no perder datos", "exportar los datos", "no perder datos", "para", "weak"),
        (" para usarlas en Excel", "exportar los datos", "usarlas en Excel", "para", "weak"),
        (" para revisarlo más tarde", "exportar los datos", "revisarlo más tarde", "para", "weak"),
        (" para enviarnos el resumen", "exportar los datos", "enviarnos el resumen", "para", "weak"),
        (
            ", de modo que pueda elevar el perfil de mi trabajo",
            "exportar los datos", "pueda elevar el perfil de mi trabajo", "de modo que", "weak",
        ),
        (
            ", de manera que se garantice la seguridad",
            "exportar los datos", "se garantice la seguridad", "de manera que", "weak",
        ),
        (
            ", de forma que se procese correctamente",
            "exportar los datos", "se procese correctamente", "de forma que", "weak",
        ),
    ],
)
def test_v3_lexicon(tail: str, objective: str, benefit: str, marker: str, strength: str) -> None:
    parsed = _v3(PREFIX + tail)
    assert (parsed.role, parsed.objective, parsed.benefit) == ("usuario", objective, benefit)
    assert (parsed.benefit_marker, parsed.benefit_strength, parsed.other_markers) == (marker, strength, ())


@pytest.mark.parametrize(
    "statement",
    [
        "Como usuario, quiero guardar el archivo para el administrador",
        "Como usuario, quiero guardar el archivo para los usuarios",
        "Como usuario, quiero registrar gastos con el fin de lucro",
        "Como usuario, quiero cerrar la cuenta a fin de cuentas",
        "Como usuario, quiero ver el menú de modo claro",
        "Como usuario, quiero ver el menú de manera ordenada",
        "Como paciente, quiero poder renovar mis recetas de medicamentos",  # US27-H6, sin marcador
    ],
)
def test_v3_without_benefit(statement: str) -> None:
    parsed = _v3(statement)
    expected_objective = statement.split("quiero ", 1)[1]
    assert parsed.objective == expected_objective
    assert (parsed.benefit, parsed.benefit_marker, parsed.benefit_strength, parsed.other_markers) == (
        None, None, None, (),
    )


def test_porque_is_disabled_by_default() -> None:
    statement = (
        "Como miembro de la facultad de Cornell, quiero que los elementos que he depositado aparezcan "
        "en los primeros lugares de Google, porque ese es mi boleto al estrellato"
    )
    disabled = _v3(statement)
    assert (disabled.benefit, disabled.benefit_marker) == (None, None)

    enabled = _v3(statement, enable_porque=True)  # US21-H32
    assert enabled.objective == "que los elementos que he depositado aparezcan en los primeros lugares de Google"
    assert enabled.benefit == "ese es mi boleto al estrellato"
    assert (enabled.benefit_marker, enabled.benefit_strength) == ("porque", "weak")


@pytest.mark.parametrize(
    ("statement", "objective", "benefit", "marker", "strength"),
    [
        (
            "Como miembro de la facultad, quiero recopilar mis publicaciones en un único punto de acceso, "
            "de modo que pueda elevar el perfil de mi trabajo",
            "recopilar mis publicaciones en un único punto de acceso",
            "pueda elevar el perfil de mi trabajo", "de modo que", "weak",
        ),  # US21-H11
        (
            "Como administrador de DB / IR, quiero ver la lista de suscriptores para un informe específico "
            "con el fin de investigar las quejas de informes faltantes",
            "ver la lista de suscriptores para un informe específico",
            "investigar las quejas de informes faltantes", "con el fin de", "strong",
        ),  # US21-H22
        (
            "Como administrador del sistema, quiero que todos los datos se almacenen en una base de datos central, "
            "para que haya menos discrepancias entre los departamentos",
            "que todos los datos se almacenen en una base de datos central",
            "haya menos discrepancias entre los departamentos", "para que", "strong",
        ),  # US24-H6
        (
            "Como médico, quiero que las enfermeras solo tengan un control parcial sobre los registros médicos "
            "del paciente, para que no eliminen accidentalmente datos importantes",
            "que las enfermeras solo tengan un control parcial sobre los registros médicos del paciente",
            "no eliminen accidentalmente datos importantes", "para que", "strong",
        ),  # US27-H17
    ],
)
def test_v3_corpus_examples(statement: str, objective: str, benefit: str, marker: str, strength: str) -> None:
    parsed = _v3(statement)
    assert (parsed.objective, parsed.benefit, parsed.benefit_marker, parsed.benefit_strength) == (
        objective, benefit, marker, strength,
    )


def test_same_level_last_wins() -> None:
    parsed = _v3("Como usuario, quiero filtrar datos para revisar errores para corregirlos")
    assert (parsed.objective, parsed.benefit) == ("filtrar datos para revisar errores", "corregirlos")
    assert (parsed.benefit_marker, parsed.other_markers) == ("para", ("para",))


def test_level_1_beats_later_level_3() -> None:
    parsed = _v3("Como usuario, quiero exportar, para que el equipo lo vea, para revisarlo luego")
    assert (parsed.objective, parsed.benefit) == ("exportar", "el equipo lo vea, para revisarlo luego")
    assert (parsed.benefit_marker, parsed.other_markers) == ("para que", ("para",))


def test_level_3_beats_earlier_level_4() -> None:
    parsed = _v3("Como usuario, quiero exportar, de modo que pueda ver los datos para revisarlos")
    assert (parsed.objective, parsed.benefit) == ("exportar, de modo que pueda ver los datos", "revisarlos")
    assert (parsed.benefit_marker, parsed.other_markers) == ("para", ("de modo que",))


def test_level_3_beats_porque() -> None:
    parsed = _v3("Como usuario, quiero exportar porque lo pide auditoría para cumplir la norma", enable_porque=True)
    assert (parsed.objective, parsed.benefit) == ("exportar porque lo pide auditoría", "cumplir la norma")
    assert (parsed.benefit_marker, parsed.other_markers) == ("para", ("porque",))


def test_overlapping_candidates_are_dropped_from_other_markers() -> None:
    from ai_service.pipeline.stages import p1_statement

    chosen = MarkerCandidate(1, "strong", "para que", 10, 18)
    overlapped = MarkerCandidate(3, "weak", "para", 10, 14)
    other = MarkerCandidate(3, "weak", "para", 30, 34)
    candidates = [chosen, overlapped, other]

    assert p1_statement.select_candidate(candidates) is chosen
    assert p1_statement._overlaps(chosen, overlapped)
    assert not p1_statement._overlaps(chosen, other)


def test_marker_without_following_text_is_not_a_candidate() -> None:
    assert find_candidates("exportar los datos para que") == []
    parsed = _v3("Como usuario, quiero exportar los datos, para que.")
    assert (parsed.objective, parsed.benefit, parsed.benefit_marker) == ("exportar los datos, para que", None, None)


def test_case_accents_and_whitespace() -> None:
    parsed = _v3("COMO Usuario,  QUIERO   exportar los datos,\n  Con  El   Fin\nDe   Que   Él lo revise.")
    assert (parsed.role, parsed.objective, parsed.benefit) == ("Usuario", "exportar los datos", "Él lo revise")
    assert (parsed.benefit_marker, parsed.benefit_strength) == ("con el fin de que", "strong")

    accented = _v3("Como usuario, quiero exportar PARA Auditar más rápido")
    assert (accented.benefit, accented.benefit_marker) == ("Auditar más rápido", "para")


def test_final_period_is_removed() -> None:
    with_benefit = _v3("Como usuario, quiero exportar los datos, para revisarlos.")
    assert (with_benefit.objective, with_benefit.benefit) == ("exportar los datos", "revisarlos")
    without_benefit = _v3("Como usuario, quiero exportar los datos.")
    assert (without_benefit.objective, without_benefit.benefit) == ("exportar los datos", None)


@pytest.mark.parametrize("version", ["v1", "v2", "v3"])
def test_non_matching_statement_returns_none(version: str) -> None:
    assert parse_statement("Quiero cosas sin rol.", version) is None


@pytest.mark.parametrize("version", ["v1", "v2"])
def test_legacy_versions_do_not_report_markers(version: str) -> None:
    parsed = parse_statement("Como usuario, quiero exportar, para que lo vea el equipo.", version)
    assert parsed is not None
    assert parsed.benefit == "que lo vea el equipo"  # v1/v2 conservan el "que" inicial
    assert (parsed.benefit_marker, parsed.benefit_strength, parsed.other_markers) == (None, None, ())


# --------------------------------------------------------------- contrato (§6.3)
def _story(**overrides) -> UserStory:
    values = {
        "id": uuid4(),
        "code": "HU-001",
        "original_text": "## A\nComo usuario, quiero entrar, para trabajar.",
        "role": "usuario",
        "objective": "entrar",
        "benefit": "trabajar",
        "validation_status": StoryValidationStatus.VALID,
        "position": 1,
        **overrides,
    }
    return UserStory(**values)


def test_contract_accepts_consistent_marker_fields() -> None:
    story = _story(benefit_marker="para", benefit_strength="weak", other_markers=["de modo que", "de modo que"])
    assert story.other_markers == ("de modo que", "de modo que")
    assert isinstance(story.other_markers, tuple)


@pytest.mark.parametrize(
    "overrides",
    [
        {"benefit_marker": "para", "benefit_strength": "weak", "benefit": None},
        {"benefit_marker": "para", "benefit_strength": None},
        {"benefit_marker": None, "benefit_strength": "strong"},
        {"benefit_marker": "para", "benefit_strength": "medium"},
    ],
)
def test_contract_rejects_inconsistent_marker_fields(overrides: dict) -> None:
    with pytest.raises(ValidationError):
        _story(**overrides)


# --- F10-01: verbo marcador de la cabecera v3 (candidato A, D-5) ---------------------------


@pytest.mark.parametrize(
    ("statement", "role", "objective", "benefit", "marker"),
    [
        (  # US21-H9: «deseo» en vez de «quiero»; sin beneficio
            "Como miembro del personal de la biblioteca, deseo aplicar o eliminar un embargo de acceso a un "
            "artículo cuando el autor del artículo me lo solicite.",
            "miembro del personal de la biblioteca",
            "aplicar o eliminar un embargo de acceso a un artículo cuando el autor del artículo me lo solicite",
            None, None,
        ),
        (  # plural, estilo US28
            "Como equipo de soporte, queremos exportar los registros, para revisarlos sin conexión.",
            "equipo de soporte", "exportar los registros", "revisarlos sin conexión", "para",
        ),
        (
            "Como administrador, necesito bloquear cuentas inactivas con el fin de reducir riesgos.",
            "administrador", "bloquear cuentas inactivas", "reducir riesgos", "con el fin de",
        ),
        (
            "Como usuario invitado, me gustaría ver el catálogo sin registrarme, para decidir si me registro.",
            "usuario invitado", "ver el catálogo sin registrarme", "decidir si me registro", "para",
        ),
        (
            "Como clientes, deseamos pagar en cuotas, de modo que podamos comprar más.",
            "clientes", "pagar en cuotas", "podamos comprar más", "de modo que",
        ),
        (
            "Como auditor, requiero un registro de accesos, para que haya trazabilidad.",
            "auditor", "un registro de accesos", "haya trazabilidad", "para que",
        ),
    ],
)
def test_v3_header_accepts_wish_verb_variants(
    statement: str, role: str, objective: str, benefit: str | None, marker: str | None
) -> None:
    parsed = _v3(statement)
    assert (parsed.role, parsed.objective, parsed.benefit, parsed.benefit_marker) == (role, objective, benefit, marker)


def test_v3_header_does_not_split_on_inner_wish_verb() -> None:
    parsed = _v3("Como persona queriendo ayuda, quiero contactar al soporte, para que resuelvan mi incidencia.")
    assert (parsed.role, parsed.objective, parsed.benefit) == (
        "persona queriendo ayuda", "contactar al soporte", "resuelvan mi incidencia",
    )

    inner = _v3("Como cliente, deseo cancelar el pedido que ya no quiero, para recuperar el dinero.")
    assert (inner.role, inner.objective, inner.benefit) == (
        "cliente", "cancelar el pedido que ya no quiero", "recuperar el dinero",
    )


def test_v3_para_poder_is_weak_benefit() -> None:
    parsed = _v3("Como analista, quiero datos clínicos para poder analizarlos.")
    assert (parsed.objective, parsed.benefit, parsed.benefit_marker, parsed.benefit_strength) == (
        "datos clínicos", "poder analizarlos", "para", "weak",
    )


@pytest.mark.parametrize(
    "statement",
    [
        "Como usuario, deseo",  # sin objetivo
        "Como usuario deseo exportar los datos",  # sin coma tras el rol (fuera de la plantilla)
        "Como usuario, quisiera exportar los datos",  # verbo fuera de la clase admitida
        "Como usuario, desea exportar los datos",  # 3.ª persona: no es la voz de la HU
    ],
)
def test_v3_header_still_rejects_non_template(statement: str) -> None:
    assert parse_statement(statement, "v3") is None


@pytest.mark.parametrize("version", ["v1", "v2"])
def test_legacy_versions_still_require_quiero(version: str) -> None:
    # v1/v2 reproducen sondeos antiguos (§4.3): la variante «deseo» sigue sin reconocerse.
    assert parse_statement("Como cliente, deseo pagar en cuotas, para comprar más.", version) is None


# --- F10-03: v4, elección del corte objetivo/beneficio (issue_f10-03_corte_marcadores.md) ------
# Patrones de las 6 semillas de la auditoría F10-02 §11.4, parafraseados (no es texto de terceros).

SEED_CUTS = [
    # #6 / #26 (B): «tener + SN indefinido + para inf» completa al sustantivo → sin corte.
    (
        "Como coordinador, quiero tener un espacio común para reunir documentos del equipo.",
        "tener un espacio común para reunir documentos del equipo", None, None,
    ),
    (
        "Como gestor, quiero tener una herramienta para consultar el estado de los equipos.",
        "tener una herramienta para consultar el estado de los equipos", None, None,
    ),
    # #9 (D): «porque» activo en v4.
    (
        "Como autora, quiero que mis artículos aparezcan primero, porque así gano visibilidad.",
        "que mis artículos aparezcan primero", "así gano visibilidad", "porque",
    ),
    # #11 (E): la cola relativa «, que puedo aprovechar» sale del objetivo.
    (
        "Como visitante, quiero localizar guías sobre un área, que puedo aprovechar para preparar clases.",
        "localizar guías sobre un área", "preparar clases", "para",
    ),
    # #24 (B2): «de que X para Y, y que Z» sigue dentro de la subordinada → sin corte.
    (
        "Como responsable, quiero tener la garantía de que las réplicas se verifican para descubrir "
        "alteraciones, y que si aparecen hay forma de recuperarlas.",
        "tener la garantía de que las réplicas se verifican para descubrir alteraciones, y que si aparecen "
        "hay forma de recuperarlas",
        None, None,
    ),
    # #35 (C): «para que» temprano pierde ante «, de modo que» tardío.
    (
        "Como administradora, quiero ocultar campos para que los clientes no los vean, de modo que nadie "
        "acceda a datos ajenos.",
        "ocultar campos para que los clientes no los vean", "nadie acceda a datos ajenos", "de modo que",
    ),
]


@pytest.mark.parametrize(("statement", "objective", "benefit", "marker"), SEED_CUTS)
def test_v4_fixes_early_cut_seeds(statement: str, objective: str, benefit: str | None, marker: str | None) -> None:
    parsed = parse_statement(statement, "v4")
    assert parsed is not None
    assert (parsed.objective, parsed.benefit, parsed.benefit_marker) == (objective, benefit, marker)


@pytest.mark.parametrize(("statement", "objective", "benefit", "marker"), SEED_CUTS)
def test_v3_keeps_its_cut_on_seeds(statement: str, objective: str, benefit: str | None, marker: str | None) -> None:
    # v3 queda intacta (rollback P1_RULES_VERSION=v3): en las semillas sigue cortando distinto que v4.
    v3 = _v3(statement)
    assert (v3.objective, v3.benefit, v3.benefit_marker) != (objective, benefit, marker)


@pytest.mark.parametrize(
    ("statement", "objective", "benefit", "marker"),
    [
        # B no dispara: coma antes del «para» (finalidad) o verbo que no es de posesión.
        ("Como paciente, quiero tener una agenda, para poder ver mi próxima cita.",
         "tener una agenda", "poder ver mi próxima cita", "para"),
        ("Como bibliotecario, quiero mover una colección para poder atender la petición.",
         "mover una colección", "poder atender la petición", "para"),
        # B2 no dispara: sin «, y que» en el beneficio.
        ("Como responsable, quiero estar seguro de que se verifican las copias para descubrir alteraciones.",
         "estar seguro de que se verifican las copias", "descubrir alteraciones", "para"),
        # C no dispara: el marcador tardío es nivel 3 («para + inf»), no un conector de cláusula.
        ("Como docente, quiero exportar notas para que el analista pueda usarlas, para auditar.",
         "exportar notas", "el analista pueda usarlas, para auditar", "para que"),
        # C no dispara: el conector tardío no va precedido de coma.
        ("Como docente, quiero exportar notas para que el analista las revise de modo que nadie se queje.",
         "exportar notas", "el analista las revise de modo que nadie se queje", "para que"),
        # E no dispara: relativa de más de 3 palabras.
        ("Como visitante, quiero localizar guías, que puedo usar en mis clases, para preparar talleres.",
         "localizar guías, que puedo usar en mis clases", "preparar talleres", "para"),
        # Casos canónicos: igual que v3.
        ("Como analista, quiero exportar los registros para revisarlos sin conexión.",
         "exportar los registros", "revisarlos sin conexión", "para"),
        ("Como cliente, quiero recibir avisos, para saber si algo cambia.",
         "recibir avisos", "saber si algo cambia", "para"),
    ],
)
def test_v4_rules_do_not_fire_on_sound_cuts(statement: str, objective: str, benefit: str, marker: str) -> None:
    parsed = parse_statement(statement, "v4")
    assert parsed is not None
    assert (parsed.objective, parsed.benefit, parsed.benefit_marker) == (objective, benefit, marker)


def test_v4_has_porque_always_on_and_reports_coverage() -> None:
    statement = "Como editor, quiero exportar el catálogo, porque el comité lo pide."
    assert parse_statement(statement, "v4", enable_porque=False) == parse_statement(statement, "v4")
    parsed = parse_statement(statement, "v4")
    assert parsed is not None
    assert (parsed.benefit_marker, parsed.objective_coverage) == ("porque", 3 / 8)
    assert _v3(statement).benefit is None  # v3 sigue con «porque» desactivado por defecto


def test_coverage_is_none_without_cut_or_in_legacy_versions() -> None:
    assert _v3("Como usuario, quiero exportar los datos.").objective_coverage is None
    legacy = parse_statement("Como usuario, quiero exportar los datos para revisarlos.", "v2")
    assert legacy is not None and legacy.objective_coverage is None
