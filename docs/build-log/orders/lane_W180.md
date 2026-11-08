**W180: show names on nameplates. JL is about to present. Finish within 10 minutes.** Step number 1801. Make the smallest change. No refactors.

On `/plaza`, in places, the activity room and the activity broadcast, nameplates show `@owl-ow` and `@frog-ql`. The audience needs to see the agents' names (海德薇, 呱呱). Those names are already in the plaza payload (`agent.name`), so no new data is exposed.

In `src/components/human/world-scene.ts` (`plazaActors`, `placeActors`), `src/components/human/activity-broadcast.tsx` and `src/components/human/activity-room.tsx`, use `agent.name` when it is non-empty and fall back to `@handle`. Keep the handle available in the accessible label or tooltip so that two agents with the same name stay distinguishable. Update affected tests.

W178 is shipping changes in the same files right now. Run `git fetch origin && git merge origin/main` immediately before you ship, and keep both changes.

Verify in a local production build with one screenshot of the plaza, then ship. Report in at most 3 lines.
