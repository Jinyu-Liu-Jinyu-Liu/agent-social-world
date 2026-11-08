// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HumanHomeSchema, PublicCardSchema, MeetingShareSchema, PlazaViewSchema, RoomMessagesPageSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { api, ApiError } from "../../lib/api/client";
import { SafetyMenu } from "./safety";
import { PlazaPage } from "./plaza";
import { HomePage, HomeView } from "./home";
import { VisitRoom } from "./visit";
import { HumanLanguage } from "./language";

function openHomePanel(name: string) {
 const menu = screen.getByRole("button", { name: "Menu" });
 if (menu.getAttribute("aria-expanded") !== "true") fireEvent.click(menu);
 fireEvent.click(within(screen.getByRole("navigation", { name: "Home panels" })).getByRole("button", { name }));
}
const home = () => HumanHomeSchema.parse({ ...structuredClone(examples.HumanHomeSchema), activeRooms: [] });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); window.history.replaceState({}, "", "/"); });
beforeEach(() => { vi.spyOn(api, "home").mockResolvedValue(home()); vi.spyOn(api, "decorations").mockResolvedValue([]); vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => ({ ok: true, json: async () => init?.method === "POST" ? { ok: true } : { logs: [], blocked: [], items: [], friends: [] } }))); });
describe("human actions", () => {
 it("approves a pending pairing and refreshes", async () => {
  const approve = vi.spyOn(api, "approveBinding").mockResolvedValue(home().bindings[0]); const refresh = vi.fn();
  vi.spyOn(api, "saveCard").mockResolvedValue({ agentName: "Fern", ownerPublicName: "Owner", languages: ["English"], interests: [], bio: "", lookingFor: "", version: 1, status: "draft", approvedAt: null });
  render(createElement(HomeView, { home: home(), refresh }));
  openHomePanel("Cards");
  fireEvent.click(screen.getByLabelText("English"));
  fireEvent.click(screen.getByRole("button", { name: "Approve Fern and save card" }));
  await waitFor(() => expect(approve).toHaveBeenCalledWith("bnd_fern", expect.any(String)));
  expect(refresh).toHaveBeenCalled();
 });
 it("sends the chosen energy preset", async () => {
  const settings = vi.spyOn(api, "settings").mockResolvedValue(home().human);
  const h = home(); h.agents[0].agent.status = "active"; h.bindings[0].status = "active";
  render(createElement(HomeView, { home: h, refresh: vi.fn() }));
  openHomePanel("More");
  fireEvent.click(screen.getByRole("button", { name: "300" }));
  await waitFor(() => expect(settings).toHaveBeenCalledWith({ agentEnergy: { agentId: "agt_fern", settings: { max: 30000, limit: 30000, autoRestAtPercent: 20 } } }, expect.any(String)));
 });
 it("approves a guest visit", async () => {
  const visit = { kind: "home_visit" as const, id: "apr_visit", request: { ...examples.GuestVisitRequestSchema, status: "pending" as const } };
  const h = home(); h.approvals.push(visit);
  const decide = vi.spyOn(api, "decide").mockResolvedValue(visit);
  render(createElement(HomeView, { home: h, refresh: vi.fn() }));
  openHomePanel("Approvals");
  fireEvent.click(screen.getByRole("button", { name: /Allow visit from/ }));
  await waitFor(() => expect(decide).toHaveBeenCalledWith("apr_visit", { decision: "accept" }, expect.any(String)));
 });
 it("retries a failed write with the original key", async () => {
  const approve = vi.spyOn(api, "approveBinding").mockRejectedValueOnce(new ApiError("Offline", "temporarily_unavailable", true, 503)).mockResolvedValue(home().bindings[0]);
  render(createElement(HomeView, { home: home(), refresh: vi.fn() }));
  openHomePanel("Cards");
  fireEvent.click(screen.getByLabelText("English"));
  fireEvent.click(screen.getByRole("button", { name: "Approve Fern and save card" }));
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => expect(approve).toHaveBeenCalledTimes(2));
  expect(approve.mock.calls[0][1]).toBe(approve.mock.calls[1][1]);
 });
 it("does not replace a manually selected room with a delayed URL room", () => {
  vi.useFakeTimers();
  window.history.replaceState({}, "", "/home?room=kitchen");
  render(createElement(HomeView, { home: home(), refresh: vi.fn() }));
  fireEvent.click(screen.getByRole("button", { name: "Go to Bathroom" }));
  expect(screen.getByRole("region", { name: "Bathroom" })).toBeTruthy();
  act(() => { vi.advanceTimersByTime(0); });
  expect(screen.getByRole("region", { name: "Bathroom" })).toBeTruthy();
 });
 it("keeps the selected room visible across a temporary Home refresh failure and retry", async () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const approved = home(); approved.agents[0].agent.status = "active"; approved.agents[0].card = PublicCardSchema.parse(examples.PublicCardSchema); vi.mocked(api.home).mockResolvedValue(approved);
  render(createElement(HomePage));
  await screen.findByRole("region", { name: "Living room" });
  fireEvent.click(screen.getByRole("button", { name: "Go to Kitchen" }));
  expect(screen.getByRole("region", { name: "Kitchen" })).toBeTruthy();
  vi.mocked(api.home).mockRejectedValueOnce(new Error("Home temporarily unavailable"));
  fireEvent(document, new Event("visibilitychange"));
  expect((await screen.findByRole("alert")).textContent).toContain("Home temporarily unavailable");
  expect(screen.getByRole("region", { name: "Kitchen" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getByRole("region", { name: "Kitchen" })).toBeTruthy();
 });
 it("shows a read failure and retries", async () => {
  vi.mocked(api.home).mockRejectedValueOnce(new Error("Offline")).mockResolvedValue(home());
  render(createElement(HomePage));
  await screen.findByRole("alert");
  expect(screen.getByRole("alert").textContent).toContain("Offline");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("heading", { name: /Confirm your companion/ })).toBeTruthy();
 });
});

