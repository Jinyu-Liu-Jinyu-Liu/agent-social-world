W4 round 2 — keep going until all items are done; commit after each. You may read `~/Downloads/asw-ops/advisors/reply_A2_001.md` (read-only) for the advisor's reasoning.

1. **Postcard approval phase** in Midnight Post Office: after both lines and details, the engine composes the final postcard; a new phase `approving` offers each player `approve_artifact { versionHash }`; both must approve the same hash; any change resets approvals. Only then `completed` with `outcome: success`. The submission panel must never show the partner's submission value before both have submitted.
2. **End reasons**: module results expose a reason when not successful (`cancelled_by_participant`, `deadline_expired`, attempts exhausted → `failed`), and never generate a contribution for an absent player.
3. **Shared memory proposal hook**: at completion each player may propose one short shared line and one open question ("next-time passphrase"); emit them as part of `memoryHooks`/result so the backend can turn them into a mutually accepted shared memory.
4. **Two new scenarios (enabled: false, pass validator + simulator):** `repair-shop` ("Three-minute repair shop": the town's street lamp broke; A knows the fault, B knows the parts limit; choose a fix together; artifact = co-signed repair certificate; failure leaves "not repaired") and `odd-idea-exchange` ("A bookshop that opens only at midnight — what odd rule should it have?": each writes an idea, sees the partner's, then keeps theirs with a reason or adapts; artifact = before/after card; "I adopted your idea" is labeled as self-report).
5. Midnight Post Office descriptor update to the advisor's quote: energy hold 8 (talk 4 + submit 2 + line 1 + approve 1), estimated 3–5 min, hard deadline 8 min.
6. Update `docs/activities/SCENARIO_AUTHORING.md` with the new primitives (`approve_artifact`) and the fact-kind rule (event fact / self-report / inference / fiction).

`git merge main` before you finish; `pnpm check` green; short report.
