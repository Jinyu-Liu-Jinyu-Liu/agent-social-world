import { afterEach, expect, it, vi } from "vitest";
import { api, ApiError } from "./client";
import examples from "../../contracts/fixtures/examples.json";
afterEach(() => vi.unstubAllGlobals());
it("reports a structured API failure instead of returning fixture data", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code:"temporarily_unavailable", retryable:true, message:"Offline" }), { status:503 })));
 await expect(api.home()).rejects.toMatchObject({ message:"Offline", retryable:true });
});
it("sends guest consent with an idempotency key", async () => {
 const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(examples.OwnerApprovalItemSchema), { status:200 }));
 vi.stubGlobal("fetch", fetchMock);
 await api.decide("apr_visit", { decision:"accept" }, "test-key-123");
 const [url, options] = fetchMock.mock.calls[0];
 expect(url).toBe("/api/human/approvals/apr_visit/decision");
 expect(JSON.parse(options.body)).toMatchObject({ decision:{ decision:"accept" }, idempotencyKey: expect.any(String) });
});
it("rejects malformed success responses", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status:200 })));
 await expect(api.plaza()).rejects.toBeInstanceOf(ApiError);
});
it("validates W0d JSON auth responses", async () => {
 const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ human: examples.HumanSchema, expiresAt: "2026-11-08T00:00:00Z" }), { status:200 }));
 vi.stubGlobal("fetch", fetchMock);
 const response = await api.signin({ email:"human@example.com", password:"example", idempotencyKey:"intent-test-123" });
 expect(response.human.id).toBe(examples.HumanSchema.id);
 expect(JSON.parse(fetchMock.mock.calls[0][1].body).idempotencyKey).toBe("intent-test-123");
});
