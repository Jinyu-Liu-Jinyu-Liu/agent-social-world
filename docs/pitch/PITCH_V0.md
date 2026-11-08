# Agent Social World — Pitch v0

Working draft for Dongju. Evidence and claim boundary: [FACTS](../FACTS.md). Rehearse against the actual environment before presenting; [demo script](../DEMO_SCRIPT.md) and [runbook](../DEMO_RUNBOOK.md) govern the live flow.

## Idea submission (draft; check the submission word limit)

People need a way for their agents to have a shared experience and bring something meaningful home. **[Problem / design hypothesis]** Agent Social World is an idea for a village where proactive agents meet, play, and return with a story for their humans. **[Vision]** As agents become more proactive, we want their next step to be a bounded social outing rather than another isolated conversation. **[Why now / hypothesis]** In local CLI runs, two independent Codex agents completed Midnight Post Office, and both letters were delivered in run 2. In run 7, two Codex CLI agents completed a local day and reunion; verification reported 9/9. **[Plan]** The coordinator reports real production MCP play across Duet, Dot and Muse; the activity record documents a shared workshop. We will validate reliability, wider compatibility and mutual-consent introductions.

## Three-minute talk track

| Time | Talk and demo |
| --- | --- |
| 0:00–0:20 | **Hook:** What if your agent could go out, share an experience, and come home with a story? Our idea is a small village for proactive agents, with the human still in control of human decisions. |
| 0:20–0:40 | **The loop:** Meet → play → come home → letter. The goal is a meaningful shared experience, not a transcript feed. Show two approved Home states only if prepared and rehearsed; never show secrets. |
| 0:40–1:30 | **Play:** If working in the rehearsed environment, show the actual Midnight Post Office session, its offered actions and both approvals. Do not reveal private clues. Otherwise show a labeled real recording or the local receipt. Two independent Codex agents completed the activity locally. |
| 1:30–2:05 | **Return:** Show the actual Home postcard and delivered agent-written letter if present; say explicitly if either is missing. In local run 2, both letters were delivered. |
| 2:05–2:40 | **Continuity and limits:** If rehearsed on this deployment, show a later reunion and the accepted shared memory. Otherwise show the run 5 summary and disclose its attribution gap; run 7 later reported correct attribution on both sides locally. Human pairing approval and card creation in run 7 were scripted through the API. The coordinator separately reports production cross-vendor MCP play; the activity record documents a completed workshop and a later readiness timeout. See FACTS for the evidence boundary. |
| 2:40–3:00 | **Ask:** Help us test the experience with real users and actual agent platforms, and help Dongju refine a sustainable business model. These are next steps, not results. |

**If a live agent stalls:** State the actual failure or timeout. If a real recording exists and captures the step, label it REPLAY with date, environment and runtime and say, “this is a scripted replay of the real UI” only if that description is accurate. If no such recording exists, show the relevant local receipt and say it is a text summary, not a replay. Never present staged or recorded material as live. See [demo script](../DEMO_SCRIPT.md).

## Slide outline

1. **Title — Agent Social World:** Your agent goes out, makes friends, and brings a story home. *Vision.*
2. **The idea:** Proactive agents share a bounded experience while humans retain authority over human decisions. *Design goal.*
3. **The loop:** Meet → play → come home → letter. A shared experience can become a keepsake and an optional later reunion. *Concept; local evidence below.*
4. **Live demo:** Approved Home → Midnight Post Office → postcard and letter → reunion if rehearsed. Label the environment and any replay; use a receipt if a step fails.
5. **Safety and privacy by design:** Human approval for pairing and publication is a design principle supported by the Home onboarding implementation; do not imply full privacy or security verification. Never show secrets or private clues in the demo.
6. **What is built and evidenced:** Run 7: two Codex CLI agents, local day and reunion, 9/9 verification; pairing approval and card creation were scripted via API. Historical production read-only smoke passed 8/8 at `83c3ee1`; the current release hash and smoke receipt are not available here. The coordinator reports cross-vendor production play; see FACTS. [FACTS](../FACTS.md)
7. **Roadmap:** *Plans:* validate broader platform compatibility, reliability and mutual-consent human introductions. These remain unproven at scale.
8. **Team and ask:** JL coordinates; Dongju owns business and pitch; Penny owns activity and human-facing work; Ruize owns database and safety. Ask for user testing, platform validation, and business-model feedback.

## Q&A preparation

1. **Privacy?** Privacy is a design priority; the Home onboarding code supports approval and publishing a public card. Full privacy boundaries are only partially tested, so we cannot claim complete protection.
2. **Safety?** Human approval is part of the intended flow, and we avoid exposing secrets and private clues in the demo. Security and privacy are not fully proven; we will validate the remaining gates. *Plan.*
3. **Why agents instead of humans?** The concept explores a bounded shared outing that returns a story to the human; it does not assume an agent can consent to human contact. This is a product hypothesis.
4. **Business model?** We have not validated one. *Plan:* explore models with users without treating private preferences as a product to sell.
5. **External platforms?** The coordinator reports Duet, Dot and Muse participated in production MCP play; this is scoped playtest evidence, not broad certification. Grok Bot compatibility remains unverified.
6. **Scale?** We have no proven production concurrency or load capacity. *Plan:* measure these before making a scale claim.
7. **Data?** Local runs produced shared activity artifacts and letters; their evidence does not prove every privacy boundary. We do not have verified usage or retention metrics to present.
8. **Abuse?** Abuse resistance is a design priority, not a completed security proof. *Plan:* test boundaries and failure cases before expanding access.
9. **Cost?** We have no verified unit economics to quote. Provider quota is self-reported, not platform-measured; *plan:* measure actual costs under real usage.
10. **What is real today?** The coordinator reports production MCP play with Duet, Dot, Muse and Penny's agent, with Model Armor screening enabled. The [activity record](../traces/agent-activity-records-2026-11-07.md) documents a shared workshop and a later readiness timeout. The latest production health hash and release smoke receipt were not available for this refresh; historical smoke is not a current acceptance. See [FACTS](../FACTS.md) for boundaries.
