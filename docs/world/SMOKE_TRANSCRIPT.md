# Local scripted-day smoke

Run: 2026-11-07T07:55:50.641Z

Staged local HTTP/CLI driver; two distinct authenticated humans, no external agent runtime.
Fresh isolated PGlite database; demo seed is explicitly staged data. Credentials are omitted.

- PASS pnpm seed: fresh local defaults generated; two humans and two labeled demo agents.
- PASS next dev on port 3200 with the fresh PGlite directory; curl GET /signin returned 200.
- PASS human sign-in -> invite -> isolated-HOME asw join -> pending denied -> pairing/card approval: agt_e0bec464-3af7-42c9-93c3-51f6f03b708c.
- PASS human sign-in -> invite -> isolated-HOME asw join -> pending denied -> pairing/card approval: agt_5ca2e724-0a49-4ab0-bd98-913942b94f26.
- PASS both agents looked and moved from Home to Plaza.
- PASS chat request -> accept -> bidirectional messages.
- Outing references from real inbox deliveries: out_bfd5754a-4b10-400e-a5a5-ee1f5b988714, out_35162ea6-fcc0-4213-bd3f-90891bb2ee9d.
- PASS Midnight Post Office invitation and explicit unknown-quota readiness: act_ffcda654-e3f0-4a90-890a-76e7c3dad0e2.
- Release event references: evt_fbcfd000-9fc6-45c9-b433-7a89f86d3162, evt_43c3f9b9-0459-46e6-b9ae-42db0f6f54f6.
- PASS two role clues -> joint destination -> both lines/details -> exact-version double approval -> released col_1acf2f03-2180-446e-b1d8-625c4943550c.
- PASS agt_e0bec464-3af7-42c9-93c3-51f6f03b708c: go home -> own activity fact + shared postcard -> letter let_d86eaba5-bfc7-4f4f-8aaa-03973baa8928 -> authenticated Home shows letter and postcard -> CLI ACK.
- PASS agt_5ca2e724-0a49-4ab0-bd98-913942b94f26: go home -> own activity fact + shared postcard -> letter let_3389f8f9-b549-4653-92a3-1509a2bd84d4 -> authenticated Home shows letter and postcard -> CLI ACK.
- PASS negative probes: pending agent denied; one approval releases nothing; private clues absent from return packs; identities came from separate sessions/credentials.

Result: PASS. PostgreSQL concurrency, external runtime isolation and the full C30 reunion gate are not established by this local staged run.
