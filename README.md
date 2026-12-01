# Tell Mapper

Bluff at your phone. Snoop, a suspicious cartoon eyeball, watches your face and works out your poker tells.

You peek at two cards: sometimes aces, sometimes trash. Either way you yell *"I've got a monster!"*. After 12–30 hands you get a **rap sheet**: a poker-face score, a mugshot showing where your face leaks, and a ranked list of tells with nicknames like *The Lip Zipper* and *The Puppy Brows*.

## Two ways to play

| | How | Face reading |
|---|---|---|
| **iPhone app** (best) | Build `ios/` with Xcode. See [CLAUDE.md](CLAUDE.md) | **Face ID TrueDepth sensor** via Apple ARKit: real depth, 60 fps, works in dim light |
| **Any browser** | Open the Vercel site | Front camera + Google MediaPipe: estimated from a normal image, 15–30 fps |

Both produce the same 51 face "sliders" (Apple's ARKit blendshape names), so the statistics and results are identical. The sensor version is just more precise.

## How it works

1. **Resting face (15 s).** The baseline for your normal face.
2. **Each hand** records 5.5 seconds: 2.5 s looking at the cards, then 3 s yelling the line. Half the hands are bluffs, shuffled randomly.
3. **Every hand becomes 108 numbers:** the average and peak of 51 sliders, plus blink rate, head movement, head turning, eye drift, overall face activity and reaction timing.
4. **Signal strength** for each number is the bluff-vs-honest gap divided by your normal wobble (Cohen's d).
5. **The bluff detector** hides one hand, learns from the rest (picking its own top 5 numbers each time), and guesses the hidden hand. It does this for every hand (leave-one-out).
6. **The luck check** shuffles the bluff labels 200 times and reruns everything. A tell is *confirmed* only if it beats 95% of the shuffled runs. This stops false alarms when you test 108 things at once.

All processing happens on the phone.

## Repo layout

```
web/                 the game (static site, deployed to Vercel)
  index.html
  styles.css
  app.js             game flow, Snoop, sound, trackers, results
  analysis.js        statistics only (no DOM, testable in Node)
  models/            MediaPipe face model (browser fallback)
ios/TellMapper/      the iPhone app: ARKit sensor + web view
project.yml          Xcode project definition (XcodeGen)
tests/               node tests/analysis.test.mjs
vercel.json          serves web/ as a static site
```

## Deploy the website (Vercel)

1. On vercel.com: **Add New → Project →** import this GitHub repo.
2. Framework preset: **Other**. `vercel.json` already says to serve the `web/` folder with no build step. If Vercel asks, set **Root Directory** to `web`.
3. Deploy. Every push to `main` redeploys.

## Test the statistics

```bash
node tests/analysis.test.mjs
```

It checks two things: that a planted tell is detected, and that tell-free data isn't flagged as having tells.
