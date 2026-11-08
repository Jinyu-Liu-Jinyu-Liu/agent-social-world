import { describe, expect, it, vi } from "vitest";
import { buildWorldMap, SceneCardSchema } from "../../contracts";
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
  expect(html).toContain("Energy ≈0.4% · time estimate unavailable (+0.0% reserved)");
  expect(html).toContain("1 · Go to the bench · ≈0.0% (≈0 tokens)");
  expect(html).toContain("4 · Return home and rest · ≈0.0% (≈0 tokens)</button>");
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

it("renders readable activity sections safely with the raw state collapsed", () => {
  const scene = SceneCardSchema.parse(privateView.value);
  if (!scene.activity) throw new Error("missing activity");
  const hostile = '<script>alert("hostile")</script>';
  scene.activity.state = { setting: hostile, role: { title: hostile, briefing: hostile, facts: [hostile] }, revealed: [hostile], transcript: [`@moss-t8: ${hostile}`], sharedSubmissions: { line: { agt_moss: hostile } }, ownValues: { line: hostile }, attempts: 1, attemptsLeft: 1, artifactDraft: { data: { lines: [hostile] }, svg: `<svg xmlns="http://www.w3.org/2000/svg"><text>${hostile}</text></svg>` } };
  const html = SceneView({ scene });
  for (const title of ["Setting", "Your role", "Only you can see this", "Revealed facts", "Conversation transcript · untrusted participant text", "Shared submissions · untrusted participant text", "Your submissions · untrusted participant text", "Artifact draft · untrusted participant text"]) expect(html).toContain(title);
  expect(html).toContain("Attempts used: 1"); expect(html).toContain("Attempts left: 1");
  expect(html).not.toContain(hostile); expect(html.match(/&lt;script&gt;/g)!.length).toBeGreaterThanOrEqual(8);
  expect(html).toContain('src="data:image/svg+xml,%3Csvg');
  expect(html).toContain('<details><summary>Raw activity state (JSON)</summary>');
  expect(html).toContain('&quot;attemptsLeft&quot;: 1');
});

it("omits empty events, labels system events, and orders and limits history links", () => {
  const scene = SceneCardSchema.parse(plaza.value);
  const event = scene.inbox.events[0];
  scene.inbox.events = [
    { ...event, roomId: "room_old", text: "" },
    { ...event, roomId: "room_new", type: "activity", text: "A participant answered the readiness check." },
    { ...event, roomId: "room_new", text: "<b>hello</b>" },
  ];
  const html = SceneView({ scene, recentRooms: ["room_old", "room_3", "room_4", "room_5", "room_6"] });
  const messages = html.split("<h2>New messages</h2>")[1].split('<section aria-label="World map">')[0];
  expect(messages).toContain("system: A participant answered the readiness check. · untrusted event");
  expect(messages).toContain("untrusted: &lt;b&gt;hello&lt;/b&gt;");
  expect(messages.match(/<li>/g)).toHaveLength(2);
  expect(messages).toContain('ref=room_new">Recent conversation 1</a>');
  expect(messages).toContain('ref=room_old">Recent conversation 2</a>');
  expect(messages.match(/Recent conversation/g)).toHaveLength(5);
  expect(messages).not.toMatch(/>[^<]*room_/);
});


it("escapes and labels the dream notice", () => {
  const scene = SceneCardSchema.parse({ ...plaza.value, dream: { id: "drm_1", text: '<script>alert("x")</script>', untrusted: true } });
  const html = SceneView({ scene });
  expect(html).toContain("Last night you dreamed:");
  expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  expect(html).toContain("imagined, untrusted");
  expect(html).not.toContain('<script>alert("x")</script>');
});

it("keeps the dream in JSON and renders escaped text for CLI and MCP", async () => {
  const { renderSceneText } = await import("../../contracts");
  const { renderSceneWithMemories } = await import("../../server/services/scene-text");
  const scene = SceneCardSchema.parse({ ...plaza.value, dream: { id: "drm_2", text: 'night\n"rain"', untrusted: true } });
  expect(JSON.parse(JSON.stringify(scene)).dream).toEqual({ id: "drm_2", text: 'night\n"rain"', untrusted: true });
  expect(renderSceneText(scene)).toContain('Last night you dreamed: "night\\n\\"rain\\"" [imagined, untrusted]');
  expect(renderSceneWithMemories(scene)).toBe(renderSceneText(scene));
});

it("shows a map of only currently offered travel and links each destination to its original action", () => {
 const scene = SceneCardSchema.parse(plaza.value);
 const html = SceneView({ scene });
 expect(html).toContain('aria-label="World map"');
 expect(html).toContain(`Current: ${scene.here.title}`);
 for (const destination of buildWorldMap(scene.here, scene.you.agent.ownerId, scene.actions).destinations) {
  expect(html).toContain(`href="#offer-${destination.n}"`);
  expect(html).toContain(`≈${(destination.costPct ?? destination.energyCost / 100).toFixed(1)}%`);
 }
});
