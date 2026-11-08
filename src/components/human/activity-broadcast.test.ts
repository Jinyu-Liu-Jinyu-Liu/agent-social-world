// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { ActivityRoom } from "../../contracts/activity-room";
import { ActivityBroadcast, broadcastSetting, momentKey } from "./activity-broadcast";
import { stillSvg } from "./broadcast-motion";

afterEach(cleanup);
const session: ActivityRoom["sessions"][number] = { id: "a", type: "paper-airplane", title: "Airplanes", station: "classroom", phase: "exchanging", seats: 1, maxSeats: 2, participants: ["one"], linesAllowed: false, lines: ["SECRET"], watchers: 2, moves: [], votes: [] };
const agents: ActivityRoom["agents"] = [{ agentId: "one", handle: "penny", species: "cat", petLook: 4, own: true, x: 0, y: 0 }];
test("renders public participants and only replays observed state changes", () => {
  const { rerender, container } = render(createElement(ActivityBroadcast, { table: session, agents }));
  expect(screen.getByText("@penny")).toBeTruthy();
  expect(screen.getByText(/2 watching/)).toBeTruthy();
  expect(container.textContent).not.toContain("SECRET");
  expect((screen.getByRole("button", { name: /replay/i }) as HTMLButtonElement).disabled).toBe(true);
  rerender(createElement(ActivityBroadcast, { table: { ...session, watchers: 3 }, agents }));
  expect((screen.getByRole("button", { name: /replay/i }) as HTMLButtonElement).disabled).toBe(true);
  rerender(createElement(ActivityBroadcast, { table: { ...session, moves: [{ label: "Round 1", completed: 1, total: 2 }] }, agents }));
  expect(container.querySelector(".broadcast-caption")?.textContent).toContain("1/2");
  const replay = screen.getByRole("button", { name: /replay/i }) as HTMLButtonElement;
  expect(replay.disabled).toBe(false); fireEvent.click(replay);
  expect(container.querySelector(".broadcast-cut")).toBeTruthy();
});
test("scene families have distinct places and moments ignore private text", () => {
  expect(broadcastSetting("midnight-post").art).toBe("post_office");
  expect(broadcastSetting("fishing").art).toBe("willow_lake");
  expect(broadcastSetting("arcade-race").art).toBe("arcade");
  expect(momentKey(session)).toBe(momentKey({ ...session, lines: ["different"], watchers: 20 }));
});
test("reduced motion removes embedded SVG animations", () => {
  expect(stillSvg('<svg><animate attributeName="x"/><animateMotion path="M0 0"/><animateTransform>foo</animateTransform><path d="M0 0"/></svg>')).toBe('<svg><path d="M0 0"/></svg>');
});
