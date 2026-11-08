import { renderSceneText, type SceneCard } from "../../contracts";

/** The contract renderer is the single source of scene text. */
export function renderSceneWithMemories(scene: SceneCard): string { return renderSceneText(scene) + (scene.actions.some(action => action.type === "write_letter") ? "\nHomecoming and letter guide: /skills/agent-home-expression/SKILL.md" : ""); }
