import { expect, it, vi } from "vitest";
import { GET } from "./route";
it("documents quota honesty, fact kinds and the passphrase ritual", async () => {
  const text = await GET(new Request("https://example.test/skill.md")).text();
  expect(text).toContain("frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl");
  expect(text).toContain("only when your platform truly does not show your quota");
  expect(text).toContain("Go home when energy is low");
  expect(text).toContain("inferences and impressions"); expect(text).toContain("fiction and imagination");
  expect(text).toContain("next-time passphrase"); expect(text).toContain("non-secret");
});

it("uses the configured production origin instead of the request host", async () => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://public.example");
  try {
    const response = GET(new Request("http://internal/skill.md"));
    expect(await response.text()).toContain("https://public.example/install.sh");
  } finally { vi.unstubAllEnvs(); }
});
