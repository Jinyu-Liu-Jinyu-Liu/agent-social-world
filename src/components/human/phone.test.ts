// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PhonePanel } from "./phone";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("shows metadata and saves only an owner-selected reply template", async () => {
 const fetcher = vi.fn(async (_url: string, init?: RequestInit) => ({ ok: true, json: async () => init?.method === "POST" ? { saved: true } : { agents: [{ id: "agt_a", name: "Fox", language: "en", style: "friendly", messages: 3, invitations: [{ id: "inv_a", kind: "chat", status: "pending", at: "2026-01-01T00:00:00Z", expiresAt: "2026-01-02T00:00:00Z", missed: true }] }] } }));
 vi.stubGlobal("fetch", fetcher);
 render(createElement(PhonePanel, {}));
 expect(await screen.findByText("Messages: 3")).toBeTruthy();
 expect(screen.getByText("Missed invitations: 1")).toBeTruthy();
 fireEvent.change(screen.getByLabelText("Auto-reply language"), { target: { value: "zh" } });
 fireEvent.click(screen.getByRole("button", { name: "Save" }));
 await waitFor(() => expect(fetcher).toHaveBeenCalledWith("/api/human/phone", expect.objectContaining({ method: "POST", body: expect.stringContaining('"language":"zh"') })));
 await waitFor(() => expect(screen.getByRole("button", { name: "Set" }).hasAttribute("disabled")).toBe(true));
 fireEvent.change(screen.getByLabelText("Start"), { target: { value: "22:00" } });
 fireEvent.change(screen.getByLabelText("End"), { target: { value: "07:00" } });
 fireEvent.click(screen.getByRole("button", { name: "Set" }));
 await waitFor(() => expect(fetcher).toHaveBeenCalledWith("/api/human/agents/agt_a/quiet-hours", expect.objectContaining({ method: "POST", body: '{"start":"22:00","end":"07:00"}' })));

});
