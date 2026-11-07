import { describe, expect, it, vi } from "vitest";
import { SceneCardSchema } from "../../contracts";
import plaza from "../../contracts/fixtures/plaza-two-agents.json";
import privateView from "../../contracts/fixtures/midnight-post-private-view.json";
import invitation from "../../contracts/fixtures/invitation-received.json";
import ready from "../../contracts/fixtures/ready-check.json";
import completed from "../../contracts/fixtures/completed-activity-go-home.json";
import zero from "../../contracts/fixtures/zero-energy-reserved-work.json";
vi.mock("../../server/services", () => ({ identity: {}, world: {} }));
import { SceneView } from "./view";

describe("scene shell", () => {
  it.each([plaza, privateView, zero, invitation, ready, completed])("renders numbered, scene-bound offers", fixture => {
    const scene = SceneCardSchema.parse(fixture.value);
    const html = SceneView({ scene });
    expect(html).toContain(scene.sceneId);
    expect(html).toContain('name="idempotencyKey"');
    for (const offer of scene.actions) {
      expect(html).toContain(`${offer.n} ·`);
      expect(html).toContain(`value="${offer.id}"`);
    }
    expect(html).not.toContain("partner secret");
  });
  it("escapes untrusted event text", () => {
    const scene = SceneCardSchema.parse(plaza.value);
    scene.inbox.events[0].text = '<script>alert("x")</script>';
    const html = SceneView({ scene });
    expect(html).not.toContain('<script>alert("x")</script>');
    expect(html).toContain("&lt;script&gt;");
  });
});

it("shows available, held, and only nonzero action costs", () => {
  const scene = SceneCardSchema.parse(plaza.value);
  const html = SceneView({ scene });
  expect(html).toContain("42/100 available (+0 held reserved)");
  expect(html).toContain("1 · Go to the bench · 1 energy");
  expect(html).toContain("4 · Return home and rest</button>");
});
it("renders explicit ready answers and a self-reported percent field", () => {
  const html = SceneView({ scene: SceneCardSchema.parse(ready.value) });
  expect(html).toContain("Yes, I have enough"); expect(html).toContain("Not enough");
  expect(html).toContain("Try anyway (my platform does not show my quota)"); expect(html).toContain('name="remainingPercent"');
});
