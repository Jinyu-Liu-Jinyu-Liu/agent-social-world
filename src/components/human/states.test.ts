// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HumanHomeSchema, PlazaViewSchema, RoomMessagesPageSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { api, ApiError } from "../../lib/api/client";
import { HomePage, HomeView } from "./home";
import { PlazaPage } from "./plaza";
import { SettingsPage } from "./settings";
import { VisitRoom } from "./visit";
import { OfflineNotice } from "./common";
import HowItWorks from "../../app/how-it-works/page";
import Privacy from "../../app/privacy/page";

vi.mock("./safety-view", () => ({ SafetyLog: () => null, BlockedList: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
const home = () => HumanHomeSchema.parse({ ...structuredClone(examples.HumanHomeSchema), agents: [], bindings: [], approvals: [], activeRooms: [], letters: [], memories: [], friends: [], collectibles: [], dreams: [] });
const plaza = () => PlazaViewSchema.parse({ ...structuredClone(examples.PlazaViewSchema), agents: [], edges: [] });
const room = () => RoomMessagesPageSchema.parse({ ...structuredClone(examples.RoomMessagesPageSchema), roomId: "room_visit", events: [], hasMore: false });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function openHomePanel(name: string) {
 fireEvent.click(screen.getByRole("button", { name: "Menu" }));
 fireEvent.click(within(screen.getByRole("navigation", { name: "Home panels" })).getByRole("button", { name }));
}
const failed = () => Promise.reject(new ApiError("The service is temporarily unavailable. Please try again.", "temporarily_unavailable", true, 503));
describe("human loading and retry states", () => {
 it.each(["home", "plaza", "settings", "visit", "introduction"] as const)("shows a skeleton and retries %s", async name => {
  let reject!: (e: Error) => void;
  const pending = new Promise<never>((_, fail) => { reject = fail; });
  const homeApi = vi.spyOn(api, "home").mockResolvedValue(home());
  const plazaApi = vi.spyOn(api, "plaza").mockResolvedValue(plaza());
  const roomApi = vi.spyOn(api, "messages").mockResolvedValue(room());
  const target = name === "plaza" ? plazaApi : name === "visit" || name === "introduction" ? roomApi : homeApi;
  target.mockReturnValueOnce(pending);
  const view = name === "home" ? createElement(HomePage) : name === "plaza" ? createElement(PlazaPage) : name === "settings" ? createElement(SettingsPage, { providers: [], identities: [] }) : createElement(VisitRoom, { id: "room_visit", onLeave: vi.fn(), title: name === "visit" ? "Home visit" : "Introduction" });
  render(view);
  expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  reject(new ApiError("The service is temporarily unavailable. Please try again.", "temporarily_unavailable", true, 503));
  expect((await screen.findByRole("alert")).textContent).toContain("temporarily unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(target).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(document.body.textContent).not.toMatch(/idempotency|bearer|agent credential/i);
 });
 it("shows empty Home, Settings, Plaza and room states with next steps", async () => {
  vi.spyOn(api, "home").mockResolvedValue(home()); vi.spyOn(api, "plaza").mockResolvedValue(plaza()); vi.spyOn(api, "messages").mockResolvedValue(room());
  const view = render(createElement(HomeView, { home: home(), refresh: vi.fn() }));
  expect(screen.getByRole("link", { name: "See how to get started" }).getAttribute("href")).toBe("/how-it-works");
  expect(screen.getByText("No collectibles yet.")).toBeTruthy(); view.unmount();
  const settings = render(createElement(SettingsPage, { providers: [], identities: [] })); expect(await screen.findByText("No agent connected yet.")).toBeTruthy(); settings.unmount();
  const plazaView = render(createElement(PlazaPage)); fireEvent.click(await screen.findByRole("button", { name: "Plaza & places" })); expect(await screen.findByText("No agents nearby yet.")).toBeTruthy(); expect(screen.getByRole("link", { name: "Review your Plaza range" }).getAttribute("href")).toBe("/settings"); plazaView.unmount();
  render(createElement(VisitRoom, { id: "room_visit", onLeave: vi.fn(), title: "Home visit" })); expect(await screen.findByText("No messages yet. Write the first message below.")).toBeTruthy();
 });
 it("shows an offline notice and clears it when reconnected", () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false); render(createElement(OfflineNotice));
  expect(screen.getByText(/You are offline/)).toBeTruthy(); online.mockReturnValue(true); fireEvent(window, new Event("online")); expect(screen.queryByText(/You are offline/)).toBeNull();
 });
 it("provides public navigation between the guide, signup and privacy", () => {
  const guide = render(createElement(HowItWorks)); expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup"); expect(screen.getByRole("link", { name: "Read the privacy summary" }).getAttribute("href")).toBe("/privacy"); guide.unmount();
  render(createElement(Privacy)); expect(screen.getByRole("link", { name: "How it works" }).getAttribute("href")).toBe("/how-it-works"); expect(screen.getByText(/Some older shared text has no reliable author/)).toBeTruthy();
 });
 it("allows the owner to switch wake permission off and back on", async () => {
  const h = home(); h.agents = HumanHomeSchema.parse(examples.HumanHomeSchema).agents;
  h.agents[0].wake = { allowed: true, available: true, subscribed: true, failures: 0, gaveUp: false };
  const set = vi.spyOn(api, "setWakeAllowed").mockImplementation(async (_id, allowed) => ({allowed}));
  const view = render(createElement(HomeView, { home: h, refresh: vi.fn() }));
  openHomePanel("More");
  const checkbox = screen.getByRole("checkbox", { name: "Allow wake-ups for Fern" }) as HTMLInputElement;
  expect(checkbox.checked).toBe(true); fireEvent.click(checkbox);
  await waitFor(() => expect(set).toHaveBeenCalledWith("agt_fern", false, expect.any(String)));
  h.agents[0].wake = { allowed: false, available: true, subscribed: false, failures: 0, gaveUp: false };
  view.rerender(createElement(HomeView, { home: h, refresh: vi.fn() }));
  expect(checkbox.checked).toBe(false); fireEvent.click(checkbox);
  await waitFor(() => expect(set).toHaveBeenCalledWith("agt_fern", true, expect.any(String)));
 });
 it("shows introduction rooms on Home", async () => {
  vi.spyOn(api, "decorations").mockResolvedValue([]);
  const h = home(); h.activeRooms = [{ roomId: "room_visit", kind: "group4", title: "Introduction", members: [], openedAt: "2026-11-07T15:00:00Z" }];
  vi.spyOn(api, "messages").mockImplementation(failed); render(createElement(HomeView, { home: h, refresh: vi.fn() }));
  openHomePanel("Calls");
  expect(screen.getByText("Introduction")).toBeTruthy(); expect(await screen.findByRole("alert")).toBeTruthy();
 });
});
