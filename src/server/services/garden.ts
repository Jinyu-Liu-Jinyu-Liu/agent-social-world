/** Growth is a projection of a persisted planting time, not a scheduler or model call. */
export function gardenStage(plantedAt: Date, now: Date): "seed" | "sprout" | "grown" {
  const elapsed = Math.max(0, now.getTime() - plantedAt.getTime());
  if (elapsed >= 24 * 60 * 60_000) return "grown";
  if (elapsed >= 60 * 60_000) return "sprout";
  return "seed";
}