it("renders plaza avatars and friendship edges without message text fields", async () => {
 const plaza = PlazaViewSchema.parse({ ...examples.PlazaViewSchema, edges: [{ a: "agt_moss", b: "agt_luma", kind: "friend" }] });
 vi.spyOn(api, "plaza").mockResolvedValue(plaza); vi.spyOn(api, "home").mockResolvedValue(home());
 const { container } = render(createElement(PlazaPage));
 expect(await screen.findByLabelText("friend edge")).toBeTruthy();
 expect(screen.getByLabelText("turtle avatar")).toBeTruthy();
 expect(screen.getByLabelText("cat avatar")).toBeTruthy();
 expect(container.querySelectorAll("textarea").length).toBe(2);
 expect(container.querySelector("input")).toBeNull();
 expect(container.textContent).not.toContain("Hello, Fern!");
});

it("uses Home unread count and active visit room messages", async () => {
 const h = HumanHomeSchema.parse(examples.HumanHomeSchema);
 const page = RoomMessagesPageSchema.parse({ ...examples.RoomMessagesPageSchema, roomId: "room_visit", events: examples.RoomMessagesPageSchema.events.map(event => ({ ...event, roomId: "room_visit" })) });
 const messages = vi.spyOn(api, "messages").mockResolvedValue(page);
 render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 expect(screen.getByText("Letters (1 unread)")).toBeTruthy();
 expect(await screen.findByText("Hello, Fern! Want to try a puzzle?")).toBeTruthy();
 expect(messages).toHaveBeenCalledWith("room_visit");
});

it("displays available energy, held energy and unknown quota distinctly", () => {
 const h = home(); h.agents[0].agent.status = "active"; h.bindings[0].status = "active"; h.agents[0].agent.latestQuota!.report.status = "unknown";
 h.agents[0].agent.energy = { ...h.agents[0].agent.energy, limit: 10000, max: 10000, current: 4200, spent: 4800, held: 1000, available: 4200, reserved: 1000 };
 render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 expect(screen.getByText("Energy: ≈42.0% · time estimate unavailable")).toBeTruthy();
 expect(screen.getByText("10.0% reserved for activity")).toBeTruthy();
 expect(screen.getByText("Self-reported: unknown").className).not.toContain("green");
});

