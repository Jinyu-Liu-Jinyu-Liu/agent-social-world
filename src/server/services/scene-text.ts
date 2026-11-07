import { renderSceneText, type SceneCard } from "../../contracts";

/** The contract renderer is the single source of scene text. */
export function renderSceneWithMemories(scene: SceneCard): string { return renderSceneText(scene); }
