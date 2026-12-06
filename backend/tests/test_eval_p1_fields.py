"""Auditoría offline de campos de P1 (F10-02 §4.1) sobre el fixture sintético commiteable."""

from pathlib import Path

import pytest

from scripts.eval_p1_fields import FLAG_NAMES, SHEET_COLUMNS, collect, field_flags, main, sample, summary

FIXTURE = Path(__file__).parent / "fixtures" / "p1_variantes.txt"


def _text() -> str:
    return FIXTURE.read_text(encoding="utf-8")


def test_collect_v3_rows_are_exact() -> None:
    rows, blocks = collect(_text(), "v3", "fixture")

    assert blocks == 11
    assert [(r.code, r.role, r.objective, r.benefit, r.marker, r.flags) for r in rows] == [
        ("HU-001", "bibliotecario", "retirar un artículo del repositorio cuando el autor lo solicite", None, None, ()),
        ("HU-002", "equipo de soporte", "exportar los registros", "revisarlos sin conexión", "para", ()),
        ("HU-003", "investigador", "recopilar mis publicaciones en un único sitio", "pueda difundir mi trabajo",
         "de modo que", ()),
        ("HU-004", "analista", "datos clínicos", "poder analizarlos", "para", ("objetivo_vacio_o_corto",)),
        ("HU-005", "paciente", "poder renovar mis recetas de medicamentos", None, None, ()),
        ("HU-006", "persona queriendo ayuda", "contactar al soporte", "resuelvan mi incidencia", "para que", ()),
        ("HU-007", "administrador", "bloquear cuentas inactivas", "reducir riesgos", "con el fin de", ()),
        ("HU-008", "usuario invitado", "ver el catálogo sin registrarme", "decidir si me registro", "para", ()),
        ("HU-009", "cliente", "cancelar el pedido que ya no quiero", "recuperar el dinero", "para",
         ("verbo_deseo_en_objetivo",)),
        ("HU-010", "médico", "redactar recetas para pacientes", None, None, ()),
    ]
    assert rows[8].line() == (
        'doc=fixture version=v3 code=HU-009 pos=9 flags=verbo_deseo_en_objetivo marcador="para" '
        'rol="cliente" objetivo="cancelar el pedido que ya no quiero" beneficio="recuperar el dinero"'
    )


def test_summary_by_version() -> None:
    rows_v2, blocks = collect(_text(), "v2", "fixture")
    rows_v3, _ = collect(_text(), "v3", "fixture")

    assert summary(rows_v2, blocks, "v2", "fixture") == (
        "resumen doc=fixture version=v2 historias=11 rol_con_coma=0 rol_vacio_o_largo=0 "
        "verbo_deseo_en_objetivo=0 objetivo_vacio_o_corto=1 beneficio_contiene_para=0 "
        "beneficio_contiene_como=0 beneficio_igual_objetivo=0 sospechosas_union=1"
    )
    assert summary(rows_v3, blocks, "v3", "fixture").endswith(
        "verbo_deseo_en_objetivo=1 objetivo_vacio_o_corto=1 beneficio_contiene_para=0 "
        "beneficio_contiene_como=0 beneficio_igual_objetivo=0 sospechosas_union=2"
    )


@pytest.mark.parametrize(
    ("role", "objective", "benefit", "expected"),
    [
        ("analista", "exportar los registros", "revisarlos", ()),
        ("analista, jefe", "exportar los registros", None, ("rol_con_coma",)),
        (None, "exportar los registros", None, ("rol_vacio_o_largo",)),
        ("uno dos tres cuatro cinco seis siete ocho", "exportar los registros", None, ("rol_vacio_o_largo",)),
        ("uno dos tres cuatro cinco seis siete", "exportar los registros", None, ()),
        ("analista", "ver lo que deseamos ver", None, ("verbo_deseo_en_objetivo",)),
        ("analista", "ver datos", None, ("objetivo_vacio_o_corto",)),
        ("analista", "exportar los registros", "usarlos para auditar", ("beneficio_contiene_para",)),
        ("analista", "exportar los registros", "usarlos como copia", ("beneficio_contiene_como",)),
        ("analista", "exportar los registros", "Exportar los registros", ("beneficio_igual_objetivo",)),
        ("analista", "exportar los registros", "comparar y separar", ()),  # sin falsos «para»
    ],
)
def test_field_flags(role, objective, benefit, expected) -> None:
    assert field_flags(role, objective, benefit) == expected


def test_no_stories_found_yields_no_rows() -> None:
    assert collect("## Notas\nSin historias aquí.\n", "v3", "vacio") == ([], 1)


def test_sample_keeps_all_flagged_and_is_reproducible() -> None:
    rows, _ = collect(_text(), "v3", "fixture")

    first = sample(rows, 3, seed=7)
    again = sample(rows, 3, seed=7)

    assert [r.code for r in first] == [r.code for r in again]
    assert len(first) == 5
    assert {"HU-004", "HU-009"} <= {r.code for r in first}
    assert [r.position for r in first] == sorted(r.position for r in first)
    assert len(sample(rows, 99, seed=7)) == len(rows)  # pide más limpias de las que hay


def test_main_dump_and_sample_with_sheet(capsys, tmp_path) -> None:
    assert main([str(FIXTURE), "--versions", "v2", "v3"]) == 0
    lines = capsys.readouterr().out.splitlines()
    assert sum(line.startswith("resumen ") for line in lines) == 2
    assert sum(line.startswith("doc=") for line in lines) == 15  # 5 HU en v2 + 10 en v3

    sheet = tmp_path / "muestra.tsv"
    assert main([str(FIXTURE), "--sample", "3", "--seed", "7", "--sheet", str(sheet)]) == 0
    out = capsys.readouterr().out.splitlines()
    assert "muestra seed=7 sospechosas=2 limpias=3 total=5 de=10" in out
    rows = sheet.read_text(encoding="utf-8-sig").splitlines()
    assert rows[0].split("\t") == list(SHEET_COLUMNS)
    assert len(rows) == 6


def test_sheet_requires_sample(tmp_path) -> None:
    with pytest.raises(SystemExit):
        main([str(FIXTURE), "--sheet", str(tmp_path / "x.tsv")])


def test_flag_names_are_the_probe_heuristics() -> None:
    assert FLAG_NAMES == (
        "rol_con_coma", "rol_vacio_o_largo", "verbo_deseo_en_objetivo", "objetivo_vacio_o_corto",
        "beneficio_contiene_para", "beneficio_contiene_como", "beneficio_igual_objetivo",
    )
