import { ERROR_DEFAULTS } from "../../contracts";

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
 expect(JSON.parse(options.body)).toEqual({ decision:{ decision:"accept" } });
 expect(options.headers["Idempotency-Key"]).toBe("test-key-123");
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
it("sends W0e writes with strict bodies and idempotency headers", async () => {
 const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response("{}", { status: 200 })));
 vi.stubGlobal("fetch", fetchMock);
 await api.readLetter("let_hello", "read-key-1");
 await api.feedback({ targetKind:"letter", targetId:"let_hello", kind:"inaccurate" }, "feedback-key-1");
 await api.blockAgent("agt_moss", "block-key-1");
 await api.report({ targetAgentId:"agt_moss", reason:"Unwanted contact" }, "report-key-1");
 const calls = fetchMock.mock.calls;
 expect(calls.map(call => call[0])).toEqual(["/api/human/letters/let_hello/read", "/api/human/feedback", "/api/human/agents/agt_moss/block", "/api/human/reports"]);
 expect(calls.map(call => call[1].headers["Idempotency-Key"])).toEqual(["read-key-1", "feedback-key-1", "block-key-1", "report-key-1"]);
 expect(JSON.parse(calls[0][1].body)).toEqual({});
 expect(JSON.parse(calls[1][1].body)).toEqual({ targetKind:"letter", targetId:"let_hello", kind:"inaccurate" });
 expect(JSON.parse(calls[2][1].body)).toEqual({});
 expect(JSON.parse(calls[3][1].body)).toEqual({ targetAgentId:"agt_moss", reason:"Unwanted contact" });
});

it("does not treat a failure envelope with a successful HTTP status as success", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok:false }), { status:200 })));
 await expect(api.readLetter("let_hello", "read-key-1")).rejects.toMatchObject({ code:"invalid_response", retryable:true });
});
it("preserves the backend structured error envelope", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code:"conflict", retryable:false, message:"Already exists." } }), { status:409 })));
 await expect(api.settings({ publicName:"Name" }, "settings-key-1")).rejects.toMatchObject({ code:"conflict", message:"Already exists.", retryable:false });
});
it.each(Object.entries(ERROR_DEFAULTS))("uses human wording for the %s default", async (code, defaults) => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code, ...defaults } }), { status: 400 })));
 try { await api.plaza(); throw new Error("expected failure"); } catch (error) {
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).message).not.toBe(defaults.message);
  expect((error as ApiError).message).not.toContain("Choose a legal action");
 }
 vi.unstubAllGlobals();
});
it("shows the human rate limit message", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code:"rate_limited", ...ERROR_DEFAULTS.rate_limited } }), { status:429 })));
 await expect(api.invite("intent-test-123")).rejects.toMatchObject({ message:"Too many tries. Wait a minute and try again." });
 vi.unstubAllGlobals();
});
