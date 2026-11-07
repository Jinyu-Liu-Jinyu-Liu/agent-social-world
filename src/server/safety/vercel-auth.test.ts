import { expect, it, vi } from "vitest";
import { createVercelTokenProvider } from "./vercel-auth";
import { createModelArmor } from "./model-armor";
const env = { MODEL_ARMOR_WIF_PROJECT_NUMBER: "123456789", MODEL_ARMOR_WIF_POOL: "vercel", MODEL_ARMOR_WIF_PROVIDER: "production", MODEL_ARMOR_SERVICE_ACCOUNT: "asw-armor@synthetic-project.iam.gserviceaccount.com" };
it("exchanges current Vercel OIDC through fixed STS and service account impersonation endpoints", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "federated", token_type: "Bearer" }))).mockResolvedValueOnce(new Response(JSON.stringify({ accessToken: "short-lived-google", expireTime: "2099-01-01T00:00:00Z" })));
  const getVercelOidcToken = vi.fn().mockResolvedValue("synthetic.vercel.oidc");
  const getAccessToken = createVercelTokenProvider({ env, fetch: fetcher, getVercelOidcToken });
  const signal = new AbortController().signal;
  expect(await getAccessToken(signal)).toBe("short-lived-google");
  const [stsUrl, sts] = fetcher.mock.calls[0];
  expect(stsUrl).toBe("https://sts.googleapis.com/v1/token");
  expect(JSON.parse(sts!.body as string)).toMatchObject({ audience: "//iam.googleapis.com/projects/123456789/locations/global/workloadIdentityPools/vercel/providers/production", subjectTokenType: "urn:ietf:params:oauth:token-type:jwt", subjectToken: "synthetic.vercel.oidc", scope: "https://www.googleapis.com/auth/cloud-platform" });
  const [iamUrl, iam] = fetcher.mock.calls[1];
  expect(iamUrl).toBe("https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/asw-armor@synthetic-project.iam.gserviceaccount.com:generateAccessToken");
  expect(iam).toMatchObject({ signal, redirect: "error", headers: { Authorization: "Bearer federated" } });
  expect(JSON.parse(iam!.body as string)).toEqual({ scope: ["https://www.googleapis.com/auth/cloud-platform"], lifetime: "600s" });
  expect(getVercelOidcToken).toHaveBeenCalledTimes(1);
});
it("rejects invalid WIF configuration without acquiring ambient credentials", async () => {
  const getVercelOidcToken = vi.fn(); const fetcher = vi.fn();
  await expect(createVercelTokenProvider({ env: {}, getVercelOidcToken, fetch: fetcher })(new AbortController().signal)).rejects.toMatchObject({ code: "model_armor_configuration", retryable: false });
  expect(getVercelOidcToken).not.toHaveBeenCalled(); expect(fetcher).not.toHaveBeenCalled();
});
it.each([[403, false], [429, true], [503, true]])("propagates WIF HTTP %s as a sanitized typed failure", async (status, retryable) => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("PRIVATE_CANARY", { status: status as number }));
  const getAccessToken = createVercelTokenProvider({ env, fetch: fetcher, getVercelOidcToken: async () => "oidc" });
  const result = await createModelArmor({ env: { MODEL_ARMOR_PROJECT: "synthetic-project", MODEL_ARMOR_REGION: "us-central1", MODEL_ARMOR_TEMPLATE: "outbound", MODEL_ARMOR_POLICY_VERSION: "1" }, getAccessToken }).check("Hello");
  expect(result).toMatchObject({ ok: false, error: { retryable } });
  expect(JSON.stringify(result)).not.toContain("PRIVATE_CANARY");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("rejects malformed or expired impersonated credentials and redacts SDK failures", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "federated", token_type: "Bearer" }))).mockResolvedValueOnce(new Response(JSON.stringify({ accessToken: "old", expireTime: "2000-01-01T00:00:00Z" })));
  await expect(createVercelTokenProvider({ env, fetch: fetcher, getVercelOidcToken: async () => "oidc" })(new AbortController().signal)).rejects.toMatchObject({ code: "model_armor_authentication" });
  const provider = createVercelTokenProvider({ env, getVercelOidcToken: () => { throw Error("PRIVATE_CANARY"); } });
  await expect(provider(new AbortController().signal)).rejects.toMatchObject({ code: "model_armor_unavailable", retryable: true });
});

it("reuses a warm token and refreshes shortly before expiry", async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async url => String(url).includes("sts.googleapis")
      ? Response.json({ access_token: "federated", token_type: "Bearer" })
      : Response.json({ accessToken: "google", expireTime: new Date(Date.now() + 60000).toISOString() }));
    const provider = createVercelTokenProvider({ env, fetch: fetcher, getVercelOidcToken: () => "oidc" });
    const signal = new AbortController().signal;
    await provider(signal); await provider(signal);
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(30001);
    await provider(signal);
    expect(fetcher).toHaveBeenCalledTimes(4);
  } finally { vi.useRealTimers(); }
});

it("shares concurrent refreshes and isolates caller cancellation", async () => {
  let release!: (token: string) => void;
  const oidc = new Promise<string>(resolve => { release = resolve; });
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ access_token: "federated", token_type: "Bearer" })).mockResolvedValueOnce(Response.json({ accessToken: "google", expireTime: "2099-01-01T00:00:00Z" }));
  const provider = createVercelTokenProvider({ env, fetch: fetcher, getVercelOidcToken: () => oidc });
  const first = new AbortController();
  const cancelled = provider(first.signal);
  const second = provider(new AbortController().signal);
  first.abort(); release("oidc");
  await expect(cancelled).rejects.toBeDefined();
  await expect(second).resolves.toBe("google");
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("does not cache failed refreshes", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("failure", { status: 503 })).mockResolvedValueOnce(Response.json({ access_token: "federated", token_type: "Bearer" })).mockResolvedValueOnce(Response.json({ accessToken: "google", expireTime: "2099-01-01T00:00:00Z" }));
  const provider = createVercelTokenProvider({ env, fetch: fetcher, getVercelOidcToken: () => "oidc" });
  const signal = new AbortController().signal;
  await expect(provider(signal)).rejects.toMatchObject({ code: "model_armor_unavailable", retryable: true });
  await expect(provider(signal)).resolves.toBe("google");
  expect(fetcher).toHaveBeenCalledTimes(3);
});
