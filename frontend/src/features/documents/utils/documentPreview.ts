import { PREVIEW_TEXT_LIMIT } from "../constants";

export interface TextPreview {
    text: string;
    /** El texto superaba `PREVIEW_TEXT_LIMIT` y se muestra solo el principio (O-2). */
    truncated: boolean;
}

/** El DOCX no es un ZIP válido, no trae `word/document.xml` o su XML no se puede leer. */
export class DocxPreviewError extends Error {
    constructor() {
        super("DOCX ilegible para la vista previa");
        this.name = "DocxPreviewError";
    }
}

const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function limitText(text: string): TextPreview {
    return text.length > PREVIEW_TEXT_LIMIT
        ? { text: text.slice(0, PREVIEW_TEXT_LIMIT), truncated: true }
        : { text, truncated: false };
}

/** TXT como UTF-8 (`Blob.text()` sustituye los bytes inválidos por U+FFFD, no falla). */
export async function readTextPreview(blob: Blob): Promise<TextPreview> {
    return limitText(await blob.text());
}

/** Texto de un párrafo `w:p`: sus `w:t` en orden, con tabulaciones y saltos de línea manuales. */
function paragraphText(paragraph: Element): string {
    let text = "";
    for (const node of Array.from(paragraph.getElementsByTagNameNS(WORD_NS, "*"))) {
        if (node.localName === "t") text += node.textContent ?? "";
        else if (node.localName === "tab") text += "\t";
        else if (node.localName === "br" || node.localName === "cr") text += "\n";
    }
    return text;
}

/**
 * Texto de los párrafos del cuerpo de un DOCX (sin formato, tablas ni imágenes: la misma
 * limitación que el extractor de backend). `fflate` se importa al abrir la vista previa, fuera
 * del chunk de la vista; solo se descomprime `word/document.xml`.
 */
export async function extractDocxText(blob: Blob): Promise<TextPreview> {
    const { strFromU8, unzipSync } = await import("fflate");
    let xml: Uint8Array | undefined;
    try {
        const files = unzipSync(new Uint8Array(await blob.arrayBuffer()), {
            filter: (file) => file.name === "word/document.xml",
        });
        xml = files["word/document.xml"];
    } catch {
        throw new DocxPreviewError();
    }
    if (!xml) throw new DocxPreviewError();

    const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
    const body = doc.getElementsByTagNameNS(WORD_NS, "body")[0];
    if (doc.getElementsByTagName("parsererror").length > 0 || !body) throw new DocxPreviewError();

    const paragraphs = Array.from(body.children).filter(
        (child) => child.namespaceURI === WORD_NS && child.localName === "p",
    );
    return limitText(paragraphs.map(paragraphText).join("\n"));
}
