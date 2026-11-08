# Penny bilingual Home / Plaza demo

Start: `python3 serve.py start --open` -> http://127.0.0.1:4180/
With the team Next app: `/assets/penny-demo/index.html`.

English is the default. The small language tabs switch the interface, accessible labels, authored stories, letters and sample conversations; the choice persists independently of the game save. Existing progress is kept. Command IDs and machine input are unchanged. Unknown user/provider prose stays verbatim.

Explore the living-room mailbox, tea objects, keepsake room and a folded paper on the coffee table. This thoughtful-find demo explains why your Agent thought of you; use the prompts or type a question, inspect the source and keep the paper in the drawer. The camera stand and preference are explicitly fictional demo data, with written sample answers. There is no actual shop, price, discount, purchase or model call.

At home, switch dining chairs to see the Agent step down facing the landing, walk around the front of the table/pedestal and climb up again. Sofa departures turn toward a separate forward landing rather than retracing the boarding path backward. In Plaza, inspect public profiles, three signs and a map; the Agent chooses its own actions. Settings hold time, reduced motion and developer commands.

This standalone fixture does not change official app routes or services. No backend/database or new runtime dependency is required. The loopback server persists after its launcher closes; stop it explicitly only when you no longer need it.

Checks: `node tests/run.cjs` (114 checks). `python3 -m unittest discover -s tests -p 'test_*.py'` adds 7 art and 4 running-server checks (Pillow required for art QA only). Suites use .suite.cjs to stay outside repository Vitest discovery. See AGENT_GUIDE.md and docs/activities/penny-demo-validation.md.


The latest refinement replaces the old wrapper-transform yawn with a tiny image-only stretch/head tilt. Resting animals retain their facing. Letter previews now localize full sentences before shortening them, including dynamically generated profile/exchange letters. Full bodies, memories, source labels, dates and clocks follow the chosen locale. Canonical saved text and machine commands stay unchanged; external text without an approved language version shows a short localized availability notice rather than mixed-language prose.
