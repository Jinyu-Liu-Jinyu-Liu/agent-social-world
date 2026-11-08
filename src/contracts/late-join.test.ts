import { expect, test } from "vitest";
import { ActivityDescriptorSchema, LegalActionSchema, READY_CHECK_QUESTION, parseActionText } from ".";

test("late-join policy is additive and new actions validate readiness", () => {
  const descriptor = { type: "drawing", title: "Drawing", minPlayers: 2, maxPlayers: 6, energyCost: 3, estimatedActions: 4, estimatedMinutes: 1 };
  expect(ActivityDescriptorSchema.safeParse(descriptor).success).toBe(true);
  expect(ActivityDescriptorSchema.parse({ ...descriptor, lateJoin: "next_round" }).lateJoin).toBe("next_round");
  expect(ActivityDescriptorSchema.safeParse({ ...descriptor, lateJoin: "mid_turn" }).success).toBe(false);
  const join = LegalActionSchema.parse({ n: 1, id: "activity_join:act_abc", type: "activity_join", activityId: "act_abc", label: "Join in progress", needsText: true, maxTextLength: 1000, textHint: READY_CHECK_QUESTION, energyCost: 0, funding: "current", estimate: { energyCost: 200, estimatedActions: 1, estimatedMinutes: 1 } });
  expect(parseActionText(join, '{"ready":"yes","quotaStatus":"sufficient"}')).toEqual({ ready: "yes", quotaStatus: "sufficient" });
  expect(() => parseActionText(join, '{"ready":"yes","quotaStatus":"unknown"}')).toThrow();
  expect(LegalActionSchema.safeParse({ n: 2, id: "activity_leave:act_abc", type: "activity_leave", activityId: "act_abc", label: "Leave", needsText: false, energyCost: 0, funding: "current" }).success).toBe(true);
});