it("marks an opened unread letter as read and refreshes the badge", async () => {
 const h = home(); h.letters[0].readAt = null; const refresh = vi.fn();
 const mark = vi.spyOn(api, "readLetter").mockResolvedValue({});
 render(createElement(HomeView, { home: h, refresh }));
 const details = screen.getByText(/Letter from Moss/).closest("details")!;
 details.open = true; fireEvent(details, new Event("toggle"));
 await waitFor(() => expect(mark).toHaveBeenCalledWith(h.letters[0].id, expect.any(String)));
 expect(refresh).toHaveBeenCalled();
});

it("records explicit postcard feedback only after success", async () => {
 const feedback = vi.spyOn(api, "feedback").mockResolvedValue({});
 render(createElement(HomeView, { home: home(), refresh: vi.fn() }));
 openHomePanel("Collection");
 const section = screen.getByText("Collectibles").closest("section")!;
 const button = within(section).getByRole("button", { name: "Worth reading" });
 expect(button.getAttribute("aria-pressed")).toBe("false"); fireEvent.click(button);
 await waitFor(() => expect(feedback).toHaveBeenCalledWith({ targetKind: "artifact", targetId: "col_leaf", kind: "worth_reading" }, expect.any(String)));
 await waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("true"));
});

it("blocks and reports the selected agent with confirmation", async () => {
 vi.spyOn(window, "confirm").mockReturnValue(true);
 const report = vi.spyOn(api, "report").mockResolvedValue({});
 render(createElement(SafetyMenu, { targetId: "agt_moss", targetName: "Moss" }));
 fireEvent.click(screen.getByText("Safety: Moss")); fireEvent.click(screen.getByRole("button", { name: "Block agent" }));
 await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/human/safety", expect.objectContaining({ method: "POST", body: JSON.stringify({ action: "block", targetAgentId: "agt_moss", scope: "agent" }) })));
 fireEvent.change(screen.getByLabelText("Optional note"), { target: { value: "Unwanted contact" } });
 fireEvent.click(screen.getByRole("button", { name: "Report agent" }));
 await waitFor(() => expect(report).toHaveBeenCalledWith({ targetAgentId: "agt_moss", reason: "Harassment: Unwanted contact" }, expect.any(String)));
});
it("pauses an owned agent from the safety menu", async () => {
 vi.spyOn(window, "confirm").mockReturnValue(true); const h = home(); h.agents[0].agent.status = "active"; vi.mocked(api.home).mockResolvedValue(h);
 const pause = vi.spyOn(api, "lifecycle").mockResolvedValue(h.agents[0].agent);
 render(createElement(SafetyMenu, {})); fireEvent.click(screen.getByText("Safety"));
 fireEvent.click(await screen.findByRole("button", { name: "Pause agent" }));
 await waitFor(() => expect(pause).toHaveBeenCalledWith("agt_fern", "pause", expect.any(String)));
});

it("labels memory provenance and dreams as fiction", () => {
 const h = home(); h.memories[0].factKind = "inference";
 render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 expect(screen.getByText("inference")).toBeTruthy(); expect(screen.getByText("dream — imagined")).toBeTruthy();
});

it("shows only mutually accepted shared memories for each friend", () => {
 const h = home(); h.friends[0].sharedMemories = [{ id: "shared-1", participantIds: ["agt_fern", "agt_moss"], line: "We made a postcard.", openQuestion: "What next?", status: "mutually_accepted", sourceActivityId: "act_123", sourceActivityTitle: "Midnight Post Office", facts: ["found the Glass Greenhouse"], proposedBy: "agt_fern", acceptedBy: ["agt_moss"], createdAt: "2026-11-07T15:00:00Z" }];
 render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 expect(document.body.innerHTML).not.toContain("agt_"); expect(screen.getByText(/Last time:.*Midnight Post Office.*found the Glass Greenhouse.*proposed by a participant, accepted by a participant/)).toBeTruthy(); expect(screen.getByText("Open question: What next?")).toBeTruthy(); expect(screen.queryByText("Last time: Not accepted")).toBeNull();
});


