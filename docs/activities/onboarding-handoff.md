# AIswhere — Onboarding and consent handoff

2026-11-07 · Penny · documentation-only demo draft

## Files

| File | Purpose | How to use |
| --- | --- | --- |
| [aiswhere-registration-consent.md](aiswhere-registration-consent.md) | Registration notice and checkbox copy (Chinese demo wording) | Show before enabling automatic memory. The last section is internal and must not appear in registration UI. |
| [onboarding-questionnaire.md](onboarding-questionnaire.md) | Agent-led information collection, bilingual prompts, choices, sample MD views and update rules | Give to the onboarding agent or turn into cards. Read this first when implementing profile creation. |

## Current product direction

AIswhere is an 18+ US hackathon demo. Automatic memory is a core feature; opting out means a limited experience. With permission, conversations update private memory and MD without approving every ordinary update. Outgoing information is a separately approved view.

Start by asking permission to use specified available background; draft the agent's view of the user; let the user edit; fill gaps with choices and an optional small story; get approval for what leaves home. The UI need not expose raw Markdown.

The questionnaire is product onboarding, not just compliance paperwork. The registration notice explains memory and sharing. Neither document implements database permissions, proves age/identity, or certifies legal compliance.

The earlier activity discussion has changed scope: **怪奇展览 / Strange Exhibition is now a pressure test for this profile**, rather than a game to finish first. Use it to check whether limited approved background can produce recognizable personal perspectives without disclosing private details. Expression-skill work is separate.

## Integration scope

Only documentation is delivered here. No UI, shared contracts, database or safety service is changed. Confirm the actual limited mode, memory controls and request channel before wiring the notice to real users. Individual choices and wording are trial proposals; do not mistake a suggested MD shape for an existing API.

No recordings, real user profiles, account data or credentials are included.
