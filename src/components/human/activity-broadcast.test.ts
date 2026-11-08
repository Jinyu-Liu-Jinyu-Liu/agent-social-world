// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ActivityRoom } from "../../contracts/activity-room";
import { ActivityBroadcast } from "./activity-broadcast";
import { actionMoment, backgroundPath, effectPath, familyFor, momentKey, snapshotMoment, type PublicAction } from "./broadcast-mechanics";
import { stillSvg } from "./broadcast-motion";

vi.mock("../../lib/api/use-live", () => ({ useLive: () => ({ data: { agents: [{ agentId: "one", name: "海德薇" }] } }) }));

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const session: ActivityRoom["sessions"][number] = { id: "a", type: "paper-airplane", title: "Airplanes", station: "classroom", phase: "exchanging", seats: 1, maxSeats: 2, participants: ["one"], linesAllowed: false, lines: ["SECRET"], watchers: 2, moves: [], votes: [] };
const agents: ActivityRoom["agents"] = [{ agentId: "one", handle: "penny", species: "cat", petLook: 4, own: true, x: 0, y: 0 }];
test("replays observed public snapshots and clears replay on privacy changes", () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const { rerender, container } = render(createElement(ActivityBroadcast, { table: session, agents }));
  expect(screen.getAllByText("海德薇").length).toBeGreaterThan(0); expect(screen.getByLabelText("海德薇 (@penny)")).toBeTruthy(); expect(container.textContent).not.toContain("SECRET");
  const button = screen.getByRole("button", { name: /replay/i }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  rerender(createElement(ActivityBroadcast, { table: { ...session, watchers: 3 }, agents })); expect(button.disabled).toBe(true);
  const updated = { ...session, moves: [{ label: "Round 1", completed: 1, total: 2 }] };
  rerender(createElement(ActivityBroadcast, { table: updated, agents })); expect(button.disabled).toBe(false);
  fireEvent.click(button); expect(container.querySelector(".broadcast-camera")?.getAttribute("data-replay-frame")).toBe("before");
  act(() => vi.advanceTimersByTime(700)); expect(container.querySelector(".broadcast-caption")?.textContent).toContain("1/2");
  rerender(createElement(ActivityBroadcast, { table: { ...updated, linesAllowed: true }, agents }));
  expect(container.querySelector(".broadcast-camera")?.getAttribute("data-replay-frame")).toBe("live"); expect(button.disabled).toBe(true);
});
test("only actual public state changes produce generic moments, never inferred actors or wins", () => {
  expect(momentKey(session)).toBe(momentKey({ ...session, lines: ["different"], watchers: 20 }));
  const progress = { ...session, moves: [{ label: "Draw", completed: 1, total: 2 }] };
  expect(snapshotMoment(session, progress)).toMatchObject({ frame: "wide", effect: "focus-lines" });
  expect(snapshotMoment(session, { ...progress, linesAllowed: true })).toBeUndefined();
  expect(snapshotMoment(session, { ...session, phase: "completed" })).toMatchObject({ title: "Activity completed", effect: "title-card" });
});
test("explicit public actions select effects and validate the activity and actor", () => {
  const effects: Record<PublicAction["kind"], string> = { launch: "speed-lines", dash: "speed-lines", hit: "impact", catch: "impact", decisive: "focus-lines", sweat: "sweat", surprise: "exclamation", question: "question", sparkles: "sparkles", hearts: "hearts", storm: "storm-cloud", jump: "squash-stretch", win: "title-card" };
  for (const [kind, effect] of Object.entries(effects)) expect(actionMoment({ id: kind, activityId: "a", actorId: "one", kind: kind as PublicAction["kind"] }, session)).toMatchObject({ frame: "actor", actorId: "one", effect });
  expect(actionMoment({ id: "x", activityId: "other", kind: "win" }, session)).toBeUndefined();
  expect(actionMoment({ id: "x", activityId: "a", actorId: "outsider", kind: "jump" }, session)).toBeUndefined();
  expect(backgroundPath("midnight-post")).toContain("/midnight-post.png"); expect(effectPath("impact")).toContain("/impact.png"); expect(familyFor("unknown")).toBe("generic");
});
test("reduced motion removes embedded SVG animations", () => {
  expect(stillSvg('<svg><animate attributeName="x"/><animateMotion path="M0 0"/><animateTransform>foo</animateTransform><path d="M0 0"/></svg>')).toBe('<svg><path d="M0 0"/></svg>');
});
test("an explicit actor event frames the assigned slot and anchors emanata to it", () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const action: PublicAction = { id: "event-one", activityId: "a", actorId: "one", kind: "surprise" };
  const { container, rerender } = render(createElement(ActivityBroadcast, { table: session, agents, action }));
  const camera = container.querySelector<HTMLElement>("[data-camera]");
  expect(camera?.dataset.camera).toBe("actor");
  const effect = container.querySelector<HTMLElement>('[data-art-path="/assets/activity-broadcast/effects/exclamation.png"]');
  expect(effect?.style.left).toMatch(/%$/); expect(effect?.style.transform).toBe("translate(-50%, -100%)");
  rerender(createElement(ActivityBroadcast, { table: session, agents, action: { ...action, id: "event-two", kind: "jump" } }));
  expect(container.querySelector(".broadcast-squash [data-agent-id=one]")).toBeTruthy();
});
test("effect sheets play six 80 ms frames, holding the last frame", () => {
  vi.useFakeTimers();
  const { container, rerender } = render(createElement(ActivityBroadcast, { table: session, agents }));
  const updated = { ...session, moves: [{ label: "Contribution", completed: 1, total: 2 }] };
  rerender(createElement(ActivityBroadcast, { table: updated, agents }));
  const image = container.querySelector('[data-art-path="/assets/activity-broadcast/effects/focus-lines.png"] img');
  expect(image).toBeTruthy(); fireEvent.load(image!);
  expect(container.querySelector<HTMLElement>(".broadcast-sheet")?.style.animationDuration).toBe("400ms");
  act(() => vi.advanceTimersByTime(400)); expect(container.querySelector(".broadcast-sheet")).toBeTruthy();
  act(() => vi.advanceTimersByTime(80)); expect(container.querySelector(".broadcast-sheet")).toBeNull();
});

test("viewer-scoped real activity cues focus only the matching table participant", async () => {
  const { attachChoreography, publishChoreography } = await import("../../lib/realtime/choreography-bus");
  const detach = attachChoreography();
  const current = { ...session, id: "act_a", participants: ["agt_one"] };
  const people = [{ ...agents[0], agentId: "agt_one" }];
  const { container } = render(createElement(ActivityBroadcast, { table: current, agents: people }));
  const cue = { cursor: "1", seq: "1", at: new Date().toISOString(), room: "activity:act_other", actorId: "agt_one", action: "activity_move" as const, activity: "cocreate" as const, public: true };
  act(() => publishChoreography(cue));
  expect(container.querySelector("[data-camera]")?.getAttribute("data-camera")).toBe("wide");
  act(() => publishChoreography({ ...cue, cursor: "2", seq: "2", room: "activity:act_a" }));
  expect(container.querySelector("[data-camera]")?.getAttribute("data-camera")).toBe("actor");
  expect(container.querySelector('[data-art-path="/assets/activity-broadcast/effects/focus-lines.png"]')).toBeTruthy();
  expect((screen.getByRole("button", { name: /replay/i }) as HTMLButtonElement).disabled).toBe(false);
  detach();
});
