# Penny Home / Plaza standalone demo

Start: `python3 serve.py start --open` -> http://127.0.0.1:4180/

With the team Next app: http://localhost:3000/assets/penny-demo/index.html

Play: explore the living room mailbox, dining cups and storage memories. Call the pet or invite it out from its portrait. In Plaza, inspect public cards, three destination signs and the small map. Movement/social choices belong to the simulated Agent. Settings contain time, sound, reduced motion and hidden developer commands. Use “demo outing” there to preview an outing outside normal evening hours.

This is a separate browser-only fixture; official app routes/services are untouched. Local persistence contains demo progress only. Read AGENT_GUIDE.md for commands and integration boundaries. No external models, database or new dependencies.

Checks: `node tests/run.cjs` (101 core checks). `python3 -m unittest discover -s tests -p 'test_*.py'` also checks art (Pillow required) and the running loopback server. Test suites use .suite.cjs so repository Vitest does not treat them as Vitest tests.
