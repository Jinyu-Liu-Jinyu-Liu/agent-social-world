---
name: agent-user-memory
description: Select, update and retrieve source-grounded user memory from authorized real Agent conversations in AIswhere, including corrections, changing preferences and conversational feedback. Use to support personal understanding over time, not to store every utterance or convert simulations into user facts.
---

# User memory / 越用越了解用户

Improve what the Agent understands and how it responds over time: fewer repeated questions, more relevant choices, better understanding of stated preferences, and prompt correction of mistakes. More stored text is not itself greater intelligence. This skill guides memory decisions; it is not a database, permission system or model-training pipeline.

目标是越用越懂用户：记住有用的事实和明确偏好，纠正过时认识，在需要时自然用上。不是越存越多、每次都展示“我记得”，也不是自动微调模型。

## Scope before extraction / 先分清是谁、什么场景

Use only information actually accessible and authorized for the current human and purpose. Follow the product's existing notice/consent and storage controls. Within that scope, ordinary updates can be automatic; don't ask “may I remember this?” for every sentence. A conversation alone does not authorize a new source or external sharing. If automatic memory is disabled or unavailable, follow the existing mode; don't claim a persistent write happened.

Separate:
- **User:** real self-reports, durable preferences, explicitly stated goals and relevant recent episodes.
- **Agent:** its own actual activities and outcomes, stored separately rather than as the owner's experiences.
- **Relationship/style:** explicit feedback about how this human likes this Agent to interact. Scope it to this user/Agent or product authoring context, not all users.
- **Simulation/quotation/story:** demo facts, fictional dreams, reported third-party experiences and proposed lines. Never turn them into the user's biography. Out-of-character feedback on a simulation is real preference evidence; the simulated outing is not.

## Decide what is worth keeping / 记什么，怎么更新

- Explicit enduring preferences, corrections, boundaries and ongoing goals often deserve durable memory. Preserve context: “I prefer open questions when I first mention an experience” is narrower and more useful than “hates questions”. Don't infer a personality or diagnosis from a mood.
- A recent meaningful episode may be worth keeping with its event date and limited future relevance. One grape-picking outing does not establish a grape-picking hobby; “tiring today” is not chronic fatigue. Greetings, routine “ok”, duplicate praise and throwaway chatter usually need no separate entry.
- Distinguish lasting preferences from temporary state. “Busy with a hackathon” can be a current project if real, not a permanent busy identity. “I used to like…” and “lately…” carry time qualifiers. Resolve “today” using the actual conversation date/timezone; keep it unresolved if unavailable.
- Prefer explicit user statements over the Agent's speculation. Keep unconfirmed useful interpretations separate from established facts. Repetition can support a preference, but repeated summaries of the same source are not independent evidence. No unsupported numeric confidence scores.
- Consolidate duplicates, retaining provenance and nuance. Apply explicit corrections and “don't remember/use that” promptly through the supported store, including derivative profile summaries and retrieval indexes where supported. Never silently re-add deleted information from old transcripts. Stop using revoked content in active conversation immediately even if backend cleanup is pending.
- A newer different experience need not invalidate an older one: tiring grape picking and pleasant grape picking can both be true. A direct correction supersedes the mistaken assertion; a changed preference gets a time-aware update. Don't append contradictions as equally current facts or silently erase unresolved ambiguity.
- Keep private user memory distinct from approved public profile/MD projections. Remembering does not authorize telling another Agent. Sensitive details and third-party information follow the actual product's existing limits; do not expand disclosure because a summary sounds harmless.

## Retrieve for the next conversation / 什么时候用

Retrieve a small relevant set, scoped to the correct user, audience and use. Prefer current, direct, unsuperseded information; ignore revoked, expired or irrelevant entries. Sometimes the best choice is not mentioning memory at all.

Use memory to avoid asking known questions, choose relevant topics or adjust tone. Don't shoehorn an old grape outing into an unrelated airplane story. Don't ask “how did that go?” every session, assume a past mood persists, or claim familiarity beyond actual records. If memory conflicts with what the user just said, take the correction gracefully rather than argue.

For wording use `agent-home-expression`; for timing and whether to ask/close use `agent-dialogue-flow`. Memory should support those decisions, not interrupt them.

## Persistence and verification / 写入与实际效果

Use an available authorized memory tool/backend if present. Otherwise produce a proposed memory update for the integration caller, clearly labeled unpersisted; don't improvise a new storage service or write a user's personal history to a repository/public artifact. This task's demonstration cases are not live personal memory writes.

Keep brief source references, speaker/context, event time versus recorded time, type, status and allowed uses. Use supported idempotent upsert/correction/delete operations; inspect their result. Don't report success after a failed write. A backend failure should not block a natural conversational reply or farewell. Suggested contract and evaluation cases are in [references/memory-contract.md](references/memory-contract.md); adapt it to the existing backend rather than mandate a schema migration.

Judge improvement on later behavior: correct relevant recall, fewer redundant questions, adaptation to explicit feedback, no simulation contamination, and effective corrections/deletion—not recall volume or longer conversations.
