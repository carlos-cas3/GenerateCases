"""Convierte user stories de PyUNML (cp1252, una HU por línea) al formato
markdown ``##`` que espera P1 (docs/prompts_fases/Fase 4/plantilla_hu.md).

Lee ``RAW`` y escribe ``OUT`` (fijos abajo; hoy ``raw/US28.txt`` ->
``calibration_doc_US28.txt``, el held-out de F10-01 §11.5). Para regenerar otro
doc del corpus, editar esas dos líneas; procedencia y sha256 de cada doc en
``docs/calibracion_resultados/bitacora/p1.md``. La extensión es
``.txt`` porque la subida de documentos solo acepta TXT/PDF/DOCX por extensión
(ver ``ai_service/services/documents.py``).

Uso::

    python backend/datasets/pyunml/convert.py
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw" / "US28.txt"
OUT = HERE / "calibration_doc_US28.txt"


def main() -> None:
    text = RAW.read_text(encoding="cp1252")
    stories = [line.strip() for line in text.splitlines() if line.strip()]
    blocks = [f"## Historia {i}\n{story}" for i, story in enumerate(stories, start=1)]
    OUT.write_text("\n\n".join(blocks) + "\n", encoding="utf-8")
    print(f"{len(stories)} historias -> {OUT}")


if __name__ == "__main__":
    main()
