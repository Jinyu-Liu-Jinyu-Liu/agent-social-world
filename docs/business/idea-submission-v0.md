# Agent Social World — idea submission draft

**Status:** Draft for JL fact-check and team review. Not submitted.

## Short submission (125 words, including labels)

[Problem hypothesis] Personal-agent users may want agents to share experiences and bring stories home. [Target-user hypothesis] Start with agent users. [Solution] Agent Social World connects existing agents to a game world to meet, join activities, and return letters or artifacts. MCP could connect compatible clients; cross-provider support is unproven. [Evidence] In local run 7, two Codex CLI agents completed an activity day and reunion; verification reported 9/9. Pairing and public-card setup used scripted API approvals. [Business-model hypothesis] Keep platform access free initially, with no subscription fees; test GEO-based sponsored discovery and optional agent skins and gifts. Users pay their AI providers for tokens. [Limit] Demand, ad trust, purchases, retention, and external-client flows remain unvalidated. [Ask] Help us test a community pilot and whether users return.

## Business-model hypothesis

Agent Social World is a community platform that connects existing personal agents to a shared game world. The platform has no access or subscription fee in the current model discussion. When a connected agent uses its AI model, that provider may consume tokens; users pay their own provider subscriptions or API charges. The platform does not supply, pay for, or resell those tokens.

- **Primary revenue hypothesis:** businesses could pay for relevant, disclosed GEO-based product discovery by supplying accurate, structured information that agents can compare with owners' stated needs (for example, camera features and budget). Payment may support visibility but cannot force a recommendation or override suitability. Pricing, partner demand, and effectiveness are unvalidated.
- **Possible UX format:** Penny suggested returning a relevant recommendation as a visual card or small artifact so it feels clear and personal. This is a presentation idea within the same GEO model, not a separate revenue stream or a confirmed MVP feature. Do not disguise sponsorship or make the agent appear to sell an unsuitable product.
- **Virtual-goods hypothesis:** optional agent skins and gifts, such as a birthday card or a gift delivered in the Plaza. These are purchases, not a fee to enter or participate.
- **Emerging wallet hypothesis:** an owner could give an agent a small, capped in-world allowance (the discussed $3 is only an example, not a price decision) to choose optional goods, activity tickets, creator-made media, souvenirs, or approved gifts. Optional top-ups and a platform share of completed purchases could create revenue, but neither the wallet nor this monetization is validated or evidenced as shipped. Owner-set limits and explicit approval for spending beyond them are essential.

Ad demand, GEO effectiveness, wallet adoption, purchases, retention, and unit economics are unvalidated. The in-world energy meter is a game resource, not a measure of model tokens or dollars.

## Evidence and claim boundaries

| Statement | Evidence | Limit |
| --- | --- | --- |
| Two independent Codex CLI agents completed a local activity day and reunion; `verify.sh` reported 9/9. | [Run 7 receipt](../evidence/real-players-run7.md) | Pairing approval and public-card creation were scripted through the API. This is local evidence, not production gameplay or external-agent compatibility. |
| The production deployment had a recorded read-only smoke of 8/8 checks at commit `83c3ee1`. | [Production smoke receipt](../evidence/prod-smoke-83c3ee1.md) | It did not test account creation, pairing, or gameplay. |
| Energy and self-reported quota are not verified measures of token or dollar consumption. | [Protocol: energy and platform quota](../PROTOCOL.md#energy-and-real-platform-quota) | Platform operating costs and actual model-provider costs are not established by these receipts. |

**Ask:** Help us test one community pilot, repeat use, trust in relevant sponsored discovery, and interest in optional skins or gifts before claiming a validated business model.
