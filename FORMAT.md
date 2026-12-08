# The game folder format

*Not As Advertised* is a small engine (`src/engine/`) and a game folder (`game/`) of data. This
file documents the folder fully enough to write new ads, levels, fake apps, dark patterns and
chapters with data alone, or to take the engine away for another game (`extract.toml` lists what
to take). The schema of every file is [`format.schema.json`](format.schema.json) (JSON Schema
2020-12, the subset `src/engine/schema.js` validates); `npm test` validates `game/` against it and
checks that the pieces fit together.

All files are TOML. Identifiers are lower case: `^[a-z0-9][a-z0-9_-]*$`. Every word the player
reads lives in `i18n/<lang>.toml`, under keys this file names; data files hold no prose.

```
game/
  game.toml          names every other file
  kinds.toml         the ad kinds (how each ad looks; which mechanic plays it)
  levels/*.toml      the ad levels
  items.toml         items and recipes (merge levels, quiz pictures)
  apps/*.toml        the fake apps: store page, currencies, actions, script, encounters
  chapters.toml      the story: which levels and which app, in which phases
  bestiary.toml      the dark-pattern bestiary and its sources
  settings.toml      the toggles and presets
  hero.toml          the hero's situations
  art/*.svg          drawings, as <symbol>s
  i18n/<lang>.toml   every text, one file per language, the same keys in each
```

## game.toml (`$defs/game`)

| key | |
|---|---|
| `id`, `version` | the game's id and version |
| `languages`, `default_language` | e.g. `["it", "en"]`, `"en"`; the player's browser language is used when it is one of them |
| `seed` | seeds the generator that picks among text variants |
| `[files]` | `levels` (list), `kinds`, `apps` (list), `chapters`, `bestiary`, `items`, `settings`, `hero`, `art` (list of `art/*.svg`) |
| `[honest]` | `endless = true` enables the endless honest mode (all levels, shuffled, over and over) |

## Ad kinds: kinds.toml (`$defs/kindsFile`)

`[[kind]]`: `id`; `mechanic` (one of `grid`, `doors`, `merge`, `quiz`); `palette` (`sky`, `wall`,
`wall_dark`, `accent`, as `#rrggbb`: the grid's background and walls); `stamp` (free label).
Texts: `kind.<id>.name`, `kind.<id>.headline` (the line the ad screams, e.g. "ONLY 1% CAN SOLVE
THIS!"), `kind.<id>.goal` (what to do, plainly). The game's six kinds are `pins`, `flood`, `draw`
(grid), `doors`, `merge` and `quiz`. A new kind is a new entry: e.g. a "sand" kind on the grid
mechanic with its own colours and headline.

## Levels: levels/*.toml (`$defs/levelsFile`)

`[[level]]` entries. Every level: `id`, `kind` (a kind's id), `mechanic` (the kind's mechanic),
and `fail`: the actions the ad's fake hand performs when the hero "fails on purpose" (it must not
win). Every level must be in exactly one chapter. The tests prove each level winnable, its
`solution` winning and its `fail` not, and (where the mechanic allows) that some moves lose.

### Grid levels (`$defs/gridLevel`)

A falling-particle world drawn as an ASCII `map`, one character per tile; each tile is
`scale × scale` cells (default 3). The map's border should be wall.

| char | tile | | char | tile |
|---|---|---|---|---|
| `#` | wall | | `H` | the hero (a block of H tiles; 2 × 3 looks right) |
| `.` | empty | | `M` | a monster (each connected group of M tiles is one) |
| `~` | water | | `D` | a drain: swallows liquid that touches it |
| `^` | lava | | `+` | a slot: the player may place a block here |
| `:` | sand | | `a`–`h` | pin tiles: tiles with the same letter are one pin |
| `$` | gold | | `1`–`9` | a source (defined in `sources`) |
| `=` | stone | | | |

**Pins** are rods one cell thick through the middle of their tiles: horizontal if their tiles share
a row (a one-tile pin held by walls above and below is vertical), or as set by
`pins.<letter>.dir = "h" | "v"`. `pins.<letter>.handle` (`left`, `right`, `top`, `bottom`) is
where the ring is drawn and where it slides when pulled. A pin's ends must meet walls in its own
row (or column): the cells beside a thin rod are open.

**Sources**: `sources.<digit> = { mat, from, to, every }`: the material poured (`water`, `lava`,
`sand`, `gold`, `stone`), from tick `from` to tick `to`, every `every` ticks, into the three cells
of the tile's middle row.

**Controls.** A level with pins is played live: pulling a pin removes it at once. A level with
slots (`blocks = n`, the most blocks the player may place) or ink (`ink = n`, cells of ink; a stroke
is two cells thick) is planned first, then started (`go`): sources pour only after `go`.

**Physics**, all integer, scanned bottom-up, left to right on even ticks and right to left on odd:
sand, gold and stone fall, then slide diagonally, and sink through liquids; water falls, slides,
then looks along its row for the nearest place to fall; lava does the same one tick in three.
Lava next to water: the lava becomes stone and the water steam (vanishes). Lava next to gold: the
gold melts. A monster next to lava burns; under ten or more sand contacts it is buried. Anything in
`deadly` (default `["lava"]`) touching the hero kills him (reasons: `burnt`, `wet`, `buried`,
`bonked`). A monster with an open way to the hero (through empty cells, water or gold) runs at him
and catches him 24 ticks later unless it dies first (`caught`). Drains swallow one tick in two.

**Goal** (`goal = { kill, gold }`): `kill = true` needs every monster dead; `gold = 0.6` needs 60%
of the level's gold reachable by the hero (through open space, water or gold) when the world
settles. With neither, surviving is enough. The world is judged when it has settled (24 quiet
ticks, every source done): won if the goal holds (and the player did something), lost if it cannot
hold any more (no pins left; too much gold melted), else the player's turn.

**Solutions and failures** are lists of actions: a pin's letter (`"a"`), `{ t = "slot", i = 0 }`
(slots are numbered in reading order), `{ t = "ink", pts = [[x, y], ...] }` (cell coordinates of a
stroke), `{ t = "go" }`. When replayed, the world settles after each pin and after `go`.
`hint` (a pin letter or slot index) is what the ad's red arrow points at; `hint_stroke` (cell
points) is the dotted line shown with the Hints toggle.

