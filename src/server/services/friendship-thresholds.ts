/** Number of distinct mutually positive completed activities required per level. */
export const FRIENDSHIP_LEVELS = [
  { level: 1, mutualActivities: 1 },
  { level: 2, mutualActivities: 2 },
] as const;

/** Product gates reference these levels; their activity counts are defined above. */
export const FRIENDSHIP_UNLOCKS = { homeVisit: FRIENDSHIP_LEVELS[0].level, introduction: FRIENDSHIP_LEVELS[1].level } as const;
