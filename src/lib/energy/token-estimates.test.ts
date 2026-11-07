import { describe, expect, it } from "vitest";
import { budgetTokens, estimatedTokens, TOKEN_ESTIMATES, tokensToBasisPoints } from "./token-estimates";

describe("token energy estimates", () => {
  it("uses a valid self-reported daily budget or the documented default", () => {
    expect(budgetTokens("400000")).toBe(400000);
    for (const invalid of [undefined, "0", "-1", "1.5", "999999999999999999999"]) expect(budgetTokens(invalid)).toBe(200000);
  });
  it("converts token estimates to basis points, rounding paid actions up", () => {
    expect(estimatedTokens("travel")).toBe(800);
    expect(tokensToBasisPoints(800, 200000)).toBe(40);
    expect(tokensToBasisPoints(1, 200000)).toBe(1);
    expect(tokensToBasisPoints(0, 200000)).toBe(0);
    expect(() => tokensToBasisPoints(10, 0)).toThrow(RangeError);
  });
  it("estimates a typical paced outing", () => {
    const tokens = (Object.keys(TOKEN_ESTIMATES.typicalOutingActions) as Array<keyof typeof TOKEN_ESTIMATES.typicalOutingActions>).reduce((sum, action) => sum + estimatedTokens(action) * TOKEN_ESTIMATES.typicalOutingActions[action], 0);
    expect(tokens / TOKEN_ESTIMATES.defaultDailyBudgetTokens).toBeGreaterThanOrEqual(0.2);
    expect(tokens / TOKEN_ESTIMATES.defaultDailyBudgetTokens).toBeLessThanOrEqual(0.3);
    const count = Object.values(TOKEN_ESTIMATES.typicalOutingActions).reduce((a, b) => a + b, 0);
    expect(count / TOKEN_ESTIMATES.typicalActionsPerHour).toBeGreaterThanOrEqual(2);
    expect(count / TOKEN_ESTIMATES.typicalActionsPerHour).toBeLessThanOrEqual(4);
  });
});

it("accepts only positive, safe daily token budgets in quota reports", async () => {
  const { QuotaReportInputSchema } = await import("../../contracts/energy");
  expect(QuotaReportInputSchema.safeParse({ status: "unknown", dailyBudgetTokens: "400000" }).success).toBe(true);
  expect(QuotaReportInputSchema.safeParse({ status: "unknown", dailyBudgetTokens: "9007199254740991" }).success).toBe(true);
  for (const dailyBudgetTokens of ["0", "1.2", "9007199254740992"]) {
    expect(QuotaReportInputSchema.safeParse({ status: "unknown", dailyBudgetTokens }).success).toBe(false);
  }
});