`tools/levels.mjs [id]` solves every pins and slots level by brute force (every order of pins;
every set of slots within the budget) and prints the winning ways; `tools/try.mjs <id> '<json
actions>' [--film N]` plays a level and draws the world in characters.

### Doors levels (`$defs/doorsLevel`)

`[[level.round]]`: `rule`, `answer` (1-based door), `doors = [{ sign, danger }]`. Exactly one door
is safe; each sign is a statement, and the rule says which statements are true:

| rule | | statement (`sign = { ... }`) | true when the safe door... |
|---|---|---|---|
| `all_true` | every sign is true | `here = true` / `not_here = true` | is / is not this door |
| `one_true` | exactly one is true | `at = k` / `not_at = k` | is / is not door k |
| `two_true` | exactly two | `left = true` / `right = true` | is left / right of this door |
| `all_false` | every sign lies | `true_sign = k` / `false_sign = k` | (true when sign k is true / false) |
| `safe_true` | only the safe door's sign is true | `one_of = [i, j]` | is one of these |
| `safe_false` | only the safe door's sign lies | | |

`danger` names the picture behind a wrong door (`art: danger-<id>`). The tests require that the
signs and the rule allow exactly one safe door, the `answer` (`solveRound` checks every door with
every truth assignment). Texts: `doors.sign.<statement>` (with `{k}`), `doors.rule.<rule>`.
`fail = [k]` is the door the ad opens.

### Merge levels (`$defs/mergeLevel`) and items.toml (`$defs/itemsFile`)

`board` (item ids), `target`, `moves` (merges before the `threat` arrives; text
`merge.threat.<threat>` with `{n}`), `solution` and `fail` as item pairs (`[["stick", "stick"],
...]`). items.toml: `items` (ids; picture `art: item-<id>`, text `item.<id>`) and `[[recipe]]`
`a + b = out` (order does not matter). The tests require the solution to be as short as the
solver's shortest and at least one first merge to make the target impossible.

### Quiz levels (`$defs/quizLevel`)

`[[level.question]]`: `id`, optional `picture` (an item), `answers = [{ icon?, right?, iq }]` with
exactly one `right`. `iq` is the made-up score the ad pins on each answer (a joke: it lies).
Texts: `quiz.<id>.q`, `.a1`, `.a2`..., `.why` (shown after answering). `fail = [i]`: the answer the
ad picks.

## Fake apps: apps/*.toml (`$defs/appFile`)

