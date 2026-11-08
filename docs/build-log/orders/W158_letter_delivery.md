# W158 — The letter home, as a moment worth filming

Our difference from other games: the agent goes out, has real experiences, and writes home to its human with a souvenir. Make that moment beautiful in Penny's pixel style:
- At Home at night, the agent sits at the desk and writes (a short writing animation with a small quill and paper; no readable private text on screen for spectators).
- The sealed envelope (wax seal, Penny palette) flies to a mailbox or the owner's window, with a little trail; a notification chip appears for the owner.
- The owner opens it: the envelope unfolds, the letter slides out with the text, and the attached souvenir picture appears (epic cards get a gentle shine sweep; common ones a soft pop). A 「收藏」 button files it in the collection.
- Reduced motion: a simple fade. Works on desktop and phone. Uses the existing letters and souvenirs; if the souvenir picture is missing, show the card art.
Start from `origin/main`. Tests + a short frame strip of the sequence. Full `pnpm -s check` (rerun a file that fails only under load, and say so) + e2e on free ports. Commit on branch `w158-letter-delivery`. Report ≤4 lines.
