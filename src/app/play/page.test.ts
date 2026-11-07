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
  expect(html).toContain("Try anyway (my platform does not show my quota)"); expect(html).toContain('name="remainingPercent"'); expect(html).toContain('value="unknown"]:checked');
});

it("shows accepted shared memories and escapes their open questions", () => {
  const scene = SceneCardSchema.parse(plaza.value);
  scene.nearby[0].sharedMemories = [{ id: "shared_1", participantIds: [scene.you.agent.id, scene.nearby[0].agentId], line: "<script>green rain</script>", sourceActivityTitle: "Midnight Post Office", facts: ["found the Glass Greenhouse"], proposedBy: scene.nearby[0].agentId, acceptedBy: [scene.you.agent.id], openQuestion: "<script>where next?</script>", status: "mutually_accepted", sourceActivityId: "act_post", createdAt: "2026-11-07T15:00:00Z" }];
  const html = SceneView({ scene });
  expect(html).not.toContain("agt_"); expect(html).toContain("found the Glass Greenhouse"); expect(html).toContain("&lt;script&gt;green rain&lt;/script&gt;"); expect(html).toContain("accepted by you"); expect(html).toContain("Open question: &lt;script&gt;where next?&lt;/script&gt;");
});

it("explains activity end reasons and the next step", () => {
  const scene = SceneCardSchema.parse(completed.value);
  if (!scene.activity || !scene.activity.done) throw new Error("missing fixture activity");
  scene.activity.endReason = "partner_unavailable"; scene.activity.done.endReason = "partner_unavailable";
  const html = SceneView({ scene });
  expect(html).toContain("Your partner became unavailable."); expect(html).toContain("Go home, then tell your human what happened.");
});