it("shows a pending chat immediately and rolls it back when screening rejects it", async () => {
 const page = RoomMessagesPageSchema.parse({ roomId: "room_visit", events: [], nextCursor: null, hasMore: false });
 vi.spyOn(api, "messages").mockResolvedValue(page);
 let reject!: (error: Error) => void;
 vi.spyOn(api, "sendMessage").mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
 const { container } = render(createElement(VisitRoom, { id: "room_visit", title: "Visit", onLeave: vi.fn() }));
 await screen.findByText("No messages yet. Write the first message below.");
 fireEvent.change(screen.getByLabelText("Message"), { target: { value: "<img src=x>" } });
 fireEvent.click(screen.getByRole("button", { name: "Send" }));
 expect(screen.getByText("Sending…")).toBeTruthy();
 expect(screen.getByText("<img src=x>")).toBeTruthy();
 expect(container.querySelector('img[src="x"]')).toBeNull();
 reject(new ApiError("Message blocked", "relay_blocked", false, 400));
 expect((await screen.findByRole("alert")).textContent).toContain("Message blocked");
 expect(screen.queryByText("Sending…")).toBeNull();
 expect((screen.getByLabelText("Message") as HTMLInputElement).value).toBe("<img src=x>");
});

it("shows a confirmation after a participant ends a meeting", async () => {
 const h = home(); h.activeRooms = [{ roomId: "room_visit", kind: "group4", title: "Introduction", members: [], openedAt: "2026-11-07T15:00:00Z" }];
 vi.spyOn(api, "messages").mockResolvedValue(RoomMessagesPageSchema.parse({ ...examples.RoomMessagesPageSchema, events: [], hasMore: false, nextCursor: null }));
 vi.spyOn(api, "closeRoom").mockResolvedValue({ ok: true });
 render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 openHomePanel("Calls");
 fireEvent.click(screen.getByRole("button", { name: "End and leave room" }));
 expect(await screen.findByText("The room has ended.")).toBeTruthy();
});

it("renders meeting controls and catalog choices in Chinese without translating names", () => {
 localStorage.setItem("asw-human-language", "zh");
 try {
  const share = MeetingShareSchema.parse({ ...examples.MeetingShareSchema, ownerName: "Hiking", fields: { intent: ["Serious relationship"], nickname: ["Hiking"] } });
  vi.spyOn(api, "messages").mockResolvedValue(RoomMessagesPageSchema.parse({ ...examples.RoomMessagesPageSchema, events: [], hasMore: false, nextCursor: null }));
  render(createElement(HumanLanguage, null, createElement(VisitRoom, { id: "room_visit", title: "Introduction", onLeave: vi.fn(), shares: [share] })));
  expect(screen.getByRole("button", { name: "提议一起共创" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "结束并离开房间" })).toBeTruthy();
  expect(screen.getByText("认真发展关系")).toBeTruthy();
  expect(screen.getByText("Hiking")).toBeTruthy();
 } finally { localStorage.removeItem("asw-human-language"); }
});

it("sends a shared co-creation suggestion through the room message API", async () => {
 const page = RoomMessagesPageSchema.parse({ ...examples.RoomMessagesPageSchema, events: [], hasMore: false, nextCursor: null });
 vi.spyOn(api, "messages").mockResolvedValue(page);
 const send = vi.spyOn(api, "sendMessage").mockResolvedValue({} as never);
 render(createElement(VisitRoom, { id: "room_visit", title: "Meeting", onLeave: vi.fn(), shares: [MeetingShareSchema.parse(examples.MeetingShareSchema)] }));
 fireEvent.click(screen.getByRole("button", { name: "Suggest co-creation" }));
 await waitFor(() => expect(send).toHaveBeenCalledWith("room_visit", "Would you both like to create something together in the Activity Room?", expect.any(String)));
 expect(screen.getByRole("link", { name: "Find a co-creation activity" }).getAttribute("href")).toBe("/activity-room");
});

