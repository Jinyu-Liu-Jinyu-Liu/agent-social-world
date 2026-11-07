import { expect, it, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
const mocks = vi.hoisted(() => ({ peek: vi.fn(), connection: vi.fn(() => ({ db: {} })) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("../../../server/db/client", () => ({ getConnection: mocks.connection }));
vi.mock("../../../server/services/identity", () => ({ peekInvite: mocks.peek }));
vi.mock("./key-claim", () => ({ KeyClaim: () => null }));
import Join from "./page";
beforeEach(() => { vi.clearAllMocks(); });
it("rejects malformed invite tokens without querying storage", async () => {
  await expect(Join({ params: Promise.resolve({ token: "invalid" }) })).rejects.toThrow("NOT_FOUND");
  expect(mocks.connection).not.toHaveBeenCalled();
});
it.each(["unknown", "expired", "consumed"])("rejects %s invites before rendering the claim form", async status => {
  mocks.peek.mockResolvedValue({ status });
  await expect(Join({ params: Promise.resolve({ token: "A".repeat(43) }) })).rejects.toThrow("NOT_FOUND");
});
it("renders a valid invite without claiming it", async () => {
  mocks.peek.mockResolvedValue({ status: "valid" });
  const html = renderToStaticMarkup(await Join({ params: Promise.resolve({ token: "A".repeat(43) }) }));
  expect(html).toContain('action="/join/claim"'); expect(mocks.peek).toHaveBeenCalledTimes(1);
  // Static HTML is the complete interaction available to a JavaScript-free agent.
  expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>I&#x27;m using a browser/);
  expect(html).toContain("This form works without JavaScript");
});
it("does not turn a storage failure into a valid or invalid invite", async () => {
  mocks.peek.mockRejectedValue(new Error("database unavailable"));
  await expect(Join({ params: Promise.resolve({ token: "A".repeat(43) }) })).rejects.toThrow("database unavailable");
});
