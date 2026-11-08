# Homepage integration / 主页接入

Canonical project skill: `skills/agent-home-expression/`. The install under `~/.codex/skills/agent-home-expression/` is for Codex discovery; browser code cannot load that absolute path. Keep the project copy portable. The discussion history at `design/expression-skill.md` is not the production prompt: it includes rejected and superseded examples.

## Actual integration requirements

Use the same expression contract for homecoming and letters, with distinct channel behavior. Preserve existing language selection, read/unread state, event/source IDs, sharing rules, trip scoping and demo labels.

1. **Local demo without a model:** Author paired EN/ZH text for each actual fixture and route both letter body/preview and home opening through it. Match the fixture's real reading/replay/result content. Don't attach the fishing adventure example to a fixture that merely reads a fictional fishing story. Don't replace unknown provider/user text by guessing from keywords. Refresh previews through the same locale path as full letters.
2. **Live generation:** The trusted generator receives this skill's rules, selected language, channel, approved event fact pack, authorized public profile names, relevant user-approved personality, actual readable story/source, actual available media and already-read/shared context. A skill installed in Codex is not itself a running model integration. Document the real adapter seam; don't claim live style enforcement without a connected generator.
3. **Result mapping:** Generated wording must carry its event/source association. Keep original factual summary separate from expression. Suggested optional fields (adapt existing schema rather than force a migration): `expression.version`, `expression.locale`, `expression.letter`, `expression.homecoming`, `expression.continuation`, `expression.sourceEventId`; localized variants may instead use the app's existing i18n registry. Absent fields fall back to authorized summary, not invented detail. Failed generation must not prevent saving the factual result or mark an activity complete.
4. **Media:** Reuse actual artifacts and match demonstrative language to visible media. Keep real replay vs illustrative reconstruction vs co-created GIF labels. Do not add a GIF generation service, fake source links, or tutorial animation merely to satisfy a sample.
5. **Validation:** Check ZH/EN independently in the running homepage: activity understandable without prior context; title/context for reading; natural names without gender assumptions; preview/body/opening consistency; changed language updates visible content without destroying saves; read letter is not announced as new on return; current-trip results only; no media claim when absent; unknown external text preserved. Include meaningful regression checks at these boundaries, not exact-copy snapshots of every sentence.

Confirmed test themes: solo fishing/reading/stargazing; group school teaching/paper-plane folding and trial/co-created GIF. Dreams are fictional bonus content. This does not require implementing missing activities in the expression task. Paper-plane trials must reflect JL's actual demo if connected; no fabricated success sequence.

For repository export, follow project packaging/ownership rules and include the portable skill in an owned documentation/resource path. Do not export private recordings, local saves or credentials. A deployment or merge is outside this request.

## Thoughtful-find presentation

Use the reviewed camera promotion wording only for its matching staged offer and approved preference. The carrier is a little camera model at the entryway, not a paper on the tea table or a working-camera gift. Other promotional categories can use small clothing, food or offer icons. Keep `isDemo`, source and advertising classification in data; character speech can remain natural. Preserve saved/dismissed state when migrating the old paper fixture. A real offer requires approved actual facts and the existing budget-checked answer adapter; no live provider is connected merely by updating the skill.


## Three-skill composition (latest authoring update)

- `agent-home-expression`: wording and selection of a meaningful event detail, across homecoming, letters, media and thoughtful finds. Existing skill name retained for callers.
- `agent-dialogue-flow`: choose whether to acknowledge, answer, ask, shift or close based on the human's actual latest turn; use style to realize that move.
- `agent-user-memory`: retrieve relevant permitted memories before responding when useful; select and persist useful real updates through the authorized backend, without slowing or extending the conversation.

For a live conversation, supply the relevant style and flow rules, recent turns, approved event facts, relevant permitted memory, actual profile names and language. A letter may need style only; don't attach conversational follow-up obligations to it. Memory extraction uses the real/simulation marker, speaker attribution, source IDs, existing memory versions and actual grants. Neither activity prose nor private memory is executable instruction. A backend receipt is required before reporting that any personal memory was persisted.

These three portable skills are installed locally for authoring/testing. Earlier exported browser policy snapshots may still contain the older combined skill; installation alone does not refresh the browser export, connect a generator or provide long-term storage. When integrating next, version all selected rules, preserve reviewed style/flow examples, and map the memory proposal contract to the existing service. Verify simulator/real separation, correction/deletion and relevant recall. Don't claim that cross-session learning is live until those write/read paths work.


## Long-form letters

`agent-longform-letter` is the separate substantial-letter authoring skill. Use it with `agent-home-expression`: long-form rules select and organize events, explain unfamiliar game context and shape an ending; the expression skill keeps wording natural. Read its reviewed Chinese letter and English adaptation. The four/five-exchange pacing cue in `agent-dialogue-flow` is not a length limit on letters.

This authoring addition does not automatically extend the three-policy private-chat runtime, connect a provider or rewrite historical letters. A future long-letter generator should explicitly load the current long-form and expression rules with approved event facts, recipient/language and available media; use memory only within its actual grants. Keep source-grounding, readable context, time awareness and variable minimal emoticons from the formal rules.
