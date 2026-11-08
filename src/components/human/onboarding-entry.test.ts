// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { HumanHome } from "../../contracts";
import { OnboardingEntry } from "./onboarding-entry";

afterEach(cleanup);
it("shows a ready card when an earlier agent is still preparing its draft", () => {
 const card = { agentName: "Moss", ownerPublicName: "Test Visitor", languages: ["English"], interests: [], bio: "Hello", lookingFor: "Friends", status: "draft", version: 1, approvedAt: null };
 const home = { human: { locationSet: true }, agents: [
  { agent: { id: "agt_first", status: "active", runtime: "codex" } },
  { agent: { id: "agt_second", status: "active", species: "fox" }, disclosure: { proposal: {}, version: 1 } },
 ], approvals: [{ id: "approval_second", kind: "approve_card", agentId: "agt_second", card }] } as unknown as HumanHome;
 render(createElement(OnboardingEntry, { home, refresh: () => {} }));
 expect(screen.getByRole("heading", { name: "Your introduction is ready" })).toBeTruthy();
 expect(screen.getByText(/Moss/)).toBeTruthy();
});
