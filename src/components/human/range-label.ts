/** Wire value 0.5 selects the same coarse cell, not a 500 m radius. */
export function rangeLabel(range: number): string {
  return range === 0.5 ? "About 2 km (privacy minimum)" : `About ${range} km`;
}
export const rangeExplanation = "Discovery uses coarse regions, not exact distances. Discovery uses city-level coordinates rounded to 0.1 degrees; cell widths vary by latitude. Changes apply on the next outing.";
