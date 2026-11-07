# Safety rule cases

The current rules in `src/server/safety/detector.ts` are deterministic v0 placeholders. `src/server/safety/cases.json` records their current tiers, including categories that currently remain `allow`; these examples do not establish that the policy is complete or safe for every input.

1. Add a synthetic, non-sensitive example to `src/server/safety/cases.json` with `text`, `expectedTier` (`allow`, `reconsider`, or `block`), and a short `note` identifying the category and behavior. Include near misses and mixed-category precedence when relevant. Never put real credentials, private information, or actual secrets in cases.
2. Change the appropriate pattern in `src/server/safety/detector.ts` when authorized. Review both false positives and false negatives, every related example, and the ordering of block and reconsider decisions. Update expected tiers only when the policy change is intentional; do not alter a case merely to make a failing test pass.
3. Run `pnpm exec vitest run src/server/safety/cases.test.ts`. Each case reports its text, expected tier, and actual tier on failure. Run `pnpm check` before a PR.

**Never loosen the relay invariant: block-tier text must never be forwarded.** Detector cases check tiers only; retain and run the relay/service tests too when changing enforcement. Do not treat a passing regex suite as comprehensive safety coverage.
