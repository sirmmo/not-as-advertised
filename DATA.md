# Data and sources

## What is real and what is invented

**Invented:** every app (THRONEHEIM, Cluckberry Farm, =SUM(FUN), Plumette Manor, Sparklo Slots,
PIN MASTER), every studio and developer name, the store (AppHeap / AppMucchio), the reviews, the
mascots, Pino and Grumbo, every level and every ad. The fake apps parody genres (4X strategy,
energy-based farming, idle clickers, "match-3" decorating games, social casinos), not any one game.
The game's tests reject a list of real game, studio and brand names in anything shown on screen.

**Real:** the dark patterns, and what the bestiary says about them, paraphrased from the sources
below (the game cites, it does not copy). The links were checked by hand on 8 December 2026. Some
sites refuse automated requests (ACM Digital Library, EUR-Lex, oecd.org); for those the canonical
link is given and the content was checked through an official copy (arXiv, the EU Publications
Office, the DOI and Crossref records).

## Sources

| Source | Link | Used for |
|---|---|---|
| Harry Brignull and contributors, *Deceptive Patterns* (formerly darkpatterns.org), the types | https://deceptive.design/types/ (one page per type: confirmshaming, disguised-ads, fake-scarcity, fake-social-proof, fake-urgency, forced-action, hard-to-cancel, hidden-costs, hidden-subscription, nagging, preselection, sneaking, trick-wording, visual-interference, currency-confusion) | the definitions of most entries |
| A. Mathur, G. Acar, M. J. Friedman, E. Lucherini, J. Mayer, M. Chetty, A. Narayanan, "Dark Patterns at Scale: Findings from a Crawl of 11K Shopping Websites", *Proc. ACM HCI* 3 (CSCW), art. 81, 2019 | https://arxiv.org/abs/1907.07032 (DOI 10.1145/3359183) | categories (sneaking, urgency, misdirection, social proof, scarcity, obstruction, forced action); 157 deceptive countdown timers on 140 sites out of 393 |
| US Federal Trade Commission, Bureau of Consumer Protection staff, *Bringing Dark Patterns to Light*, September 2022 | https://www.ftc.gov/reports/bringing-dark-patterns-light | the "next level" button that became "buy" in a children's game; made-up currencies in in-app purchase cases; intermediate currency, grinding and confirmshaming in its list; drip pricing |
| European Commission, Guidance on the Unfair Commercial Practices Directive, Notice 2021/C 526/01 (OJ C 526, 29.12.2021), §4.2.7 (data-driven practices and dark patterns), §4.2.8 (pricing), §4.2.9 (gaming) | https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52021XC1229(05) | dark patterns under the UCPD; trick questions and double negatives; real-money prices of virtual items; persistent nagging; probabilities of paid random content |
| Regulation (EU) 2022/2065, Digital Services Act, Article 25 (OJ L 277, 27.10.2022) | https://eur-lex.europa.eu/eli/reg/2022/2065/oj | the ban on deceptive or manipulative interfaces; guidance on prominence of choices, repeated requests, cancelling harder than subscribing |
| European Commission and CPC Network, *Key principles on in-game virtual currencies*, 21 March 2025 | https://commission.europa.eu/document/download/8af13e88-6540-436c-b137-9853e7fe866a_en?filename=Key+principles+on+in-game+virtual+currencies.pdf | prices also in real money; not forcing players to buy currency they don't need |
| J. P. Zagal, S. Björk, C. Lewis, "Dark Patterns in the Design of Games", *Foundations of Digital Games* 2013, pp. 39–46 | https://gup.ub.gu.se/file/101018 | playing by appointment, grinding, pay to skip |
| OECD, *Dark commercial patterns*, OECD Digital Economy Papers No. 336, 2022 | https://doi.org/10.1787/44f5e846-en | forced action and the general definition |
| Forbrukerrådet (Norwegian Consumer Council), *Insert Coin: How the gaming industry exploits consumers using loot boxes*, 2022 | https://www.forbrukerradet.no/report-on-loot-boxes-insert-coin | loot boxes and layered virtual currencies |
| M. J. Dixon, K. A. Harrigan, R. Sandhu, K. Collins, J. A. Fugelsang, "Losses disguised as wins in modern multi-line video slot machines", *Addiction* 105 (10), 2010, pp. 1819–1824 | https://doi.org/10.1111/j.1360-0443.2010.03050.x | losses disguised as wins |
| K. A. Harrigan, M. J. Dixon, D. Brown, "Modern Multi-line Slot Machine Games: The Effect of Lines Wagered on Winners, Losers, Bonuses, and Losses Disguised as Wins", *Journal of Gambling Studies*, 2014 | https://doi.org/10.1007/s10899-013-9436-z | the same |
| confirmshaming (a collection of examples) | https://confirmshaming.tumblr.com/ | confirmshaming |
| UK Advertising Standards Authority, ruling of 30 September 2020 (pin-pulling puzzle ads for games mostly about home renovation and match-three; upheld) | https://www.asa.org.uk/rulings/plr-worldwide-sales-ltd-g20-1061644-plr-worldwide-sales-ltd.html | the ad that isn't the game |
| ASA ruling of 13 April 2022 (free-roaming gameplay not in the game; upheld) | https://www.asa.org.uk/rulings/appquantum-publishing-ltd-a21-1128337-appquantum-publishing-ltd.html | the same |
| ASA ruling of 3 April 2024 (a puzzle ad for a city-building game; upheld) | https://www.asa.org.uk/rulings/top-games-inc-a23-1213924-top-games-inc.html | the same |
| ASA ruling of 4 November 2026 (a "FAIL" puzzle ad for a puzzle not in the game; upheld in part) | https://www.asa.org.uk/rulings/king-com-ltd.html | the same |
| CAP/ASA advice, *Entertainment: Mobile/app games* | https://www.asa.org.uk/advice-online/entertainment-mobile-app-games.html | disclaimers do not fix a misleading ad |

**On screen, the ASA rulings are described without the advertisers' names** (the links themselves
name them, as the ASA publishes them): the game names no real game or company.

## The levels

All 32 levels are hand-made in `game/levels/`. The grid levels' physics is integer and
deterministic; each level's recorded solution, its scripted failure and the brute-force solver's
results are checked by the tests. Door rounds are checked to have exactly one consistent answer;
merge levels to be solvable in exactly the moves given, with losing first moves; quiz questions to
have exactly one right answer (the IQ numbers are made up on purpose).
