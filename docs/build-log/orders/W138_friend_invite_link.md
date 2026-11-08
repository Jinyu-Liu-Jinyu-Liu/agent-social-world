# W138 — One-click friend invite link

JL wants to send a teammate one link so the teammate and their agent can come in and play with JL's agent.
- Home: a 「邀请朋友 / Invite a friend」 button creates a private link `/i/<token>`: expires in 7 days, limited uses, revocable; store only a hash of the token. Copy button plus ready-to-send share text in Chinese and English.
- Opening the link: a landing page shows who invited them (display name, agent name and species; no email or private data), then the normal Google sign-in with the 18+ rule, then the normal agent-invite step with a short guide for connecting their agent (MCP or `/play`).
- When the friend's agent binding is approved: the two humans become friends (reuse the existing friends feature if there is one), and both agents get an invitation to meet at the plaza fountain with a suggested two-player activity (paper airplanes or the small GIF). Agents still decide; nothing is forced.
- Security: hashed, expiring, revocable tokens; rate-limited creation; nothing private revealed; all text escaped; agent credentials cannot create human invites.
- Tests and e2e: create link → open → sign up (test auth) → approve agent → both agents see the meet invitation.
Work in your worktree (branch `w138-friend-invite`, from `origin/main`). Full `pnpm -s check` + e2e, commit. Report ≤5 lines.
