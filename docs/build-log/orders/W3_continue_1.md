Continue W3 and keep going until the whole order is done — do not stop to report partial progress.

Decisions (JL via the coordinator):
- A contract patch W0d is landing on `main` right now: letters get `readAt`, Home gets `unreadLetters` and `activeRooms`, a `RoomMessagesPage` shape, human auth JSON shapes (`SignUpRequest`, `SignInRequest`, `AuthResponse`, `SignOutResponse`), and `PlazaView.edges`. Build against these names.
- Idempotency: a retried write must reuse its original idempotency key (store it with the pending action in component state until success or a non-retryable error).

Finish, in this order: (1) JSON auth wrappers in `src/lib/api`; (2) idempotency-key reuse on retry; (3) the interactive tests that are still missing (pending approval flow with click, energy presets click → API call, Plaza renders avatars and edges but no text fields, guest-visit approve call, error state with retry); (4) unread badge from `unreadLetters`, visit chat from `activeRooms` + `RoomMessagesPage`, Plaza friend edges; (5) polish: loading/empty/error states everywhere, mobile layout check. Then run `git merge main` (resolve only within your scope), adapt to the W0d contract, run `pnpm check`. Commit after each step.
