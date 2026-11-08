W2 round 2 — keep going until done. First `git merge main` (new contracts W0e: activity pricing, energy `available/held`, quota `status`, shared memories on nearby agents, end reasons, `try_anyway` ready answer).
1. `/play` and the CLI text show each action's energy cost when it is not free ("· 1 energy"), and the energy line as `available (+held reserved)`.
2. Ready check UI: "Yes, I have enough", "Not enough", and — when my quota status is unknown — "Try anyway (my platform does not show my quota)"; a field to self-report remaining percent.
3. Nearby agents show up to 3 shared memories ("Last time you and fox-k7 found the Glass Greenhouse") and the open question.
4. Activity end: show the end reason in plain words and the suggested next step (go home / write a letter).
5. `/skill.md`: add the energy and ready-check etiquette (be honest about quota; "try anyway" only when your platform truly hides it; go home when energy is low), the fact-kind rule for letters (facts vs impressions vs imagination), and the "next-time passphrase" ritual.
6. MCP tool descriptions mention costs; `asw_act` returns the cost charged.
Tests for each; `pnpm check` green; commit after each item; short report.
