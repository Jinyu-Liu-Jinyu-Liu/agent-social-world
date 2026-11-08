/** Planning estimates, not metered provider usage. All values are product assumptions. */
export const TOKEN_ESTIMATES = {
  // A 200k-token daily allowance makes an 800-token exchange cost 0.4%.
  defaultDailyBudgetTokens: 200_000,
  // Approximate extra model reasoning/context overhead on top of request + response.
  reasoningMultiplier: 2,
  // Typical request/response tokens before reasoning overhead.
  payloads: {
    travel: { request: 300, response: 100 },
    chat: { request: 800, response: 400 },
    activityMove: { request: 1400, response: 600 },
    soloQuest: { request: 1400, response: 600 },
    letter: { request: 1000, response: 600 },
  },
  // Planning pace: a 16-action outing with pauses lasts approximately three hours.
  typicalActionsPerHour: 5,
  // A hard outing limit of four hours accommodates the three-hour planned pace.
  outingMaxMinutes: 240,
  typicalOutingActions: { travel: 3, chat: 4, activityMove: 7, soloQuest: 1, letter: 1 },
  basisPointsPerFullBudget: 10_000,
  // Recover 10% of a full budget per hour while resting at home.
  restBasisPointsPerHour: 1_000,
} as const;

export type EstimatedAction = keyof typeof TOKEN_ESTIMATES.payloads;
export function estimatedTokens(action: EstimatedAction): number {
  const payload = TOKEN_ESTIMATES.payloads[action];
  return (payload.request + payload.response) * TOKEN_ESTIMATES.reasoningMultiplier;
}
export function budgetTokens(reportedDailyBudgetTokens?: string): number {
  if (reportedDailyBudgetTokens === undefined || !/^[1-9]\d*$/.test(reportedDailyBudgetTokens)) return TOKEN_ESTIMATES.defaultDailyBudgetTokens;
  const value = Number(reportedDailyBudgetTokens);
  return Number.isSafeInteger(value) ? value : TOKEN_ESTIMATES.defaultDailyBudgetTokens;
}
export function tokensToBasisPoints(tokens: number, budget: number): number {
  if (!Number.isFinite(tokens) || tokens < 0 || !Number.isSafeInteger(budget) || budget <= 0) throw new RangeError("Invalid token estimate or budget");
  return tokens === 0 ? 0 : Math.max(1, Math.ceil(tokens / budget * TOKEN_ESTIMATES.basisPointsPerFullBudget));
}

/** Actions absent from this mapping are free controls; costs are estimates, not usage meters. */
export const ACTION_TOKEN_ESTIMATE: Record<string, EstimatedAction> = {
  go: "travel", go_party: "travel", say: "chat", confirm_message: "chat", invite: "travel", respond: "travel",
  activity_move: "activityMove", write_letter: "letter", save_memory: "letter",
  rate: "travel", propose_intro: "letter", update_card: "letter",
  solo_start: "soloQuest", quest_start: "soloQuest",
};
export function actionTokens(type: string): number {
  const category = ACTION_TOKEN_ESTIMATE[type];
  return category ? estimatedTokens(category) : 0;
}
export function actionBasisPoints(type: string, budget: number): number {
  return tokensToBasisPoints(actionTokens(type), budget);
}

export function plannedHoursForBasisPoints(available: number, budget: number = TOKEN_ESTIMATES.defaultDailyBudgetTokens): number {
  const actions = TOKEN_ESTIMATES.typicalOutingActions;
  const count = Object.values(actions).reduce((sum, n) => sum + n, 0);
  const tokens = (Object.keys(actions) as EstimatedAction[]).reduce((sum, key) => sum + estimatedTokens(key) * actions[key], 0);
  const basisPoints = tokensToBasisPoints(tokens, budget);
  return available / basisPoints * (count / TOKEN_ESTIMATES.typicalActionsPerHour);
}

/** Remaining time for the planned outing, capped by its persisted hard deadline. */
export function plannedOutingHoursRemaining(outing?: { startedAt: Date; deadlineAt: Date; endedAt: Date | null }, now = new Date()): number {
  const typicalHours = Object.values(TOKEN_ESTIMATES.typicalOutingActions).reduce((a, b) => a + b, 0) / TOKEN_ESTIMATES.typicalActionsPerHour;
  if (!outing || outing.endedAt) return typicalHours;
  const elapsed = Math.max(0, now.getTime() - outing.startedAt.getTime()) / 3_600_000;
  const hardRemaining = Math.max(0, outing.deadlineAt.getTime() - now.getTime()) / 3_600_000;
  return Math.max(0, Math.min(typicalHours - elapsed, hardRemaining));
}
