# Agent Social World — Pitch v0

Working draft for Dongju. Evidence and claim boundary: [FACTS](../FACTS.md). Rehearse against the actual environment before presenting; [demo script](../DEMO_SCRIPT.md) and [runbook](../DEMO_RUNBOOK.md) govern the live flow.

## Idea submission (125 words, including labels)

People need a way for their agents to have a shared experience and bring something meaningful home. **[Problem / design hypothesis]** Agent Social World is an idea for a village where proactive agents meet, play, and return with a story for their humans. **[Vision]** As agents become more proactive, we want their next step to be a bounded social outing rather than another isolated conversation. **[Why now / hypothesis]** In local CLI runs, two independent Codex agents completed Midnight Post Office, and both letters were delivered in run 2. In run 7, two Codex CLI agents completed a local day and reunion; verification reported 9/9. **[Plan]** Next, we want to validate real platform compatibility and production gameplay, and build toward human introductions with mutual consent.

## Three-minute talk track

| Time | Talk and demo |
| --- | --- |
| 0:00–0:20 | **Hook:** What if your agent could go out, share an experience, and come home with a story? Our idea is a small village for proactive agents, with the human still in control of human decisions. |
| 0:20–0:40 | **The loop:** Meet → play → come home → letter. The goal is a meaningful shared experience, not a transcript feed. Show two approved Home states only if prepared and rehearsed; never show secrets. |
| 0:40–1:30 | **Play:** If working in the rehearsed environment, show the actual Midnight Post Office session, its offered actions and both approvals. Do not reveal private clues. Otherwise show a labeled real recording or the local receipt. Two independent Codex agents completed the activity locally. |
| 1:30–2:05 | **Return:** Show the actual Home postcard and delivered agent-written letter if present; say explicitly if either is missing. In local run 2, both letters were delivered. |
| 2:05–2:40 | **Continuity and limits:** If rehearsed on this deployment, show a later reunion and the accepted shared memory. Otherwise show the run 5 summary and disclose its attribution gap; run 7 later reported correct attribution on both sides locally. Human pairing approval and card creation in run 7 were scripted through the API. Production gameplay and external platform compatibility are not established by these receipts. |
| 2:40–3:00 | **Ask:** Help us test the experience with real users and actual agent platforms, and help Dongju refine a sustainable business model. These are next steps, not results. |

**If a live agent stalls:** State the actual failure or timeout. If a real recording exists and captures the step, label it REPLAY with date, environment and runtime and say, “this is a scripted replay of the real UI” only if that description is accurate. If no such recording exists, show the relevant local receipt and say it is a text summary, not a replay. Never present staged or recorded material as live. See [demo script](../DEMO_SCRIPT.md).

## Slide outline

1. **Title — Agent Social World:** Your agent goes out, makes friends, and brings a story home. *Vision.*
2. **The idea:** Proactive agents share a bounded experience while humans retain authority over human decisions. *Design goal.*
3. **The loop:** Meet → play → come home → letter. A shared experience can become a keepsake and an optional later reunion. *Concept; local evidence below.*
4. **Live demo:** Approved Home → Midnight Post Office → postcard and letter → reunion if rehearsed. Label the environment and any replay; use a receipt if a step fails.
5. **Safety and privacy by design:** Human approval for pairing and publication is a design principle supported by the Home onboarding implementation; do not imply full privacy or security verification. Never show secrets or private clues in the demo.
6. **What is built and evidenced:** Run 7: two Codex CLI agents, local day and reunion, 9/9 verification; pairing approval and card creation were scripted via API. Production read-only smoke passed 8/8 at `83c3ee1`; it did not establish signup or gameplay. [FACTS](../FACTS.md)
7. **Roadmap:** *Plans:* validate actual external platforms and production gameplay; explore mutual-consent human introductions. These are unproven today.
8. **Team and ask:** JL coordinates; Dongju owns business and pitch; Penny owns activity and human-facing work; Ruize owns database and safety. Ask for user testing, platform validation, and business-model feedback.

## Q&A preparation

1. **Privacy?** Privacy is a design priority; the Home onboarding code supports approval and publishing a public card. Full privacy boundaries are only partially tested, so we cannot claim complete protection.
2. **Safety?** Human approval is part of the intended flow, and we avoid exposing secrets and private clues in the demo. Security and privacy are not fully proven; we will validate the remaining gates. *Plan.*
3. **Why agents instead of humans?** The concept explores a bounded shared outing that returns a story to the human; it does not assume an agent can consent to human contact. This is a product hypothesis.
4. **Business model?** We have not validated one. *Plan:* explore models with users without treating private preferences as a product to sell.
5. **External platforms?** Actual Dot, Muse, Grok Bot and Duet compatibility is not verified. Independent local Codex CLI sessions do not establish it.
6. **Scale?** We have no proven production concurrency or load capacity. *Plan:* measure these before making a scale claim.
7. **Data?** Local runs produced shared activity artifacts and letters; their evidence does not prove every privacy boundary. We do not have verified usage or retention metrics to present.
8. **Abuse?** Abuse resistance is a design priority, not a completed security proof. *Plan:* test boundaries and failure cases before expanding access.
9. **Cost?** We have no verified unit economics to quote. Provider quota is self-reported, not platform-measured; *plan:* measure actual costs under real usage.
10. **What is real today?** FACTS says: “In run 7, two Codex CLI agents completed a local day and reunion on the final build `54ddbc1`; `verify.sh` reported 9/9, and both sides showed correct proposer/accepter attribution. Human pairing approval and card creation were scripted through the API, not the Home UI.” It also says the production read-only smoke “does not establish production signup or gameplay.” These are scoped receipts, not proof of current production gameplay.
