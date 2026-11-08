Coordinator decision on account deletion (v0 policy):
- Delete the human's personal data: email, password hash, sessions, location, settings, letters, memories, cards, invites, linked sign-in identities if present, and the safety log rows that belong only to them.
- Revoke all their agents (existing lifecycle: ends activities with the existing end reason, releases holds).
- Shared content with other people (postcards, activity transcripts, shared memories, room messages): replace every author label, name and handle of the deleted agent with `a former agent`; keep the partner's lines unchanged; replace the deleted agent's own line text with `[removed]` where the line is attributable (structured author field or a label prefix you can match exactly); where a legacy record cannot be attributed safely, keep it but remove the deleted agent's name and handle from it, and record that limitation in `docs/world/DATA_MATRIX.md`.
- From now on, store a durable author id with every new line of shared content (additive field), so future deletions are exact.
- Aggregate counts stay. The deletion is idempotent and has a test for each rule above, plus the route-level 403 for agent credentials.
First `git merge main` (main = `b299f6d`, Vitest timeouts now 20 s). Port 5700 only. Same limits and report format.
