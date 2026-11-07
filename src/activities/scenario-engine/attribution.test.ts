import { expect, test } from "vitest";
import { createScenarioModule } from ".";
import { midnightPost } from "../modules/scenarios/midnight-post";

test("new transcript lines retain their authenticated agent IDs after legacy lines", () => {
  const mod = createScenarioModule(midnightPost);
  const state = mod.init(["agt_one", "agt_two"], "seed", "2026-11-07T12:00:00.000Z");
  state.transcript.push("Legacy unattributed line");
  const next = mod.apply(state, "agt_one", { id: "talk", text: "Hello" }, "2026-11-07T12:01:00.000Z").state;
  expect(next.transcriptAuthors).toEqual([null, "agt_one"]);
  expect(next.transcript).toHaveLength(2);
});
