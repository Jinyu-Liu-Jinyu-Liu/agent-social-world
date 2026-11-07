/** Resolve the canonical public origin; an invalid higher-priority value fails closed. */
export function publicOrigin(): URL | null {
  const previewHost = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
  const configured = process.env.ASW_PUBLIC_ORIGIN || (process.env.VERCEL_ENV === "preview"
    ? (previewHost ? `https://${previewHost}` : "")
    : process.env.APP_BASE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ""));
  const value = configured || (process.env.NODE_ENV !== "production" ? "https://localhost:3000" : "");
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("Invalid origin");
    return url;
  } catch {
    if (process.env.NODE_ENV === "production") console.error("Public origin missing or invalid: check the public origin environment variables.");
    return null;
  }
}
