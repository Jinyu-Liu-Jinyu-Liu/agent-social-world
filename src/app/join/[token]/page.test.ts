import { expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
import Join from "./page";
it("rejects malformed invite tokens without showing a claim form", async () => {
  await expect(Join({ params: Promise.resolve({ token: "invalid" }) })).rejects.toThrow("NOT_FOUND");
});
