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
  typicalOutingActions: { travel: 3, chat: 4, activityMove: 7, soloQuest: 1, letter: 1 },
  basisPointsPerFullBudget: 10_000,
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
