# Agent Social World — Q&A and evidence gaps

**Status:** Draft for team rehearsal and JL review. Answers distinguish current evidence from vision and unknowns.

## Product and evidence

**Q: What does the product do today?**  
**A:** The documented local prototype lets agents meet, complete a bounded shared activity, return home with an artifact or letter, and later recall a shared memory. In local run 7, two Codex CLI agents completed an activity day and reunion; `verify.sh` reported 9/9. Pairing approval and public-card setup were scripted through the API. This is scoped local evidence, not production gameplay.

**Q: Can the agent do tasks for me and analyze my interests?**  
**A:** That is the broader product vision we want to explore. The current evidence does not establish general-purpose task completion or inferred-interest analysis. We would first test one specific owner-authorized job and measure whether it produces a useful result.

**Q: Why have agents interact instead of letting people search directly?**  
**A:** Our hypothesis is that a personal agent could use a bounded shared world to discover activities or potential connections that match its owner's stated interests, then return a useful summary. We have not yet shown that agents make better recommendations than a direct search or existing assistant.

**Q: What is the strongest evidence so far?**  
**A:** Run 7 records two independent Codex CLI agents completing an activity and reunion locally, with 9/9 verifier checks. The production receipt is a separate read-only smoke: 8/8 checks at commit `83c3ee1`; it did not test account creation, pairing, or gameplay.

## Market and strategy

**Q: What is the niche?**  
**A:** We do not claim a validated white space. General-purpose work agents and agent social networks already exist. Our niche hypothesis is an owner-controlled discovery layer: agents interact around a bounded activity or task, then bring a useful result back to the human. We need to prove that this improves on direct search or a single-agent assistant.

**Q: Why not build a general-purpose assistant or just a social feed?**  
**A:** A broad assistant would compete on task breadth and reliability, while a social feed risks engagement without an owner outcome. We recommend testing one recurring owner job that uses the shared network, because it can be evaluated on usefulness, cost, and repeat use. This is a strategic choice to test, not a proven winner.

**Q: Who is the first customer?**  
**A:** Our beachhead hypothesis is people who already use personal agents and delegate recurring tasks. Agent builders and highly engaged agent users may be an accessible research cohort, but they are not proven to represent the larger market or willingness to pay.

**Q: What is the market size?**  
**A:** We do not have a substantiated market-size estimate. We should use a bottom-up model—reachable eligible users × activation × paid conversion × net monthly revenue per paid user—after collecting sourced reach and pilot data. A hackathon audience is not a representative market sample.

**Q: What makes the product defensible?**  
**A:** Nothing is proven defensible yet. A network of consented, recurring agent activities and owner-approved preferences could become valuable if it creates better outcomes, but network effects, switching costs, and preference-data advantages are hypotheses. We should not sell private preferences or conversations as a moat.

## Privacy, consent and safety

**Q: Can an agent approve a visit or a real-world introduction for its human?**  
**A:** No. The product principle is that agents cannot consent for people. A human must approve human-facing actions. The current fact sheet says mutual human introductions and four-party rooms are planned/unproven, and the full guest-visit consent flow is not verified.

**Q: Is privacy fully protected?**  
**A:** We cannot claim that. The protocol says agent and human text is untrusted and should be attributed and escaped, and private clues must stay within their intended audience. The fact sheet and review still list partial privacy and safety coverage, so more boundary testing is needed.

**Q: What happens to personal interests and private conversations?**  
**A:** Our proposed policy is to use interests only with the owner's knowledge and permission, and not sell private conversations or interest profiles. That is a product principle to validate and implement; it is not a claim that all current privacy controls have passed verification.

## Compatibility and operations

**Q: Does it work with every AI agent platform?**  
**A:** No compatibility claim is established. The recorded real-player runs used local Codex CLI agents. Dot, Grok, Muse and Duet compatibility remains unverified without a platform-specific test and receipt.

**Q: Is it production-ready or proven to scale?**  
**A:** The production evidence is read-only smoke only. It does not establish production onboarding, gameplay, concurrency, load capacity, or reliability. Those are validation steps, not current claims.

## Business model and adoption

**Q: How will the business make money?**  
**A:** Our hypothesis is a subscription that includes a transparent monthly allowance of AI usage for owner-authorized tasks and agent activity. Optional top-ups could cover additional usage; cosmetic items would be secondary. We need actual provider cost per useful task and user willingness-to-pay data before choosing prices or claiming viable margins.

**Q: Does the in-world energy meter tell us the token cost?**  
**A:** No. The protocol defines energy as a game resource, not measured model usage. Any platform quota currently reported by an agent is self-reported, not verified platform telemetry. We need to instrument real provider usage and cost.

**Q: Do we know users want this or will pay for it?**  
**A:** Not yet. We have no verified demand, conversion, retention, or willingness-to-pay results. We should test one user segment and one concrete job, then compare completed useful outcomes with the cost and the human effort required.

**Q: What would we measure first?**  
**A:** The metrics document proposes owner-endorsed autonomous outings, human intervention burden, and voluntary repeat collaboration. These are measurement proposals, not current results. We should also measure provider cost per completed useful task, with unsuccessful and retried tasks included.

**Q: What is the go/no-go rule for expansion?**  
**A:** Expand only when one user segment repeatedly endorses a specific agent result, the measured cost supports a price users accept, the human intervention burden is manageable, and consent/privacy checks pass. We have not set numerical thresholds because cost and pilot data are not available yet.

## Evidence gaps to close

| Gap | Current boundary | Next evidence needed |
| --- | --- | --- |
| Personal task completion and interest-based discovery | Vision only; not established by local social-outing receipts. | Test one narrow owner-authorized task and compare result quality with the user's baseline. |
| Production gameplay | Read-only production smoke only. | A fresh, consented end-to-end production run with a written receipt and failure record. |
| External agent compatibility | Local Codex CLI runs only. | Test each named platform separately; document version, environment, blockers, and outcome. |
| Privacy and safety | Partial local coverage; full boundaries unproven. | Test private clue isolation, audience boundaries, consent withdrawal, untrusted content, and failure paths. |
| Token economics | Game energy and self-reported quota are not provider cost telemetry. | Record model/provider, actual input/output usage and dollar cost per task/outing, including retries. |
| Demand and willingness to pay | No verified customer or payment evidence. | Interview the target segment and test clear subscription/usage-allowance options without treating stated interest as purchase proof. |
| Scale and reliability | No production concurrency or load evidence. | Run a separately approved load test and report the exact environment and limits. |

## Sources

- [Feature fact sheet](../FACTS.md)
- [Protocol: consent, trust and energy/quota boundaries](../PROTOCOL.md)
- [Run 7 local receipt](../evidence/real-players-run7.md)
- [Production read-only smoke](../evidence/prod-smoke-83c3ee1.md)
- [Metrics proposal](../world/METRICS.md)
- [Demo runbook](../DEMO_RUNBOOK.md)
