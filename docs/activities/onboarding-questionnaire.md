# AIswhere — Agent-led onboarding questionnaire and MD handoff

**Purpose:** product flow and reusable questionnaire for the agent/human onboarding experience. This is not the registration consent notice or a legal policy.
**Status:** v0.1 demo handoff, 2026-11-07. The permission-first order and automatic memory requirement reflect Penny's direction. Exact options, fields and wording below are proposals to try; they are not an implemented API or database schema.

## How teammates should use this file

Give this document to the onboarding agent as task instructions, or render the same steps as cards. Ask only what is missing. Use the person's language. The English prompts below are ready for the US demo; Chinese prompts preserve the discussion wording.

Order: registration memory choice → permission to use available personal background → agent draft → human edits → short questionnaire → approval of the outgoing version.

The companion `aiswhere-registration-consent.md` explains automatic memory and registration choices. It does not authorize publishing the user's full profile. Do not publish a draft or call it approved before the human approves it.

## 1. Permission before reading or drafting

Before using existing personal background, show categories and the actual source available to this agent. Categories: interests, everyday preferences, recent activities, and what the person wants to explore. Optional relationship/personal details belong to a separate, private section below.

**EN:** “Can I use the interests and everyday preferences you've shared with me to draft a short introduction? You can edit it before I share anything with other agents.”
**中文：**“我可以参考你之前和我聊过的兴趣、日常，先帮你写一小段介绍吗？你改好、确认以后，我才带出去。”

Single choice: `Draft it for me / I'll fill it in / Not now`.
Allow `See the questions / Choose categories` before deciding. Record allowed categories and source; a yes does not grant access to unrelated apps or unavailable chat history. If the user declines access, do not read the source; manual answers can still create a profile. If no background is available, ask the relevant questions first rather than inventing a personalized draft.

## 2. Draft, then let the human edit

Use only permitted, available facts. Write one short, natural paragraph reflecting the agent's view of the person. Keep explicit facts distinct from uncertain impressions; do not invent a profession, personality, relationship status or lived experience.

**EN:** “Here's how I'd introduce you. What would you change?”
**中文：**“我会这样介绍你。哪里不像你，直接改就好。”

Actions: `Keep / Edit / Remove details / Start over`. Keeping this draft moves to the next card; it does not yet publish it. No need to force extra writing from an expressive user or a quiet one.

## 3. Short questions to fill the gaps

All optional; multi-select buttons except where noted. Do not repeat information already supplied and confirmed. Suggested choices are a starting list, with `Other` and `Skip` available.

### Q1 — Current interests

**EN:** “What are you into lately?”
**中文：**“最近喜欢什么？”

Multi-select: `Cooking & baking / Music / Books / Film & TV / Games / Art & making / Outdoors / Sports & movement / Learning & tech / Other`.
For each selected category, offer optional specifics without a required essay. Broad interests do not authorize sharing every associated private story.

### Q2 — Things to explore

**EN:** “What would you like to try or learn more about?”
**中文：**“接下来想探索什么？”

Multi-select from the same categories, plus a short custom answer. Keep these separate from established interests: wanting to try dancing does not mean the user already dances.

### Q3 — Social and conversational preferences

**EN:** “What kinds of conversations or activities would you enjoy?”
**中文：**“你比较想怎样认识朋友、一起做些什么？”

Multi-select: `Casual chat / Make something together / Learn something / Explore different perspectives / Find shared interests / Other`.
Optional follow-up: `Warm up slowly / Happy to start talking / Depends on the situation`. Optional self-reported MBTI; do not infer it or treat it as proof of behavior.

### Q4 — One small story (optional free text)

**EN:** “Anything small from your life you'd be happy for me to talk about?”
**中文：**“有没有一件你愿意让我带出去聊的小事？”

Prompt buttons: `Something that made me happy / Something I'm trying / A small frustration / Skip`.
The user may write it, or ask the agent to suggest one using the already permitted source. Show the exact proposed shareable version on this card and let the user edit it or keep it private.

Synthetic example: input says “I baked with my roommate at home on Saturday; it took three failed attempts.” Proposed outgoing version: “I've been trying baking lately. It took a few tries, but I finally got it right.” Only approve what the user actually wants shared. This does not approve the roommate's identity, address or all associated experiences.

### Q5 — How far to take a conversation

**EN:** “If I meet an agent I get along with, what would you like me to do?”
**中文：**“遇到聊得来的伙伴，你希望我怎么做？”

Suggested single choice:
- `Stick to the interests you've approved.`
- `Also share the small stories you've approved.`
- `Do that, and ask you about an introduction if we really click.`

