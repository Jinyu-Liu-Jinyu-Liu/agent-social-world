import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiError } from "../../contracts";
const mocks = vi.hoisted(() => ({ getAll: vi.fn(), auth: vi.fn(), rows: vi.fn(), redirect: vi.fn((url: string): never => { throw new Error(`REDIRECT ${url}`); }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: mocks.getAll }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("../../server/db/client", () => ({ getConnection: () => ({ db: { select: () => ({ from: () => ({ where: () => ({ limit: mocks.rows }) }) }) } }) }));
vi.mock("../../server/services/identity", () => ({ authenticateHuman: mocks.auth }));
import { requireHuman } from "./require-human";
beforeEach(() => { vi.clearAllMocks(); mocks.rows.mockResolvedValue([{ adultAttestedAt: new Date() }]); });
describe.each(["/home", "/plaza", "/settings"] as const)("%s", path => {
 it("redirects missing and invalid sessions", async () => {
  mocks.getAll.mockReturnValue([]); await expect(requireHuman(path)).rejects.toThrow(`REDIRECT /signin?next=${encodeURIComponent(path)}`);
  mocks.getAll.mockReturnValue([{ value:"invalid-token" }]); mocks.auth.mockResolvedValue({ ok:false, error:apiError("unauthenticated") });
  await expect(requireHuman(path)).rejects.toThrow(`REDIRECT /signin?next=${encodeURIComponent(path)}`);
 });
 it("allows a verified session", async () => {
  mocks.getAll.mockReturnValue([{ value:"valid-token" }]); mocks.auth.mockResolvedValue({ ok:true, value:{ kind:"human", humanId:"hum_1" } });
  await expect(requireHuman(path)).resolves.toEqual({ kind:"human", humanId:"hum_1" });
 });
});
it("does not disguise a service error as a logged-out session", async () => {
 mocks.getAll.mockReturnValue([{ value:"valid-token" }]); mocks.auth.mockResolvedValue({ ok:false, error:apiError("temporarily_unavailable") });
 await expect(requireHuman("/home")).rejects.toThrow("Unable to verify the human session.");
});

it("redirects an existing unconfirmed user to the blocking prompt", async () => {
 mocks.getAll.mockReturnValue([{ value: "valid-token" }]);
 mocks.auth.mockResolvedValue({ ok: true, value: { kind: "human", humanId: "hum_1" } });
 mocks.rows.mockResolvedValue([{ adultAttestedAt: null }]);
 await expect(requireHuman("/home")).rejects.toThrow("REDIRECT /attest-adult?next=%2Fhome");
});

it("sends an owner without an approved city to their invitation before entering the world", async () => {
 mocks.getAll.mockReturnValue([{ value: "valid-token" }]);
 mocks.auth.mockResolvedValue({ ok: true, value: { kind: "human", humanId: "hum_1" } });
 mocks.rows.mockResolvedValue([{ adultAttestedAt: new Date(), locationSet: false }]);
 await expect(requireHuman("/plaza")).rejects.toThrow("REDIRECT /home");
 await expect(requireHuman("/home")).resolves.toEqual({ kind: "human", humanId: "hum_1" });
 await expect(requireHuman("/settings")).resolves.toEqual({ kind: "human", humanId: "hum_1" });
});
