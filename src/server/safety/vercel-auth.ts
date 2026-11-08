import { ArmorAccessTokenError, type AccessTokenProvider } from "./model-armor";
import { timedArmorStage } from "./armor-timing";
import { armorCall } from "./armor-timeout";

type Env = Readonly<Record<string, string | undefined>>;
const object = (v: unknown): Record<string, unknown> | undefined => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : undefined;
const token = (v: unknown): v is string => typeof v === "string" && v.length > 0 && !/\s/.test(v);

/** Keyless Vercel OIDC -> Google STS -> service account access token.
 * JL supplies @vercel/oidc getVercelOidcToken in the server composition root.
 * Cache only in this provider instance; never persist tokens or accept client JWTs.
 * The Google provider must restrict issuer, audience, team, project and environment.
 */
export function createVercelTokenProvider(options: { env?: Env; getVercelOidcToken: () => Promise<string> | string; fetch?: typeof fetch }): AccessTokenProvider {
  const env = options.env ?? process.env, fetcher = options.fetch ?? fetch;
  const number = env.MODEL_ARMOR_WIF_PROJECT_NUMBER, pool = env.MODEL_ARMOR_WIF_POOL, provider = env.MODEL_ARMOR_WIF_PROVIDER, account = env.MODEL_ARMOR_SERVICE_ACCOUNT;
  const validId = (v: string | undefined) => v !== undefined && /^[a-z][a-z0-9-]{3,31}$/.test(v) && !v.startsWith("gcp-");
  const configured = !!number && /^[1-9][0-9]{5,19}$/.test(number) && validId(pool) && validId(provider) && !!account && /^[a-z][a-z0-9-]{4,28}[a-z0-9]@[a-z][a-z0-9-]{4,61}[a-z0-9]\.iam\.gserviceaccount\.com$/.test(account);
  let cached: { value: string; expiry: number } | undefined;
  let inFlight: Promise<string> | undefined;
  const refresh = async (signal: AbortSignal) => {
    if (!configured) throw new ArmorAccessTokenError("model_armor_configuration", false);
    let oidc: string;
    try { oidc = await timedArmorStage("armor_oidc", () => armorCall(signal, async () => options.getVercelOidcToken())); }
    catch (error) { if (error instanceof ArmorAccessTokenError) throw error; throw new ArmorAccessTokenError("model_armor_unavailable", true); }
    if (!token(oidc)) throw new ArmorAccessTokenError("model_armor_authentication", false);
    const post = async (url: string, body: unknown, bearer?: string) => armorCall(signal, async callSignal => {
      callSignal.throwIfAborted();
      let response: Response;
      try { response = await fetcher(url, { method: "POST", redirect: "error", signal: callSignal, headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) }, body: JSON.stringify(body) }); }
      catch { throw new ArmorAccessTokenError("model_armor_unavailable", true); }
      if (!response.ok) throw new ArmorAccessTokenError(response.status === 429 || response.status >= 500 ? "model_armor_unavailable" : "model_armor_authentication", response.status === 429 || response.status >= 500);
      try { return object(await response.json()); }
      catch { throw new ArmorAccessTokenError("model_armor_authentication", false); }
    });
    const scope = "https://www.googleapis.com/auth/cloud-platform";
    const exchanged = await timedArmorStage("armor_sts", () => post("https://sts.googleapis.com/v1/token", {
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      audience: `//iam.googleapis.com/projects/${number}/locations/global/workloadIdentityPools/${pool}/providers/${provider}`,
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt", subjectToken: oidc, scope,
    }));
    if (!token(exchanged?.access_token) || exchanged.token_type !== "Bearer") throw new ArmorAccessTokenError("model_armor_authentication", false);
    const federatedToken = exchanged.access_token;
    const impersonated = await timedArmorStage("armor_impersonation", () => post(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${account}:generateAccessToken`, { scope: [scope], lifetime: "600s" }, federatedToken));
    const expiry = typeof impersonated?.expireTime === "string" ? Date.parse(impersonated.expireTime) : NaN;
    if (!token(impersonated?.accessToken) || !Number.isFinite(expiry) || expiry <= Date.now() + 30000) throw new ArmorAccessTokenError("model_armor_authentication", false);
    signal.throwIfAborted();
    cached = { value: impersonated.accessToken, expiry };
    return cached.value;
  };
  return async signal => {
    signal.throwIfAborted();
    if (cached && cached.expiry > Date.now() + 30000) return cached.value;
    if (!inFlight) {
      // Refresh has its own deadline, so one caller's cancellation cannot abort peers.
      const refreshSignal = AbortSignal.timeout(5000);
      const timeout = new Promise<never>((_, reject) => {
        refreshSignal.addEventListener("abort", () => reject(new ArmorAccessTokenError("model_armor_unavailable", true)), { once: true });
      });
      const pending = Promise.race([refresh(refreshSignal), timeout]);
      inFlight = pending;
      void pending.finally(() => { if (inFlight === pending) inFlight = undefined; }).catch(() => {});
    }
    const pending = inFlight;
    return new Promise<string>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
      pending.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
    });
  };
}
