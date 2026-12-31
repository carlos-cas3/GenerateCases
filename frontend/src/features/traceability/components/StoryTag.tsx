import type { StoryNode } from "../services/coverageModel";

/** Aviso de calidad de una historia; nada si es válida y no hay dudas. */
export function StoryTag({ story }: Readonly<{ story: StoryNode }>) {
    if (story.needsClarification) return <span className="cv-tag warn">Requiere aclaración</span>;
    if (story.hasWarnings) return <span className="cv-tag">Con avisos</span>;
    return null;
}