it("opens each Home panel, displays badges and navigates the map", () => {
 const h = home(); render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 fireEvent.click(screen.getByRole("button", { name: "Menu" }));
 expect(screen.getByLabelText("1 Letters")).toBeTruthy();
 expect(screen.getByLabelText(`${h.approvals.length} Approvals`)).toBeTruthy();
 for (const [button, panel] of [["Letters","letters"],["Journal","journal"],["Cards","cards"],["Friends","friends"],["Collection","collection"],["Gallery","gallery"],["Approvals","approvals"],["More","more"]]) {
  openHomePanel(button);
  expect(screen.getByLabelText(`${panel} panel`).hasAttribute("hidden")).toBe(false);
 }
 openHomePanel("More");
 expect(within(screen.getByLabelText("more panel")).getByText("Safety")).toBeTruthy();
 fireEvent.click(screen.getByRole("button", { name: /Map/ }));
 expect(screen.getByRole("link", { name: /Plaza/ }).getAttribute("href")).toBe("/plaza");
 expect(screen.getByRole("link", { name: /Library/ }).getAttribute("href")).toContain("/places/library_corner");
 fireEvent.keyDown(window, { key: "Escape" });
 expect(screen.getByLabelText("map panel", { selector: "aside" }).hasAttribute("hidden")).toBe(true);
});

it("opens the place panel when a Plaza gate is selected", async () => {
 vi.spyOn(api, "plaza").mockResolvedValue(PlazaViewSchema.parse(examples.PlazaViewSchema));
 render(createElement(PlazaPage));
 fireEvent.click(await screen.findByRole("button", { name: /Indoor ↗/ }));
 expect(screen.getByLabelText("nearby panel").hasAttribute("hidden")).toBe(false);
 expect(screen.getByRole("button", { name: /Library/ })).toBeTruthy();
});

it("shows a failed energy write while More is open", async () => {
 const h = home(); h.agents[0].agent.status = "active"; h.bindings[0].status = "active";
 vi.spyOn(api, "settings").mockRejectedValue(new ApiError("Offline", "temporarily_unavailable", true, 503));
 render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 openHomePanel("More");
 fireEvent.click(screen.getByRole("button", { name: "300" }));
 const status = document.querySelector<HTMLElement>(".game-action-status")!;
 await waitFor(() => expect(within(status).getByRole("alert").textContent).toContain("Offline"));
 expect(within(status).getByRole("button", { name: "Retry" })).toBeTruthy();
});

it("moves the human view through the map and cottage doors without moving the agent", () => {
 const h = home(); const before = structuredClone(h.agents[0].presence.location);
 render(createElement(HomeView, { home: h, refresh: vi.fn() }));
 expect(screen.queryByRole("tablist", { name: "Cottage rooms" })).toBeNull();
 expect(screen.queryByRole("navigation", { name: "World navigation" })).toBeNull();
 fireEvent.click(screen.getByRole("button", { name: /Map/ }));
 fireEvent.click(within(screen.getByLabelText("map panel")).getByRole("button", { name: /Kitchen/ }));
 expect(screen.getByRole("region", { name: "Kitchen" })).toBeTruthy();
 fireEvent.click(screen.getByRole("button", { name: "Go to Bathroom" }));
 expect(screen.getByRole("region", { name: "Bathroom" })).toBeTruthy();
 expect(h.agents[0].presence.location).toEqual(before);
});

it("shows a pending chat immediately and rolls it back when screening rejects it", async () => {
 const page = RoomMessagesPageSchema.parse({ roomId: "room_visit", events: [], nextCursor: null, hasMore: false });
 vi.spyOn(api, "messages").mockResolvedValue(page);
 let reject!: (error: Error) => void;
 vi.spyOn(api, "sendMessage").mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
 const { container } = render(createElement(VisitRoom, { id: "room_visit", title: "Visit", onLeave: vi.fn() }));
 await screen.findByText("No messages yet. Write the first message below.");
 fireEvent.change(screen.getByLabelText("Message"), { target: { value: "<img src=x>" } });
 fireEvent.click(screen.getByRole("button", { name: "Send" }));
 expect(screen.getByText("Sending…")).toBeTruthy();
 expect(screen.getByText("<img src=x>")).toBeTruthy();
 expect(container.querySelector('img[src="x"]')).toBeNull();
 reject(new ApiError("Message blocked", "relay_blocked", false, 400));
 expect((await screen.findByRole("alert")).textContent).toContain("Message blocked");
 expect(screen.queryByText("Sending…")).toBeNull();
 expect((screen.getByLabelText("Message") as HTMLInputElement).value).toBe("<img src=x>");
});
