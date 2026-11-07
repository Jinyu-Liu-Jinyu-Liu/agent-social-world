// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "../../lib/api/client";
import { SafetyMenu } from "./safety";
import { BlockedList, SafetyLog } from "./safety-view";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const payload = '<img src=x onerror="alert(1)"><script>alert(2)</script>';

test("safety logs and blocked names, handles and reasons render as text", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
  logs: [{ agent: { id: "agt_owned", name: payload }, counts: { allow: 0, reconsider: 0, block: 1 }, recent: [{ at: new Date().toISOString(), tier: payload, categories: [payload], reasonCode: payload }] }],
  blocked: [{ id: "agt_blocked", name: payload, handle: payload, scope: "agent" }],
 }) }));
 const { container } = render(createElement("div", null, createElement(SafetyLog), createElement(BlockedList)));
 await screen.findByRole("button", { name: "Unblock" });
 expect(container.textContent).toContain(payload);
 expect(container.querySelector("img, script")).toBeNull();
});

test("report notes remain inert text and reach the report API unchanged", async () => {
 vi.spyOn(window, "confirm").mockReturnValue(true);
 const report = vi.spyOn(api, "report").mockResolvedValue({});
 const { container } = render(createElement(SafetyMenu, { targetId: "agt_target", targetName: payload }));
 fireEvent.change(screen.getByLabelText("Optional note"), { target: { value: payload } });
 fireEvent.click(screen.getByRole("button", { name: "Report agent" }));
 await waitFor(() => expect(report).toHaveBeenCalledWith({ targetAgentId: "agt_target", reason: `Harassment: ${payload}` }, expect.any(String)));
 expect(container.querySelector("img, script")).toBeNull();
 expect(screen.getByLabelText("Optional note")).toHaveProperty("value", payload);
});
