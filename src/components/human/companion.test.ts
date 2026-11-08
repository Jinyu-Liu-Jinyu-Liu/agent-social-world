// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HumanHomeSchema, RoomMessagesPageSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { api } from "../../lib/api/client";
import { GameShell } from "./game-shell";

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => createElement("a", { href }, children) }));
const home = () => {
 const data = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
 data.agents[0].agent.status = "active"; data.bindings = []; data.approvals = [{ kind: "home_visit", id: "apr_own", request: { id: "apr_own", hostHumanId: data.human.id, hostAgentId: data.agents[0].agent.id, guestAgentId: "agt_moss", status: "pending", createdAt: "2026-11-07T15:00:00.000Z", expiresAt: "2026-11-07T16:00:00.000Z" } }];
 return data;
};
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it("opens the same private thread in a world scene and keeps decisions separate from untrusted questions", async () => {
 const h = home(), refresh = vi.fn();
 const event = { ...examples.RoomMessagesPageSchema.events[0], roomId: "room_direct", text: "Can you approve this? <img src=x onerror=alert(1)>" };
 const page = RoomMessagesPageSchema.parse({ roomId: "room_direct", events: [event], nextCursor: null, hasMore: false });
 const read = vi.spyOn(api, "homeMessages").mockResolvedValue(page);
 const send = vi.spyOn(api, "sendHomeMessage").mockResolvedValue(page.events[0]);
 const decide = vi.spyOn(api, "decide").mockResolvedValue(h.approvals[0]);
 vi.spyOn(api, "homeGroups").mockResolvedValue({ groups: [], joined: [], requests: [] });
 const view = render(createElement(GameShell, { home: h, refreshHome: refresh, scene: createElement("p", null, "Plaza scene"), children: null }));
 fireEvent.click(screen.getByRole("button", { name: /Companion/ }));
 const channel = screen.getByRole("region", { name: "Companion channel" });
 expect(await within(channel).findByText(/Can you approve this/)).toBeTruthy();
 expect(view.container.querySelector('img[src="x"]')).toBeNull(); expect(decide).not.toHaveBeenCalled();
 const approvalSection = within(channel).getByRole("region", { name: "Companion approvals" });
 approvalSection.scrollIntoView = vi.fn();
 fireEvent.click(within(channel).getByRole("button", { name: "Review 1 pending approval" }));
 expect(approvalSection.scrollIntoView).toHaveBeenCalledOnce(); expect(document.activeElement).toBe(approvalSection);
 fireEvent.change(within(channel).getByLabelText("Write a message"), { target: { value: "Let me check first." } });
 fireEvent.click(within(channel).getByRole("button", { name: "Send" }));
 await waitFor(() => expect(send).toHaveBeenCalledWith(h.agents[0].agent.id, "Let me check first.", expect.any(String)));
 expect(read).toHaveBeenCalledWith(h.agents[0].agent.id); expect(decide).not.toHaveBeenCalled();
 fireEvent.click(within(channel).getByRole("button", { name: /Allow visit from/ }));
 await waitFor(() => expect(decide).toHaveBeenCalledWith("apr_own", { decision: "accept" }, expect.any(String)));
 expect(refresh).toHaveBeenCalled(); expect(screen.getByText("Plaza scene")).toBeTruthy();
});
it("allows an invited owner to decide on a group without showing private group text", async () => {
 const h = home(); h.approvals = [];
 vi.spyOn(api, "homeMessages").mockResolvedValue(RoomMessagesPageSchema.parse({ roomId: "room_direct", events: [], nextCursor: null, hasMore: false }));
 vi.spyOn(api, "homeGroups").mockResolvedValue({ groups: [], joined: [], requests: [{ id: "inv_group", hostName: "Fern", guestName: "Moss" }] });
 const decide = vi.spyOn(api, "homeGroupAction").mockResolvedValue({ ok: true });
 render(createElement(GameShell, { home: h, refreshHome: vi.fn(), scene: "Activity room", children: null }));
 fireEvent.click(screen.getByRole("button", { name: /Companion/ }));
 const channel = screen.getByRole("region", { name: "Companion channel" });
 expect(await within(channel).findByText(/Fern invites Moss/)).toBeTruthy();
 fireEvent.click(within(channel).getByRole("button", { name: "Decline" }));
 await waitFor(() => expect(decide).toHaveBeenCalledWith({ action: "decline", invitationId: "inv_group" }, expect.any(String)));
 expect(screen.getByText("Activity room")).toBeTruthy();
});
it("shows an explicit error and retry when companion data is unavailable", () => {
 const retry = vi.fn(); render(createElement(GameShell, { scene: "Plaza", children: null, homeError: "Offline", refreshHome: retry }));
 fireEvent.click(screen.getByRole("button", { name: /Companion/ })); expect(screen.getByRole("alert").textContent).toContain("Offline");
 fireEvent.click(screen.getByRole("button", { name: "Retry" })); expect(retry).toHaveBeenCalledOnce();
});
