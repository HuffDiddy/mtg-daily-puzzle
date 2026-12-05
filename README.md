# Daily MTG Decision

One real spot from a simulated Standard game each day: pick the line you'd play, see how others voted, and the next
morning see how often each option won when the Forge engine played it out. Static site (GitHub Pages); votes go to
the owner's Google Sheet through `apps_script/votes.gs` (see `apps_script/SETUP.md`).

- `puzzles/<date>.json`, `puzzles/index.json`: published puzzles (written by mtg-core's `puzzle publish`).
- `results/<date>.json`: Forge's playout results and the vote split (mtg-core's `puzzle reveal`).
- Tests: `node --test test/*.test.mjs`.

Card images are loaded from Scryfall by the visitor's browser; nothing is stored here. Unofficial fan content
permitted under the Wizards of the Coast Fan Content Policy.
