# Not As Advertised

*Non come in pubblicità.* A comic browser game about the mobile-game ads that show a completely
different game from the one you get once you install.

You play **the guy from the ads**: Pino, who has failed on purpose for years in fifteen-second
loops (pulling the wrong pin, falling into the lava, choosing the wrong door) so that viewers think
"I could do better". He has had enough. He walks out of the ad and goes looking for the game he was
promised.

Play: https://ingmmo.com/not-as-advertised/ (once published) · English and Italian · phone (touch)
and desktop (mouse and keyboard) · works offline once installed.

**The only game that is exactly what it promises: no ads, no purchases, no tracking.** It keeps your
progress and settings only in your browser (localStorage), and calls no server.

## How it plays

Each chapter:

1. **The ad.** A parody of a fake-ad puzzle, and a real, fun puzzle: it plays as an ad first (the
   AD pill, ONLY 1% CAN SOLVE THIS, the red arrow, the fake hand, the hero failing on purpose),
   then Pino steps out of the loop and hands it to you. Five to seven levels a chapter, of six
   kinds, all hand-made with real physics or logic:
   - **Pull the pin** (8 levels): water, lava, sand and falling gold in a deterministic
     particle simulation; water on lava makes stone; lava burns the monster and melts the gold.
   - **Save the king from the flood** (5): place a few blocks, open the dam; drains swallow water.
   - **Draw to protect him** (5): a line of limited ink, then lava, hot rain or rubble pours.
   - **Choose the right door** (5): signs that tell the truth or lie, and a rule about how many
     do; exactly one door is safe.
   - **Merge to survive** (5): two items make one, before the moves run out.
   - **The genius quiz** (4): lateral questions with fake IQ numbers stuck on every answer.
2. **INSTALL NOW**: a parody store page (4.9 stars, reviews that all say "Great game!!! Fun!!!",
   a pre-ticked "recommended" extra, *Contains in-app purchases*) and a download stuck at 99%.
3. **The "real game"**: a short, playable parody of something else entirely: THRONEHEIM (a
   medieval 4X with fourteen currencies and upgrades that take days), Cluckberry Farm (energy
   points), =SUM(FUN) (an idle clicker where you tap a spreadsheet), Plumette Manor (a "match-3"
   with no matching, only decorating) and Sparklo Slots (a casino with no money, only gems).
   Pino comments sourly, looking for the exit.
4. **The escape**: past the app's dark patterns (fake X buttons and a real X that's tiny,
   confirmshaming, fake countdowns, menus with no way out, opaque currencies, "watch an ad to
   continue", which leads back into an ad...). You win by recognising each trick, never by paying.

In the finale he finds the app that really has his puzzles, and it is another ad. So he builds the
honest game himself, which unlocks the **honest mode**: every ad puzzle without the ad, and an
endless shuffle of them all.

## The Dark Patterns bestiary

Each trick unlocks an entry when you meet it (20 in all): what it is, how to spot it, a longer
explanation if you want it, and real sources: Harry Brignull's deceptive.design, Mathur et al.
(2019), the US FTC staff report (2022), the EU's guidance on the Unfair Commercial Practices
Directive and the Digital Services Act (Art. 25), the CPC network's key principles on in-game
currencies (2025), Zagal, Björk and Lewis (2013), the OECD (2022), the Norwegian Consumer Council
(2022), Dixon et al. (2010), Harrigan et al. (2014), and rulings of the UK Advertising Standards
Authority on misleading mobile-game ads (2020 onward). See [DATA.md](DATA.md).

## Every feature can be switched off

Three presets and eighteen switches (Settings):

- **Gentle**: few pop-ups, unhurried timers, hints, a big real close button.
- **Realistic**: every trick in the book (the default).
- **Honest**: the ad puzzles only, with no ad around them, no store and no fake apps.

Switches: the ads' dressing, the hero failing first, store pages, the fake apps, every pop-up, the
hero's commentary, the bestiary, long explanations, hints, unhurried timers, a big real close
button, screen shake, reduced motion (follows the system's setting), a colour-blind-safe palette
(with patterns on water and lava), larger text, faster physics, sound effects, the ad jingle.

**Accessibility.** Everything is a real button: pins and slots have buttons over them (Tab and
Enter, or the keys 1–8 for the pins); lines can be drawn with the arrow keys and Space; doors,
merges and answers are buttons. The tiny X is the joke, and the **Big close** switch adds a large,
plainly labelled real close to every such pop-up. Hints add a "show me how to get out" button to
every dark pattern and a "show me the solution" button to every level.

## The engine and the format

The game is a small engine (`src/engine/`, no game content) and a folder of data (`game/`: levels,
kinds, apps, encounters, chapters, bestiary, settings, art, texts). [FORMAT.md](FORMAT.md)
documents the folder fully enough to write new ads and apps with data alone;
[format.schema.json](format.schema.json) is its schema and the tests validate the folder against
it; [extract.toml](extract.toml) says what to take to make the engine a project of its own. Levels
replay identically (integer physics, seeded randomness; the tests keep a fingerprint of every grid
level's replay).

## Development

```sh
python3 -m http.server 8000          # then open http://localhost:8000/
docker run --rm -u $(id -u):$(id -g) -v $PWD:/w -w /w node:22-slim npm test
node tools/levels.mjs pins           # solve grid levels by brute force while designing them
node tools/try.mjs pins-3 '["a","b"]'   # play one and draw the world in characters
npm run fingerprints                 # after a deliberate change to the physics or a level
URL=http://127.0.0.1:8000/ node tools/playthrough.mjs 0-5 phone   # play every chapter (Playwright); fails on
                                     # page errors or a notification covering a control
sh tools/blocklists.sh /tmp/bl && BLOCKLIST=/tmp/bl/blocklist-selectors.txt URL=… node tools/playthrough.mjs 0-5 phone
                                     # also fails if a real ad blocker would hide part of the game
```

**Ad blockers.** A game made of fake ads looks like ads to an ad blocker too: an early `.ad-frame`
made uBlock Origin and AdGuard hide the whole ad screen, leaving the phone dark. So no class, id or
file name may look like an ad (`ad-…`, `…-ad`, `ads`, `advert…`, `banner…`, `sponsor…`; a test checks
the stylesheet), the fake ads' classes start with `spot-`, and the playthrough can check every
screen against the generic hiding rules of EasyList, EasyList Italy, Fanboy's Annoyance, AdGuard
Base and Annoyances, and uBlock's own filters (`tools/blocklists.sh`, not committed).

Builds: `sh tools/assemble.sh <folder>` (the site), `tools/wavedash.sh` (Wavedash; `game_id` in
`wavedash.toml`), `tools/itch.sh` (itch.io, page
`sirmmo/not-as-advertised`). The workflows in `.github/workflows` test and deploy to GitHub Pages
on every push to main, and upload to Wavedash and itch.io by hand. Icons: `tools/build-icons.mjs`;
store art: `tools/store/art.mjs` (see [store/README.md](store/README.md)).

## Credits and licences

Code and drawings: GPL-3.0-or-later (see LICENSE). Every character, app, studio, store, review and
level is invented: this is a parody of a genre of advertising, not of any particular game, and no
real game's names, characters, art, music, levels or ad scripts are used. Fonts: Fredoka (The
Fredoka Project Authors) and Bangers (The Bangers Project Authors), SIL Open Font License 1.1
(`fonts/OFL-*.txt`). Achievements: [openachievements](https://ingmmo.com/openachievements/) (MIT).
Sounds and the jingle are synthesized in the browser.