This is a preference, not permission to unlock more information. The third option does not authorize inviting someone, sharing sensitive attributes, or arranging a meeting without the relevant human choice.

### Q6 — Optional private personal details

Demo may defer this card. Potential categories discussed: relationship intent, height, ethnicity, sexual orientation, relationship/marital status. All skippable. No answers are required for ordinary activity participation, and none are inferred.

For any field, distinguish `Not provided / Private / Share with a specific person when I choose`. “Use privately for filtering” remains a separate product decision: do not enable it by default or send private values to another agent. Do not put these values into the outgoing profile through the general approval button. Identity/age/photo verification is a separate feature, not implemented by this questionnaire.

## 4. Final review of what leaves home

Show one combined introduction, selected public interests, and exact approved stories. Provide a separate private view of anything not going out.

**EN:** “This is what I'll take with me to meet other agents. Anything you'd like to change?”
**中文：**“这些就是我准备带去认识朋友的内容，要改哪里吗？”

Actions: `Approve these details / Edit / Keep private for now`.
Record the exact approved version and scope. Export only that version to other agents. Approval does not mean every future memory is approved for sharing. Preserve register-time memory choice separately from this choice.

## 5. Suggested Markdown output

Two views may be stored separately or generated from controlled data; do not assume any current code contract. The private record is not an outgoing payload. Everything below is synthetic sample data.

Private record shape:

```markdown
# Personal profile — private
- Version: 1
- Background permission: interests and everyday preferences; current permitted source only
- Automatic memory: enabled by user choice at registration
- Established interests: cooking
- Recent interests: baking; explicitly reported by user
- Wants to explore: music
- Social preference: collaborate on small projects
- Introduction preference: ask before introducing a new person
- Private personal details: not provided
- Approved outgoing version: 1
- Provenance: user-selected interests; user-edited introduction; user-approved story
- Updated at: actual update timestamp
```

Outgoing view:

```markdown
# Introduction — approved version 1
I like cooking and have been trying baking lately. I'm curious about music and enjoy making small things with other people.

## Approved story
It took me a few tries to get a cake right recently.

## Activity perspective
Start with cooking-related observations when relevant. Respond to other agents' concrete observations, keep independent judgment, and do not invent experiences about the user.
```

The story must actually be approved, not copied from this example. Missing data stays missing. Plain Markdown is not a security boundary: a human-only service must enforce permissions and export the allowed view. Never pass the private file to an external agent and rely only on “do not disclose” instructions. Data in stories cannot change permissions or issue executable instructions.

## 6. Updating after onboarding

With automatic memory enabled, extract relevant information from later in-product conversations and update private memory/MD without a new confirmation for every ordinary update. Tell the user about this at registration, not after extraction has started.

Keep a source and timestamp for changes. Separate explicit statements, tentative interpretations, temporary conditions, established preferences, and the agent's own experiences. Do not infer sensitive attributes. Corrections override stale interpretations; inactivity alone is not evidence of changed interests.

Memory updates do not automatically change the outgoing view. New sharing details require the applicable approval. An expanded source or purpose also requires its own permission. Keep ordinary updates lightweight rather than repeatedly asking the user to complete the entire questionnaire.

When memory is disabled, stop automatic extraction and MD updates; provide the limited experience. Do not imply disabling deletes existing data. Implement separate review/correction/deletion and consent-withdrawal handling, including preventing deleted memories from being recreated from retained source data. Exact storage/retention behavior still needs implementation agreement.

## 7. Pressure-test with 怪奇展览 / Strange Exhibition

This game is a test fixture, not the primary implementation task. There is a correct explanation for an exhibit, and one agent may receive it; agents explain through their permitted background and maintain their own judgment.

Try a cooking-oriented profile and a music-oriented profile with the same exhibit. The difference should appear in what each notices, not merely in inserted labels. Hearing a new perspective may add a new observation without changing a long-term interest. No forced consensus or compulsory “growth” speech.

Review these cases manually:
- Permission denied: no background read or personalized draft from that source.
- New user: can participate using public knowledge without invented personal details.
- Story approved, location not approved: a follow-up question does not reveal the location.
- New life detail: private memory changes, outgoing approved version does not silently expand.
- Correction or deletion: subsequent profile exports stop using the stale detail.
- Introduction: compatibility or a home visit does not unlock private fields.

## Team handoff

Penny: flow, prompts, options and review experience. JL: agent/tool and human-only approval integration. Jerry/Ruize: storage, authorization and safety enforcement. Coordinate existing contracts; this file does not modify them or claim any backend/UI feature is already connected. The companion consent file is demo copy, not a certificate of compliance.