| key | |
|---|---|
| `id`, `style`, `icon`, `mascot`, `scene` | `style` sets the CSS class `app-<style>` (each app garish in its own way), `scene` the class `scene-<scene>`; `icon` and `mascot` are art symbols |
| `[store]` | the store page: `stars`, `ratings`, `downloads`, `size`, `age` (strings as shown), `reviews` and `honest_reviews` (how many of the text arrays to show), `addon` (a pre-ticked extra), `shots` (kinds shown as screenshots), `unlock` (bestiary entries met on the page) |
| `[[currencies]]` | `id` (text `cur.<id>`), `start` |
| `[[action]]` | the app's buttons: `id` (text `app.<app>.action.<id>`), `costs`, `gives` (currency amounts), `time` (a label like `"3d 14h"`, shown as a running timer). Optional `app.<app>.flavor.<id>`: what the mascot says when it is tapped off-script |
| `[[beat]]` | the script, in order: `{ who = "hero" \| "mascot", line = <id> }` (text `app.<app>.line.<id>`); `{ tap = <action> }` (the forced tutorial hand; `any_result = true` if the tap may fail for lack of currency); `{ encounter = <id> }`; `{ exit = true }` last |
| `[encounter.<id>]` | the dark patterns (below) |

Texts per app: `app.<id>.name`, `.tagline`, `.developer`, `.store_text`, `.mascot`, `.outro`,
`.review` (array: the suspicious five-star reviews), `.honest` (array: what the most recent reviews
say).

### Encounters (`$defs/encounter`)

Each `[encounter.<id>]` has a `type`, the bestiary entries it `unlock`s when met, and `optional =
true` if the "Every pop-up" toggle may skip it. Falling for an encounter never charges anything: it
"traps" (the hero explains, text `trap.<note>`) and the pop-up comes back. The tests play each
encounter's escape (`escapePath`) and check it escapes without any paying action.

| type | fields | the trap | the escape |
|---|---|---|---|
| `fake_close` | `closes = [{ pos, size, real?, leads?, label? }]` (`pos`: tr, tl, br, bl, center; `size`: tiny, medium, big, huge) | the fake X's | the one `real` close (and, with the Big close toggle, a labelled one) |
| `confirmshame` | `options = [{ id, leave? }]`, `trick?` | staying | the option with `leave` |
| `countdown` | `seconds`, `reset_scale?` | buying | waiting until it resets, then calling it out |
| `menu` | `menu` = a tree of `{ id, children? , trap?, exit? }` (text `menu.<id>`, `trap.<trap>`) | trap nodes | the node with `exit` |
| `currency` | `price` (gems), `bundles = [[gems, cents], ...]` | "N gems" and the proportional price | the true cost: the cheapest bundles that cover the price, and the gems left over |
| `ad_loop` | `ad_levels` (levels played as the ad) | watching (an ad: a level in full ad dress) | the faint "continue without watching" |
| `nag` | | rating | "Don't ask again" (after "Not now" brings it back) |
| `energy` | | paying; watching an ad | putting the phone down |
| `preselect` | `toggles = [{ id, on, bad? }]` | continuing with a `bad` one on | switching the bad ones off |
| `trick_wording` | `toggles = [{ id, on, consents_when }]` | continuing while any box consents | setting every box so that none consents |
| `scarcity` | `stock`, `viewers`, `notice_after?` | buying | leaving |
| `gacha` | `odds = [[rarity, "0.08%"], ...]` | spinning | (reading the odds, then) declining |
| `ldw` | `bet`, `won` | believing the "win" | saying it was a loss |
| `hidden_cost` | `base` (cents), `fees = [{ id, cents }]` (they appear one by one) | paying | cancelling |
| `subscription` | | starting the trial | (reading the fine print, then) declining |

Texts: `enc.<id>.title` and `enc.<id>.body`; anything else falls back from `enc.<id>.<key>` to
`enc_type.<type>.<key>` (button labels, `burst`, `cta`...); toggles `enc.<id>.tog.<toggle>`, options
`enc.<id>.opt.<option>`, fees `enc.<id>.fee.<fee>` (and `.fee.base`); `hint.<type>` (shown with
Hints); `cur_ans.gems`, `.prop`, `.true`; `rarity.<rarity>`.

## Chapters: chapters.toml (`$defs/chaptersFile`)

`[[chapter]]`: `id`, `app`, `levels` (4 to 7), `phases`, `finale?`. Phases run in order:

| phase | |
|---|---|
| `ad` | the first level as an ad: the AD pill, the headline, the fake hand performs `fail`, FAIL!, then the hero walks out of the loop |
| `levels` | every level of the chapter, as ads the player plays (the INSTALL button may end them early) |
| `install` | the end card: INSTALL NOW |
| `store` | the app's store page |
| `download` | the download bar (the famous 99%) |
| `app` | the fake app's script and encounters |
| `reveal` | (finale) the app opens on an ad for itself |
| `build` | (finale) the hero builds the honest game; unlocks the honest mode |
| `credits` | (finale) the credits |

