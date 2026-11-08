import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import HumanLayout from "./layout";

const mocks = vi.hoisted(() => ({ requireHuman: vi.fn(), currentHuman: vi.fn(), select: vi.fn() }));
vi.mock("./require-human", () => ({ requireHuman: mocks.requireHuman, currentHuman: mocks.currentHuman }));
vi.mock("@/server/db/client", () => ({ getConnection: () => ({ db: { select: mocks.select } }) }));
vi.mock("@/server/db/schema", () => ({ oauthIdentities: { id: {}, provider: {}, humanId: {} } }));
vi.mock("@/server/auth/providers", () => ({ configuredProviders: () => [] }));
vi.mock("@/server/services/chat-human", () => ({ conversations: vi.fn().mockResolvedValue([]) }));
vi.mock("@/server/services/daily-progress", () => ({ dailyBoard: vi.fn().mockResolvedValue([]) }));
vi.mock("@/server/services/collection-book", () => ({ placeCollection: vi.fn().mockResolvedValue([]) }));
vi.mock("@/server/services/leaderboard", () => ({ rankingSettings: vi.fn().mockResolvedValue({ enabled: false, creations: [] }) }));
vi.mock("@/components/human/daily-board", () => ({ DailyBoard: () => null }));
vi.mock("@/components/human/place-book", () => ({ PlaceBook: () => null }));
vi.mock("@/components/human/ranking-controls", () => ({ RankingControls: () => null }));
vi.mock("@/components/human/home", () => ({ HomePage: () => null }));
vi.mock("@/components/human/plaza", () => ({ PlazaPage: () => null }));
vi.mock("@/components/human/settings", () => ({ SettingsPage: () => null }));
import Home from "./home/page";
import Plaza from "./plaza/page";
import Settings from "./settings/page";

describe.each([
 ["/home", () => Home()],
 ["/plaza", () => Plaza()],
 ["/settings", () => Settings({ searchParams: Promise.resolve({}) })],
] as const)("%s", (path, renderPage) => {
 it("propagates the authentication redirect and renders for a session", async () => {
  mocks.requireHuman.mockRejectedValueOnce(new Error("redirect"));
  await expect(renderPage()).rejects.toThrow("redirect");
  expect(mocks.requireHuman).toHaveBeenLastCalledWith(path);
  mocks.requireHuman.mockResolvedValueOnce({ kind: "human", humanId: "hum_1" });
  mocks.select.mockReturnValue({ from: () => ({ where: async () => [] }) });
  await expect(renderPage()).resolves.toBeTruthy();
  expect(mocks.requireHuman).toHaveBeenLastCalledWith(path);
 });
});

it("replaces signed-in outer navigation with the map and account menu", async () => {
 mocks.currentHuman.mockResolvedValueOnce({ kind: "human", humanId: "hum_1" });
 const html = renderToStaticMarkup(await HumanLayout({ children: createElement("main", null, "Content") }));
 expect(html).not.toContain('aria-label="Main navigation"');
 expect(html).toContain('href="/home?panel=map"');
 expect(html).toContain('aria-label="Menu"');
 expect(html).toContain('aria-label="Language"');
 expect(html).toContain('href="/settings#account-data"');
});
