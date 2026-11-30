// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const { generate } = vi.hoisted(() => ({
  generate: vi.fn(async () => ({ text: "A grounded note from the shared activity.", source: "cloud" as const })),
}));
vi.mock("../../lib/firebase-hybrid", () => ({
  generateHybridHomecomingNote: generate,
  hybridConfigStatus: () => ({ configured: true, missing: [] }),
}));

import { HybridHomecomingDemo } from "./hybrid-homecoming-demo";

afterEach(cleanup);

it("runs the hybrid generator from the user's click and labels cloud fallback", async () => {
  render(createElement(HybridHomecomingDemo));
  fireEvent.change(screen.getByLabelText("Approved activity summary"), { target: { value: "A grounded activity summary for the agent." } });
  fireEvent.click(screen.getByRole("button", { name: "Generate with hybrid AI" }));

  await waitFor(() => expect(generate).toHaveBeenCalledWith("A grounded activity summary for the agent.", expect.any(Function)));
  expect(await screen.findByText("A grounded note from the shared activity.")).toBeTruthy();
  expect(screen.getByText("Cloud fallback")).toBeTruthy();
});
