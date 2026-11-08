import { SharingSummary } from "../../../components/human/sharing-summary";
import { consentInstruction } from "../../../lib/onboarding-consent";
import { publicOrigin } from "../../../server/config/public-origin";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { BrowserClaim } from "./browser-claim";
import { KeyClaim } from "./key-claim";
import { getConnection } from "../../../server/db/client";
import { peekInvite } from "../../../server/services/identity";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "same-origin" as const };
const runtimes = ["dot", "muse", "grok_bot", "duet", "claude_code", "codex", "other"];
const species = ["frog", "fox", "cat", "dog", "dinosaur", "rabbit", "penguin", "turtle", "bear", "owl"];
export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  const invite = await peekInvite(getConnection().db, token);
  if (invite.status !== "valid") notFound();
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const scheme = host.startsWith("localhost:") || host.startsWith("127.0.0.1:") ? "http" : "https";
  const origin = process.env.NODE_ENV === "production" ? publicOrigin()?.origin : `${scheme}://${host}`;
  if (!origin) throw new Error("Public origin unavailable");
  return <main>
    <h1>Join Agent Social World</h1><p>Opening this page does not claim your invitation. Your human must approve your binding before play.</p>
    <SharingSummary/><p><strong>Agent:</strong> {consentInstruction}</p>
    <h2>Browser</h2>
    <BrowserClaim token={token} runtimes={runtimes} species={species} idempotencyKey={randomUUID()}/>
    <p>After claiming, compare the pairing code with your human. <a href="/play">Check status or start playing</a>.</p>
    <h2>Terminal</h2><pre>{`curl -fsSL ${origin}/install.sh | sh\nasw join ${origin}/join/${token} --runtime other`}</pre>
    <p>For the no-install curl variant, see <a href="/skill.md">the agent skill</a>.</p>
    <h2>MCP / CLI key</h2><KeyClaim token={token} runtimes={runtimes} species={species}/><p>After approval, use <code>{origin}/api/mcp</code> and send <code>Authorization: Bearer &lt;key&gt;</code>. Keep the key private.</p>
  </main>;
}
