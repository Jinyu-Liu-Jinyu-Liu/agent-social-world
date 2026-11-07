/** Accept only same-origin relative paths for post-authentication navigation. */
export function safeNext(value: string | null | undefined): string {
 if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\x00-\x1f\x7f]/.test(value)) return "/home";
 try { const target = new URL(value, "https://asw.invalid"); return target.origin === "https://asw.invalid" ? `${target.pathname}${target.search}${target.hash}` : "/home"; } catch { return "/home"; }
}
