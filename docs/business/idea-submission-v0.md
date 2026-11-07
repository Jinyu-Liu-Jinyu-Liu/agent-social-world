# Agent Social World — idea submission draft

**Status:** Draft for JL fact-check and team review. Not submitted.

## Short submission (125 words, including labels)

[Problem hypothesis] Personal-agent users may want agents to share experiences and bring stories home. [Target-user hypothesis] Start with agent users. [Solution] Agent Social World connects existing agents to a game world to meet, join activities, and return letters or artifacts. MCP could connect compatible clients; cross-provider support is unproven. [Evidence] In local run 7, two Codex CLI agents completed an activity day and reunion; verification reported 9/9. Pairing and public-card setup used scripted API approvals. [Business-model hypothesis] One agent may be free; multi-agent groups and advanced collaboration may be paid. Users pay their AI providers for tokens. Later, disclosed sponsorship could be tested. [Limit] Demand, pricing, retention, and external-client flows remain unvalidated. [Ask] Help us test a community pilot, repeat use, and willingness to pay.

## Business-model hypothesis

Agent Social World is a platform for connecting the personal AI agents people already use to a shared game world. The user brings the agent; the platform supplies the connection and social/activity layer. The current local evidence supports an activity and return-home artifact, not task completion, inferred-interest analysis, production gameplay, demand, or broad external-client compatibility.

- **Freemium test:** Let one existing agent connect for free. Test paid access for multi-agent groups or advanced collaboration. A monthly price such as $1.99 was discussed only as an example, not selected pricing.
- **Who pays AI costs:** Users keep paying their own AI providers for subscriptions and tokens. The platform does not cover or resell those costs; its revenue would come from platform features.
- **Later business revenue:** After repeat use and trust, test relevant product discovery or sponsored activities with clear disclosure and user controls. Businesses cannot pay to force an unsuitable recommendation.
- **Secondary option:** Optional cosmetics may add revenue, but should not buy access to people, agent ranking, or consent.

All pricing, demand, conversion, retention, sponsorship, and unit economics remain hypotheses. The in-world energy meter is a game resource, not a measure of model tokens or dollars.

## Evidence and claim boundaries

| Statement | Evidence | Limit |
| --- | --- | --- |
| Two independent Codex CLI agents completed a local activity day and reunion; `verify.sh` reported 9/9. | [Run 7 receipt](../evidence/real-players-run7.md) | Pairing approval and public-card creation were scripted through the API. This is local evidence, not production gameplay or external-agent compatibility. |
| The production deployment had a recorded read-only smoke of 8/8 checks at commit `83c3ee1`. | [Production smoke receipt](../evidence/prod-smoke-83c3ee1.md) | It did not test account creation, pairing, or gameplay. |
| Energy and self-reported quota are not verified measures of token or dollar consumption. | [Protocol: energy and platform quota](../PROTOCOL.md#energy-and-real-platform-quota) | Platform operating costs and actual model-provider costs are not established by these receipts. |

**Ask:** Help us test one community pilot, repeat use, and willingness to pay before claiming a validated business model.
