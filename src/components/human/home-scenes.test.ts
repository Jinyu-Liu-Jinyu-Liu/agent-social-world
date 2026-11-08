// @vitest-environment jsdom
import { createElement, type ComponentType, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { HomeScenes, ThoughtfulFinds, mapSceneObjects } from "./home-scenes";
import { GamePanel, GameShell } from "./game-shell";
afterEach(cleanup);
function home() { return HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema)); }
describe("interactive cottage", () => {
 it("switches rooms using doors and opens the fridge", () => {
  render(createElement(HomeScenes, {home: home()}));
  fireEvent.click(screen.getByRole("button",{name:"Go to Kitchen"}));
  fireEvent.click(screen.getByRole("button",{name:"Fridge"}));
  expect(screen.getByRole("region",{name:"Fridge details"}).textContent).toContain("No recipe cards yet");
  fireEvent.click(screen.getByRole("button", { name: "Go to Bathroom" })); expect(screen.getByRole("region", { name: "Bathroom" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Go to Living room" })); expect(screen.getByRole("region", { name: "Living room" })).toBeTruthy();
  expect(screen.queryByRole("tablist")).toBeNull();
 });
 it("renders only projected letters as escaped text, without fetching other people", () => {
  const h=home(); h.letters[0].text='<img src=x onerror=alert(1)>'; const fetchSpy=vi.spyOn(globalThis,"fetch").mockRejectedValue(new Error("offline"));
  const {container}=render(createElement(HomeScenes, {home: h})); fireEvent.click(screen.getByRole("button",{name:"Mailbox"}));
  const panel=screen.getByRole("region",{name:"Mailbox details"}); expect(within(panel).getByText(/<img src=x/)).toBeTruthy(); expect(container.querySelector('img[src="x"]')).toBeNull(); expect(fetchSpy.mock.calls.every(([url]) => url === "/api/human/weather")).toBe(true); fetchSpy.mockRestore();
 });
 it("shows journal cards and room placements in their objects", () => {
  const h = home(); h.collectibles[0].id = "col_1"; h.journal = [{ id: "acard_1", title: "A day", markdown: "# A day", createdAt: "2026-11-07T00:00:00Z", unseen: true }];
  render(createElement(HomeScenes, { home: h, decorations: [{ id: "col_1", title: "Keepsake", placement: "kitchen" }] }));
  fireEvent.click(screen.getByRole("button", { name: "Home journal" })); expect(within(screen.getByRole("region", { name: "Home journal details" })).getByText("# A day")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Go to Kitchen" })); fireEvent.click(screen.getByRole("button", { name: "Kitchen table" })); expect(within(screen.getByRole("region", { name: "Kitchen table details" })).getByText("Keepsake")).toBeTruthy();
 });
 it("maps only owned collectibles to their exact rooms and keeps private content separate", () => {
  const h = home(); const id = h.collectibles[0].id;
  const mapped = mapSceneObjects(h, [{ id, title: "Owned", placement: "bathroom" }, { id: "col_other", title: "Other", placement: "kitchen" }]);
  expect(mapped.shelf.map(item => item.title)).toEqual(["Owned"]);
  expect(mapped.bookshelf).toEqual([]); expect(mapped.table).toEqual([]);
  expect(mapped.mailbox).toEqual(h.letters); expect(mapped.board).toEqual(h.journal ?? []);
  expect(mapped.stove).toEqual([]); expect(mapped.tub).toEqual([]); expect(mapped.sofa).toEqual([]);
 });
 it("shows owned inventory placements in the matching room", () => {
  const h = home(); h.inventoryDecorations = [{ id: "item_1", title: "Bouquet", placement: "kitchen" }];
  const placed = mapSceneObjects(h, [{ id: "item_1", title: "Bouquet", placement: "kitchen" }, { id: "item_other", title: "Other", placement: "kitchen" }]);
  expect(placed.table.map(item => item.title)).toEqual(["Bouquet"]); expect(placed.shelf).toEqual([]);
 });
 it("maps projected home activities to their room objects", () => {
  const h = home(); const agentId = h.agents[0].agent.id;
  h.roomActivities = [ { agentId, room: "kitchen", summary: "cooked soup", completedAt: "2026-11-07T00:00:00Z" }, { agentId, room: "bathroom", summary: "took a bath", completedAt: "2026-11-07T00:00:00Z" }, { agentId, room: "living_room", summary: "played music", completedAt: "2026-11-07T00:00:00Z" } ];
  const data = mapSceneObjects(h, []); expect(data.stove[0].summary).toBe("cooked soup"); expect(data.tub[0].summary).toBe("took a bath"); expect(data.sofa[0].summary).toBe("played music");
 });
 it("shows the avatar only in its own current room", () => {
  const h=home(); const entry=h.agents[0]; entry.agent.status="active"; h.bindings[0].status="active"; entry.presence.location={area:"home",homeOf:h.human.id,spot:"kitchen"};
  render(createElement(HomeScenes, {home: h})); expect(screen.queryByLabelText(`${entry.agent.name} is in the Living room`)).toBeNull(); fireEvent.click(screen.getByRole("button",{name:"Go to Kitchen"})); expect(screen.getByLabelText(`${entry.agent.name} is in the Kitchen`)).toBeTruthy();
 });
});

it("opens the finds panel from the cottage scene", () => {
 const h = home(); h.memories[0].agentId = h.agents[0].agent.id;
 render(createElement(GameShell, { scene: createElement(HomeScenes, { home: h }) }, createElement(GamePanel as ComponentType<{ id: string; children?: ReactNode }>, { id: "finds" }, createElement(ThoughtfulFinds, { home: h }))));
 fireEvent.click(screen.getByRole("button", { name: "Thoughtful finds" }));
 expect(screen.getByRole("dialog", { name: "finds panel" })).toBeTruthy();
 expect(screen.getByRole("region", { name: "Thoughtful finds" })).toBeTruthy();
});