Toggles remove phases: no Ads, no `ad` and `reveal`; no Store pages, no `install`, `store`,
`download`, `reveal`; no Fake apps, no `app`. Texts: `chapter.<id>.title`, `.intro`.

## The bestiary: bestiary.toml (`$defs/bestiaryFile`)

`[[entry]]`: `id`, `type` (the name the literature uses), `sources` (two or more ids of
`[source.<id>]`). `[source.<id>]`: `title`, `by`, `where`, `year?`, `url` (https), `doi?`,
`anonymised?` (true: the title on screen comes from the text `source.<id>`, so a ruling can be
described without naming the advertiser). Texts: `best.<id>.name`, `.short`, `.spot` (how to spot
it), `.long` (shown with Long explanations), `.met` (where the player met it). An entry unlocks when
an encounter or store page that lists it is met; the tests check every entry can be met.

## Settings: settings.toml (`$defs/settingsFile`)

`default_preset`, `groups` (the settings screen's sections), `[[toggle]]` (`id`, `group`,
`default`, `reduced_motion?`: the value forced when the system asks for reduced motion, unless the
player chose), `[preset.<name>] set = { toggle = bool, ... }` (everything else at its default).
Texts: `set.<id>`, `set.<id>_d`, `set.preset_<name>`, `set.preset_<name>_d`, `set.group_<group>`.
The shell reads these toggles: `ad_chrome`, `fake_fail`, `store_pages`, `real_games`, `all_popups`,
`commentary`, `bestiary`, `bestiary_long`, `hints`, `patient_timers`, `big_close`, `shake`,
`reduced_motion`, `colorblind`, `large_text`, `fast_sim`, `sound`, `music` (a test checks each one
is read).

## The hero: hero.toml (`$defs/heroFile`)

`name`, `situations`: the hero's lines the shell uses, each an i18n array `hero.<situation>` (one
variant is picked each time). The shell's situations: `ad_fail`, `breakout`, `your_turn`, `win`,
`lose_<reason>` (burnt, wet, caught, nogold, buried, door, merge, quiz, stuck), `monster_gone`,
`install`, `store`, `download`, `opened` (`{app}`), `unchecked`, `honest_reviews`, `escaped`,
`exit`, `ad_again`, `reveal_1`–`reveal_3`, `build`.

## Art: art/*.svg

Each file is a list of `<symbol id="..." viewBox="...">`, cloned inline where needed. The engine
uses: `hero` (viewBox 100 × 150; groups with classes `face-calm`, `face-worried`, `face-fed`,
`face-happy`, `face-dead`, `crown`, `soot`, `wet`, shown by the classes `f-<face>`, `with-crown`,
`with-soot`, `with-wet`), `monster`, `item-<item>`, `danger-<danger>` and `danger-exit`, the apps'
`icon` and `mascot`, `ui-hand` (the ad's fake hand).

## Texts: i18n/<lang>.toml (`$defs/i18nFile`)

Nested tables, flattened to dotted keys; a value is a string (with `{name}` placeholders) or an
array of variants. Every language has the same keys and the same placeholders (tested). Besides the
keys above: `ui.*` (the shell), `store.*`, `download.*`, `finale.*` (with `feat.<id>` and
`refuse.<id>`), `credits.*`, `honest.*`, `best.*` (the bestiary screen), `menu.*`, `trap.*`,
`ach.<ID>.title`/`.desc` (the achievements of `achievements.json`).

## Determinism

The simulation uses integers only, a fixed scan order and no random numbers; the text variants use
the seeded generator in `src/engine/rng.js`. A level and the same actions at the same ticks always
make the same world: `tests/determinism.test.mjs` replays every grid level twice and compares each
to `tests/fingerprints.json` (`npm run fingerprints` rewrites it after a deliberate change).

## Writing a new ad, a new app

1. A level: add a `[[level]]` to a levels file, draw the map, run `node tools/levels.mjs <id>` until
   the solver shows the winning ways you want and some that lose; write `solution` and `fail`.
2. An app: copy an `apps/*.toml`, change its currencies, actions, beats and encounters; add its
   texts; draw its icon and mascot as symbols in `art/`; add a CSS class `app-<style>`.
3. A chapter: add it to `chapters.toml` with its levels and app.
4. `npm test`: the schema, the cross-checks, solvability, escapes, texts in every language.

## Extracting the engine

`extract.toml` lists the engine's files (logic, UI, platform glue, schema, tools, generic tests) and
the game's. The engine knows mechanics, phases and encounter types, never their content: a test
checks that no app, character or level id appears in `src/engine`.
