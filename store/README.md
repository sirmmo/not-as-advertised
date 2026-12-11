# Store art and text

What Not As Advertised's store pages use, on Wavedash and on itch.io. None of it is in the game's
builds (`tools/assemble.sh` copies only the game's own folders). Made by `tools/store/art.mjs`
(Playwright against a local server of the game, phone screens at 390 × 844, 2×) and
`tools/store/video.mjs` (the preview video, recorded in Playwright; how to run it is at its top).

| File | Size | What it shows |
|---|---|---|
| `cover.png` | 1920 × 1080 | The title, the tagline, the hero's FAIL! in the pin ad and THRONEHEIM's fake-X bundle. |
| `itch-cover.png` | 630 × 500 | The same, smaller. |
| `itch-banner.png` | 1920 × 600 | The same, as a banner. `itch-banner-960.png` is 960 × 300. |
| `screenshot-1-ad.png` | 1920 × 1080 | The ad: the fake hand and red arrow, FAIL!, the hero walking out of the loop. |
| `screenshot-2-puzzles.png` | 1920 × 1080 | Pull the pin (lava on the monster), save the king (water and lava), draw to protect. |
| `screenshot-3-logic.png` | 1920 × 1080 | The doors and their lying signs, merge to survive, the genius quiz with fake IQs. |
| `screenshot-4-store.png` | 1920 × 1080 | The store page, its honest reviews, THRONEHEIM's fourteen currencies and three-day timer. |
| `screenshot-5-patterns.png` | 1920 × 1080 | The fake-X bundle, the gem price puzzle, confirmshaming. |
| `screenshot-6-apps.png` | 1920 × 1080 | Out of energy, the trick-wording terms, losses disguised as wins. |
| `screenshot-7-bestiary.png` | 1920 × 1080 | The bestiary, an entry with its sources, the settings and presets. |
| `screenshot-8-finale.png` | 1920 × 1080 | The promised app opening on an ad, the hero building the honest game, the honest mode. |
| `preview.webm` | 1280 × 720, ~50 s, VP8 | The game on a desktop browser, the phone the frame's full height: THRONEHEIM's ad ("ONLY 1% CAN SOLVE THIS!") and the hero failing on purpose, his walk out of the ad, a real puzzle (water and lava kept off the king), INSTALL NOW and the store page, THRONEHEIM and the KING'S MEGA BUNDLE with its tiny real X, the bestiary's note and entry. Captions in the screenshots' lettering beside the phone, a ring on each tap; no sound (browsers record none). |
| `listing.md` | | The store text in Italian and English, credits, classification for each store. |

## Where each goes

**Wavedash** (Developer Portal): cover `cover.png`; the eight screenshots in order; the trailer
`preview.webm`; description,
genre and tags from `listing.md`. The game id goes in `wavedash.toml` (empty now) or the repository
variable `WAVEDASH_GAME_ID_NOT_AS_ADVERTISED`.

**itch.io** (Edit game): cover `itch-cover.png`; banner `itch-banner.png`; the screenshots; the
long description and credits; the HTML5 build pushed by `tools/itch.sh`
(`sirmmo/not-as-advertised:html5`), played in the browser, portrait viewport 430 × 900, fullscreen
button, mobile friendly.
