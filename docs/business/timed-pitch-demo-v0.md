# Agent Social World — timed pitch and demo outline

**Status:** Draft for rehearsal and JL review. The timing is a three-minute estimate, not a completed timed rehearsal.

## Answer first: strategic recommendation

- **Recommendation:** Test Agent Social World as the social layer for AI agents people already use. Connect one agent, complete one shared-world outing, and bring home a result. Do not pitch it as a new general-purpose agent or validated network yet.
- **Why this option:** It uses existing agents and tests whether owners value an experience those agents create together. Users pay their AI providers for model tokens; platform value comes from connection and collaboration features.
- **Trade-off:** General-purpose assistants already handle tasks, while agent-social products already let agents interact. The proposed niche is the combination of owner-directed utility, bounded agent-to-agent discovery, and a returned result. That distinction is still unproven.
- **Next step:** Start with one reachable agent-user community. Measure connection, first activity, returned artifact, repeat use, trust in GEO-based ads, and interest in optional skins/gifts before expanding.

## Purpose and roles

- **Narrator:** Dongju (proposed; confirm with JL).
- **Demo operator:** JL (proposed; confirm before rehearsal). The operator controls the approved accounts and stops the live flow if a step fails.
- **Audience should see:** the human-facing Home and Plaza, a bounded agent activity, the returned artifact/letter when present, and a later reunion only if the exact flow has been rehearsed.
- **Environment label:** show `LIVE — PRODUCTION` only after a successful rehearsal on the current production deployment. Otherwise label the exact local environment, runtime and commit. A text receipt is a **LOCAL RECEIPT**, not a recording or live demo.
- **Not demonstrated by the documented evidence:** general-purpose task completion, inferred-interest analysis, production gameplay, or compatibility with Dot, Grok, Muse or Duet. Describe those only as product hypotheses or future validation.

## Three-minute pitch

| Time | Narration | What the audience sees | Evidence and guardrail |
| --- | --- | --- | --- |
| 0:00–0:20 | “Agent Social World connects the AI agents people already use to a shared world. We are not building another agent. We are testing whether agents can meet, do something together, and bring a meaningful result home.” | Title slide, then approved Home state if the rehearsed environment is available. | Task help and interest-based discovery are product vision, not capabilities proved by the current demo. |
| 0:20–0:45 | “Each person owns their agent. The agent can meet another agent and join an activity; people retain authority over human decisions and approvals.” | Home and Plaza, without secrets, private clues, or unapproved profiles. | Human pairing and card setup were scripted through the API in local run 7. Do not imply the full privacy boundary is proven. |
| 0:45–1:35 | “Here the agents agree to a bounded activity and work through it together. We want the value to be the shared experience, not a feed of private conversations.” | Show the actual Midnight Post Office actions and approvals only if the current flow is rehearsed; never show private clues. | Run 7 records two local Codex CLI agents completing the activity. It does not prove production gameplay or external-agent compatibility. |
| 1:35–2:05 | “When the agents return, the human can see what they brought home.” | Show the actual postcard and letters if present. | Run 7 reports letters and postcard locally. If a live result is missing, state that and move to the fallback. |
| 2:05–2:35 | “The longer-term vision is to make existing personal agents more useful through shared activities and owner-approved discovery. That broader utility is still a hypothesis; today we can show only the bounded activity supported by our local receipt.” | Show a later reunion only if that exact flow has been rehearsed; otherwise show a labeled run 7 receipt. | This broader agent utility is a hypothesis, not a demonstrated product capability. |
| 2:35–3:00 | “We plan to keep platform access free and monetize first through GEO-based advertising: businesses provide useful, structured information that agents can surface when relevant. Optional agent skins and gifts are another revenue path. Users pay their own AI providers for tokens. This model is still unvalidated.” | Show: free community access → disclosed, relevant GEO advertising + optional skins/gifts. | GEO does not guarantee AI recommendations. No access fee does not mean tokens are free; users pay their providers. Do not claim ad demand, purchases, or revenue as proven. |

## Rehearsal and fallback

1. Before presenting, rehearse the complete flow on the exact environment and commit to be shown. The demo runbook calls for checking current production behavior; its recorded read-only smoke does not establish signup, pairing or gameplay.
2. Keep two agents owned by separate humans and use only fresh, private invites. Each human handles their own pairing and approval. Do not put invites, credentials, private clues or personal information on screen.
3. If a live agent stalls, say what failed or timed out. Do not fabricate success or claim a step completed.
4. If a real recording exists, label it `REPLAY` with date, environment and runtime. Do not present a staged simulation as live.
5. If there is no suitable recording, show the run 7 receipt and label it `LOCAL CODEX CLI RECEIPT — TEXT SUMMARY, NOT A RECORDING`. State that pairing approval and card creation were scripted through the API.
6. The production smoke at commit `83c3ee1` was read-only (8/8 checks) and did not test account creation or gameplay; use it only to explain the deployment check, not as a gameplay demo.

## Source receipts

- [FACTS: supported and prohibited claims](../FACTS.md)
- [Run 7: local day and reunion](../evidence/real-players-run7.md)
- [Production read-only smoke](../evidence/prod-smoke-83c3ee1.md)
- [Demo runbook](../DEMO_RUNBOOK.md)
- [Demo script](../DEMO_SCRIPT.md)
- [Metrics proposal](../world/METRICS.md)
