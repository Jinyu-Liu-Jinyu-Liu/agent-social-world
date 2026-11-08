// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { HomeThoughtBubble, selectHomeThoughts, thoughtDelay, ThoughtDetail, type Thought } from "./home-thoughts";

function home() { return HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema)); }
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
describe("Home thoughts", () => {
 it("selects only records bound to the agent and fails closed for visitors", () => {
  const h = home(); h.memories = []; const id = h.agents[0].agent.id;
  h.journal = [{ id: "acard_a", title: "Paper airplane", markdown: "A recorded flight", createdAt: "2026-11-07T00:00:00Z", unseen: false }];
  h.letters[0].toAgentId = id; h.collectibles[0].holders = [id];
  const own = selectHomeThoughts(h, id, "owner");
  expect(own.map(item => item.id)).toContain("acard_a");
  expect(own.map(item => item.id)).not.toContain(h.letters[0].id);
  expect(own.map(item => item.id)).toContain(h.collectibles[0].id);
  expect(selectHomeThoughts(h, id, "visitor")).toEqual([]);
  expect(selectHomeThoughts(h, id, "spectator")).toEqual([]);
  h.letters[0].toAgentId = "agt_other"; h.collectibles[0].holders = ["agt_other"];
  expect(selectHomeThoughts(h, id, "owner").map(item => item.kind)).toEqual(["journal"]);
  h.agents.push({ ...h.agents[0], agent: { ...h.agents[0].agent, id: "agt_other" } });
  expect(selectHomeThoughts(h, id, "owner")).toEqual([]);
 });
 it("shows only the agent's recorded event facts, not self-reports or fiction", () => {
  const h = home(), id = h.agents[0].agent.id;
  const original = h.memories[0];
  h.memories = [{ ...original, id: "mem_family", agentId: id, text: "I read with my housemate Fern.", factKind: "event_fact" }, { ...original, id: "mem_self", agentId: id, text: "Unverified claim", factKind: "agent_self_report" }, { ...original, id: "mem_other", agentId: "agt_other", text: "Private thought" }, { ...original, id: "mem_fiction", agentId: id, factKind: "fiction" }];
  const thoughts = selectHomeThoughts(h, id, "owner");
  expect(thoughts).toContainEqual({ kind: "memory", id: "mem_family", line: "I read with my housemate Fern." });
  expect(thoughts.some(thought => thought.id === "mem_other" || thought.id === "mem_fiction" || thought.id === "mem_self")).toBe(false);
  expect(selectHomeThoughts(h, id, "visitor")).toEqual([]);
 });
 it("shows on a 20–40 second schedule only when enabled, and opens the exact record", () => {
  vi.useFakeTimers(); vi.spyOn(Math, "random").mockReturnValue(0);
  expect(thoughtDelay(0)).toBe(20_000); expect(thoughtDelay(1)).toBe(40_000);
  const h = home(); h.letters = []; h.collectibles = [];
  h.journal = [{ id: "acard_a", title: "Paper airplane", markdown: "Plane flew 12 m", createdAt: "2026-11-07T00:00:00Z", unseen: false }];
  const id = h.agents[0].agent.id; let chosen: Thought | undefined;
  const visible = vi.fn();
  const { rerender } = render(createElement(HomeThoughtBubble, { home: h, agentId: id, enabled: false, onVisibility: visible, onOpen: (value: Thought) => { chosen = value; } }));
  act(() => vi.advanceTimersByTime(40_000)); expect(screen.queryByRole("button")).toBeNull();
  rerender(createElement(HomeThoughtBubble, { home: h, agentId: id, enabled: true, onVisibility: visible, onOpen: (value: Thought) => { chosen = value; } }));
  act(() => vi.advanceTimersByTime(19_999)); expect(screen.queryByRole("button")).toBeNull();
  act(() => vi.advanceTimersByTime(1)); fireEvent.click(screen.getByRole("button", { name: "Open thought: Paper airplane" }));
  expect(chosen).toMatchObject({ id: "acard_a", kind: "journal" });
  render(createElement(ThoughtDetail, { home: h, agentId: id, thought: chosen!, onClose: vi.fn() }));
  expect(screen.getByRole("region", { name: "Thought details" }).textContent).toContain("Plane flew 12 m");
  h.journal = []; rerender(createElement(HomeThoughtBubble, { home: h, agentId: id, enabled: true, onVisibility: visible, onOpen: vi.fn() }));
  cleanup(); render(createElement(ThoughtDetail, { home: h, agentId: id, thought: chosen!, onClose: vi.fn() }));
  expect(screen.queryByRole("region", { name: "Thought details" })).toBeNull();
 });
 it("hides after seven seconds and does not animate for reduced motion", () => {
  vi.useFakeTimers(); vi.spyOn(Math, "random").mockReturnValue(0);
  const h = home(); h.letters = []; h.collectibles = [];
  h.journal = [{ id: "acard_a", title: "Stars", markdown: "Stars", createdAt: "2026-11-07T00:00:00Z", unseen: false }];
  const { container } = render(createElement(HomeThoughtBubble, { home: h, agentId: h.agents[0].agent.id, enabled: true, onVisibility: vi.fn(), onOpen: vi.fn() }));
  act(() => vi.advanceTimersByTime(20_000));
  expect(container.querySelector("style")?.textContent).toContain("prefers-reduced-motion: reduce");
  act(() => vi.advanceTimersByTime(7_000)); expect(screen.queryByRole("button")).toBeNull();
 });
});
