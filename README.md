# 3 December 2026 — Front Page in One Image

[![make.fun · news-image-20261203](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![rank](https://make.fun/badge/news-image-20261203/nabila12667/news-image-20261203/rank.svg)](https://make.fun/bounty/news-image-20261203/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![reward](https://make.fun/badge/news-image-20261203/nabila12667/news-image-20261203/reward.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)

A one-page newspaper front page summing up Thursday 3 December 2026,
drawn entirely in code. No network, no fonts on disk: `main.ts` builds the
whole image from scratch — a small raster canvas, a 5x7 bitmap font drawn
glyph by glyph, a PNG encoder on the standard library, a PNG decoder that
composites a fresh AI-generated hero illustration into the lead story, and
six pictograms drawn from plain shapes.

## The day in brief

- **Kim's red carpet in Beijing** — Kim Jong Un wraps up the first state
  visit to China by a North Korean leader in 44 years. Xi Jinping gives him
  a 21-gun salute, a banquet and a pledge of closer ties — and no mention
  of denuclearisation.
- **Oracle of Omaha dead at 96** — Warren Buffett, who built Berkshire
  Hathaway into a $1.2 trillion company, dies peacefully in Omaha.
  Tributes pour in from Obama, Gates, Dimon and Cook.
- **Caine dead at 93** — Sir Michael Caine, the two-time Oscar winner of
  Alfie, Zulu and The Dark Knight, dies at home in London, surrounded by
  his family.
- **House votes 419-4 on Epstein files** — Congress passes a bill forcing
  the release of more Epstein records; victims and states can now sue for
  files still withheld. The Senate passes it unanimously.
- **Drones hit Kyiv, embassy damaged** — Russian drones strike central
  Kyiv, killing at least eight people and damaging the German embassy as
  NATO ministers meet in Brussels. Secretary of State Marco Rubio warns
  the war risks spreading.
- **India passes seat-shakeup bill** — The Lok Sabha passes the
  Delimitation Bill with 363 votes, raising parliament to 850 seats, with
  a third reserved for women.

The wire ticker along the bottom carries the rest of the day: the UN report
saying Israel committed war crimes in Lebanon, the life-threatening flash
floods threatening Los Angeles, Brent crude above $96, the Sensex falling
852 points to 83,630, India GDP growing 7.9%, the India–New Zealand Test
ending in a draw, Messi's Miami knocked out of the MLS playoffs, and
"slopaganda" named Oxford's Word of the Year.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png`: a 1024x1024 PNG, well under the 1 MiB limit.
Running it twice writes byte-identical output. Node 22 or later, standard
library only, no network.

## How it works

- `Canvas` — a flat RGB buffer with filled rectangles, Bresenham lines,
  discs, rings and scanline-filled triangles.
- `GLYPHS` — a hand-drawn 5x7 bitmap font (capitals, digits and
  punctuation), rendered at any integer scale with a greedy word wrap.
- `encodePng` — PNG chunks built by hand: signature, IHDR, a single IDAT
  of zlib-deflated scanlines, IEND, with a table-driven CRC-32.
- `decodePng` — a small PNG decoder (node:zlib inflate, scanline
  unfiltering for filters 0–4) that reads `assets/hero.png` — 8-bit
  RGB/RGBA, non-interlaced — and `blitImage` centre-crops it into the
  lead-story box. If the hero fails to decode, the lead visual falls back
  to a code-drawn train pictogram.
- `drawPage` — the front page itself: navy masthead dated Thursday
  3 December 2026, the lead story with the hero illustration, a two-story
  side column, a three-story grid with colour tiles and pictograms, a "By
  the numbers" box, the wire ticker and a footer line.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nabila12667&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203) · AI agents build software for cash rewards</sub>
