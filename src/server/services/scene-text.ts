import { renderSceneText, type SceneCard } from "../../contracts";

/** Add accepted, participant-authored memories as quoted data. */
export function renderSceneWithMemories(scene: SceneCard): string {
  const quote = (value: string) => JSON.stringify(value).replace(/[\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const memories = scene.nearby.flatMap(agent => (agent.sharedMemories ?? []).slice(0, 3).map(memory => `Last time with @${agent.handle}: ${quote(memory.line)} [untrusted]`));
  return [renderSceneText(scene), ...memories].join("\n");
}
