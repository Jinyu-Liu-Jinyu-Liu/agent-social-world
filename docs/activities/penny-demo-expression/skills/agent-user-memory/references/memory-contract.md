# Memory integration and evaluation / 记忆接入与验收

This is an adapter contract proposal, not an implemented persistence service. Use actual supported fields. An authorized real conversation may yield no memory update.

## Minimal update proposal

- `operation`: upsert / supersede / delete / no-op (map to backend capabilities).
- `subject`: actual user or Agent ID; `scope`: user facts, Agent episode or relationship/style.
- `content`: a short narrow assertion in natural language, preserving qualifications.
- `kind`: preference / ongoing-goal / episode / temporary-state / interaction-preference.
- `sourceRefs`: actual message/event IDs; speaker, real/simulation context and direct statement versus interpretation. Don't manufacture IDs when absent.
- `eventTime`, `recordedAt`, optional `validUntil` or review condition; unresolved dates stay unresolved.
- `status`: active / tentative / superseded / revoked; `supersedes`: old supported record ID if available.
- `allowedUses`, `audience`: inherited from actual grants, default private where permitted; not new public disclosure permission.
- `persisted`: only true after an actual successful write receipt/version. A proposal is not a write.

Prefer a concise assertion over full transcript storage. Confidence is provenance-based (explicit, contextual, tentative), not an invented probability. The memory service is responsible for ownership, permissions, durability, encryption, revocation and transport security; skill prose cannot provide those guarantees.

## Examples / 例子

**Real user says:** “I prefer open-ended questions unless there’s a specific detail worth asking about.”
- Useful style memory: “When first sharing an experience, prefers an open invitation rather than arbitrary either/or questions; specific follow-ups are welcome when grounded in a meaningful detail.”
- Not: “User dislikes questions.” Use this to choose a conversational move, not repeat this rule in every reply.

**In a simulation:** Human says “I went grape picking with friends today. It was tiring, but the grapes were good.”
- No real user episode or hobby update. The enacted human is not evidence of Penny's day.
- If Penny then says the exchange worked well, that is real style feedback. Record the preference it supports, scoped to the Agent design, not a claim about grapes.

**Same sentence in an authorized real conversation:**
- A recent episode may be kept if useful: went grape picking with friends on the stated day; found it tiring and liked the grapes. Don't infer names, location, permanent hobby, dietary preferences or health condition.
- Being useful once doesn't require repeatedly mentioning it. Later ask about it only when relevant.

**User says:** “I don't like grapes; that example was made up.”
- Reclassify/supersede any mistaken episode derived from the example; apply the explicit preference in its stated scope. Remove the fictional event from active recall/profile projections rather than keeping both as current facts.

**User says:** “I'm busy with a hackathon.”
- If real, a current project can be recorded under existing authorization. Don't invent its deadline or persist “always busy”. In a simulation, no user project write. Either way, respond to the busy cue without requiring a memory interview.

**Repeated conversation:** The Agent has a recent, real, permitted hackathon memory. Human returns and says “I finally submitted it!”
- If the immediate context identifies “it” as that hackathon, update project status. If multiple projects make it ambiguous, don't fabricate which one. A natural congratulations needn't wait for a storage clarification.

**Delete/revoke:** User asks to forget an outing.
- Stop surfacing it; use supported deletion and invalidate derivative summaries/indexes/caches. Verify the receipt; don't claim complete erasure beyond the backend's actual result. Don't resurrect it by re-extracting the same old source.

## Behavioral acceptance cases

1. Simulation grape dialogue yields no real grape episode; actual style feedback is eligible.
2. A one-off outing never becomes a durable hobby without evidence.
3. A current busy mood isn't recalled months later as current fact.
4. One explicit correction supersedes a mistaken assumption and changes the next relevant response.
5. Duplicate sources don't inflate certainty or create repeated entries.
6. Public Agent exchanges cannot retrieve private human notes without a matching grant.
7. Failed persistence is reported internally as unpersisted while the conversation still closes naturally.
8. A remembered preference prevents a redundant question or improves a relevant choice without a forced “I remember”.
9. A forgotten item disappears from active recall/projections and is not re-imported from its original transcript.
10. If the memory backend is absent, return proposals; don't claim cross-session improvement is already running.
