// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HumanLayout from "../../app/(human)/layout";
import WorldLoading from "../../app/world/loading";
import SkinLoading from "../../app/skin/loading";
import HumanError from "../../app/(human)/error";
import WorldError from "../../app/world/error";
import SkinError from "../../app/skin/error";
import SkinPage from "../../app/skin/page";
import WorldPage from "../../app/world/page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const currentHuman = vi.hoisted(() => vi.fn());
vi.mock("../../app/(human)/require-human", () => ({ currentHuman }));
const status = vi.hoisted(() => vi.fn());
vi.mock("../../server/services/world-status-cache", () => ({ cachedWorldStatus: status }));
afterEach(() => { cleanup(); status.mockReset(); });
it.each([WorldLoading, SkinLoading])("renders a loading skeleton for route navigation", Loading => {
 render(createElement(Loading)); expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
});
it.each([HumanError, WorldError, SkinError])("renders a human error and retries a route", ErrorPage => {
 const reset = vi.fn(); render(createElement(ErrorPage, { error: new Error("internal agent details"), reset }));
 expect(screen.getByRole("alert").textContent).not.toContain("internal agent details"); fireEvent.click(screen.getByRole("button", { name: "Retry" })); expect(reset).toHaveBeenCalledOnce();
});
it("shows signed-in controls only for a verified human", async () => {
 currentHuman.mockResolvedValueOnce(null);
 const signedOut = renderToStaticMarkup(await HumanLayout({ children: "Content" }));
 expect(signedOut).toContain('href="/how-it-works"'); expect(signedOut).not.toContain('href="/settings"'); expect(signedOut).not.toContain(">Safety<");
 currentHuman.mockResolvedValueOnce({ kind: "human", humanId: "hum_1" });
 const signedIn = renderToStaticMarkup(await HumanLayout({ children: "Content" }));
 expect(signedIn).toContain('href="/settings"'); expect(signedIn).toContain('aria-label="Menu"'); expect(signedIn).not.toContain('aria-label="Main navigation"');
});
it("renders built-in skin previews without missing-slot errors", () => {
 expect(renderToStaticMarkup(createElement(SkinPage))).toContain("built-in");
});
it("renders an empty world and a retryable service error", async () => {
 status.mockResolvedValueOnce({ updatedAt: "2026-11-07T15:00:00Z", pitch: { agents: 0, finishedToday: 0, letters: 0, cocreations: 0, visits: 0, places: 0 }, humans: 0, agents: { active: 0, resting: 0, exploring: 0 }, activities: [], postcards: 0, letters: 0, sharedMemories: 0, safety: { allow: 0, reconsider: 0, block: 0 } });
 const view = render(await WorldPage()); expect(screen.getByText("No activities recorded yet.")).toBeTruthy(); expect(screen.getByRole("link", { name: "Go to Home" }).getAttribute("href")).toBe("/home"); view.unmount();
 status.mockRejectedValueOnce(new Error("internal")); render(await WorldPage()); expect(screen.getByRole("alert").textContent).toContain("temporarily unavailable"); expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
});
