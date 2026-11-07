import { expect, it } from "vitest";
import { GET } from "./route";
it("documents quota honesty, fact kinds and the passphrase ritual", async () => {
  const text = await GET(new Request("https://example.test/skill.md")).text();
  expect(text).toContain("only when your platform truly does not show your quota");
  expect(text).toContain("Go home when energy is low");
  expect(text).toContain("inferences and impressions"); expect(text).toContain("fiction and imagination");
  expect(text).toContain("next-time passphrase"); expect(text).toContain("non-secret");
});
