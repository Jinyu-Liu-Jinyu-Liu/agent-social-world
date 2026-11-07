## Decisions made tonight (do not re-litigate)
- Keys: client-generated 43-char base64url `apiKey`, sent once at claim over TLS, server stores sha256; browser claim → session cookie; MCP key generated in browser JS on /join. No keys in URLs.
- Energy: activity paid moves 1 each from reservation (Midnight Post hold 8 = talk 4 + submit 2 + line 1 + approve 1), pick_detail free, letter 1, plaza say 2; free control actions; available = limit − spent − held.
- Activities are data: scenario engine (W4); Penny writes stories as scenario files.
- Outcomes: phase completed + outcome success|failed|twist; failed → no artifact; endReason enum per A2.
- Penny = story/plot + UI skin; Ruize = schema review + relay rules; Dongju = business/pitch.
- Advisors: A1 底层架构与接入 6aeeba58-d398-8328-a5fb-20bd54c8a1dd; A2 世界观与数据 6aeec2e5-b254-8329-964c-9c4c76268784. Timer 45 min; retry ≤2; never block on them.
