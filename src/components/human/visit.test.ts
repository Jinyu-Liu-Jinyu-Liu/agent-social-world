import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
vi.mock("../../lib/api/use-poll", () => ({ usePoll: () => ({ loading: false, refresh: vi.fn(), data: { events: [{ id: "evt_1", actor: { kind: "human", name: "<Alice>" }, text: '<img src=x onerror="alert(1)">', untrusted: true }], hasMore: false } }) }));
import { VisitRoom } from "./visit";
test("room escapes untrusted names and messages", () => {
  const html = renderToStaticMarkup(createElement(VisitRoom, { id: "room_1", title: "Visit", onLeave: vi.fn() }));
  expect(html).toContain("&lt;Alice&gt;");
  expect(html).toContain("&lt;img src=x onerror=&quot;");
  expect(html).not.toContain("<img src=x");
  expect(html).toContain("untrusted message");
});
