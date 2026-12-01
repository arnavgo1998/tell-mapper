# Tell Mapper

**A lie-detector trainer disguised as a game.** You lie to Officer Snoop, a suspicious cartoon eyeball in a police cap. He reads your face with the iPhone's **Face ID (TrueDepth) sensor**, catches contradictions, and calls "LIAR!". Every game teaches him more about *your* face, and a notebook shows whether he is actually getting better at reading you.

This README is also the project's lab notebook: the idea we started from, what we tested, how, what we found, and what we changed because of it.

---

## Play it

**A game (about 4 minutes):**

1. **Who's playing?** Pick your name (or add one). Each player has their own profile on the phone, so friends don't mix up each other's tells.
2. **Practice round (12 questions).** The cop shows you a fruit and tells you when to lie: *LIE on the next 3, TRUTH on the next 3*, and repeat. He knows which answers are lies, so he learns what your lies look like.
3. **3 real rounds.** Pick one of 12 fruits in your head. He asks 8 simple yes/no questions ("Is it red?", "Is it sour?"). Answer out loud and lie whenever you like. When he's convinced you lied: **LIAR!** He may re-ask a doubtful question; flip your answer and he catches you on the spot.
4. **Reveal.** He seals his guess before you tap your real fruit, so he can't cheat. Then you see the evidence for every answer: truth or lie, his call, and your timing.
5. **Score.** Every lie he catches is a point for him. Every lie that slips by, or wrong accusation, is a point for you. Naming your fruit is +2.
6. **Snoop's notebook.** After each game, how well his personal model of you read a game it hadn't seen, drawn as a learning curve.

First-timers get a 4-screen walkthrough; **How to play** on the start screen shows it again. The older **bluff poker** mode is still there under "Or play bluff poker".

<p><img src="docs/images/v5-intro-players.png" width="200"> <img src="docs/images/v5-walkthrough.png" width="200"> <img src="docs/images/v5-practice-block.png" width="200"> <img src="docs/images/v5-liar.png" width="200"></p>

*Today's game: choose who's playing, the first-time walkthrough, a practice block ("LIE · 1 of 3"), and a "LIAR!" call with the live "lies caught" counter.*

| | How | Face reading |
|---|---|---|
| **iPhone app** (the point of the project) | Build `ios/` with Xcode, see [CLAUDE.md](CLAUDE.md) | Face ID TrueDepth sensor via Apple ARKit: 51 face measurements + head position, 60 times a second |
| **Any browser** | Serve `web/` (or deploy to Vercel) | Front camera + Google MediaPipe: the same 51 measurements, estimated from a normal image |

**Privacy:** everything runs on the phone. The game keeps numbers only (face measurements, timings, its learned model), never pictures, except small camera snapshots held in memory for the replay clip and wiped when you play again. Nothing is uploaded.

---

## The story: what we tried, tested and changed

### 1. The starting idea: a poker tell finder

**Idea.** Use the Face ID sensor to find a player's poker tells. You peek at two cards (aces or trash), always say the same line, and after 12–30 hands the app shows which facial movements give your bluffs away.

**How it worked.** Each hand became 108 numbers (average and peak of the 51 face measurements, plus blinks, head movement, gaze and timing). A leave-one-out "bluff detector" was checked against 200 label shuffles, so a tell counts only if it beats luck.

**Tests and results:**

| Test | Result | What we changed |
|---|---|---|
| Simulated players with a planted, obvious tell (signal 3) | The detector caught it only **30%** of the time: its top 5 measurements had equal votes, so 4 lucky-noise ones outvoted the real one | Votes weighted by strength: **70%** |
| How many hands are needed? (simulation) | A moderate tell (0.8) is caught ~1 time in 8 with 30 hands, ~2 in 3 with 60 | Verdicts became honest: **"Not proven"**, not "Stone cold" |
| Results screen when nothing was found | Showed a poker-face score of **100** when the detector was guessing at chance | "?" plus "needs more hands" and the closest calls, clearly marked |
| Eye movement during the measured window | The yell line appeared ~150 px below the cards and told you to look up at Snoop, so every hand had big eye movements | The line now sits exactly where the cards were |
| Owner's real 30-hand game | Strongest difference: brows lowering, signal 0.65 (below the 0.8 "suspected" bar); detector 9/30 | Confirmed honestly as "not proven" |
| Pre-registered test: does your face react to good cards in the first second? | No (signal 0.17, 33% chance of luck) | — |

<p><img src="docs/images/v1-poker-intro.png" width="200"> <img src="docs/images/v1-poker-results.png" width="200"></p>

*The original poker version: the start screen, and the "rap sheet" for the built-in demo player (a made-up player with a planted tell).*

<p><img src="docs/images/compare-poker-hand.png" width="560"></p>

*A hand in the original version: peek at the cards (here 10♣ 4♥, junk), then the cards flip and you bluff, "I've got a monster!" Later the line became "I fold!", so the lie is folding a great hand.*

<p><img src="docs/images/v2-poker-hand.png" width="200"> <img src="docs/images/v2-poker-yell.png" width="200"></p>

*Today's poker mode: A♣ K♣, then "I fold!", with the line shown where the cards were.*

<p><img src="docs/images/compare-eye-level.png" width="520"> <img src="docs/images/chart-hands.png" width="360"></p>

*Left: the eye-level fix. Right: how many hands a moderate tell needs (simulated).*

**Lesson.** Bluffing at a phone with nothing at stake barely shows on the face. This matches the research: people spot lies about 54% of the time, barely above a coin flip.

### 2. Research: what faces actually give away

Three research passes (the science of facial reactions, what the iPhone can measure, existing face-reaction games) found:
- **Strong signals:** smiles, disgust and startle reflexes. **Weak:** surprise and fear faces (only 5–25% of surprised people show it).
- **Measurable on the phone:** expressions, gaze (good for left vs right, about 3° accuracy), head movement and blinks. Heart rate from the camera is unreliable under flashing screens, and pupil size is not available at all.
- **Always compare a person to themselves.** How expressive people are varies a lot between individuals.
- **People share fun verdicts and their own reaction clips, not numbers.** Keep it playful, never "emotion detection".

### 3. The interrogation game

**Idea.** Raise the stakes and make it a game: a cartoon cop questions you about a secret item, and a calibration round teaches him your lying face first.

**How the cop thinks** (`web/interrogation.js`): he keeps odds for each of the 12 items and updates them after every answer, trusting each answer by how truthful your face looked. He picks the question that narrows the items down fastest. He judges each answer against *your recent normal* (faces drift over a game), learns how often you lie, re-asks doubtful answers, and after "I believe you" watches for a relief smirk or a burst of blinking. Tuning was done on simulated players, then corrected with real games.

<p><img src="docs/images/v3-warmup-note.png" width="200"> <img src="docs/images/v3-liar-cat.png" width="200"> <img src="docs/images/v3-pick-cards.png" width="200"> <img src="docs/images/v3-report.png" width="200"></p>

*The first interrogation version (commit `577fad4`): per-question TRUTH/LIE notes in the warm-up, a "LIAR!" squirting Mr. Whiskers, the 12 court cards, and the first evidence report. All of these were later changed (see below). The very first card and cat drawings, which looked unfinished, were replaced before they were ever committed, so no picture of them survives. Since then every stage is kept here.*

### 4. Playtesting with real game logs

The app keeps a numbers-only game log on the phone, copied to a Mac after each game. Each finding below came from real games, and each fix was checked by **replaying those real games** through the new cop.

<p><img src="docs/images/chart-playtests.png" width="760"></p>

*Ten real playtests by the owner, labelled with what changed before each one. Wrong "LIAR!" calls fell to 0–1 a game once the 0.6 bar and the face veto were in (games 5–10). The share of lies caught depends a lot on how the player played that game.*

| What the log showed | Evidence | Change | Effect |
|---|---|---|---|
| He was too easy to beat | Caught 7 of 18 lies | — | — |
| Your face drifts over a game | "Whole face busier" crept from 0.5 → 1.0 → 1.5 on every answer, true or not | Judge each answer against your last 8 answers | Next game: **15 of 21 lies caught, 0 wrong calls** |
| Warm-up lies were slow, real lies weren't | Warm-up lies 1.7–3.1 s vs truths 1.0–2.0 s; by round 3, lies 0.8–1.0 s | Hesitation is learned from real rounds only | |
| He assumed a 35% lie rate; the player lied 87% | 8 of 8, then 7 of 8 lies | Learns each player's lie rate, latest round weighted most | |
| A question was ambiguous | "Is it a man?" for a Jack, answered wrongly with a TRUTH note | Reworded; later, all questions made simple | |
| Wrong accusations came in chains | One undetected lie made later true answers look like lies (4 wrong calls) | Noise floors; logic alone can't call "LIAR!" when the face says "true" | Simulated false alarms −15% |
| He called "LIAR!" on coin flips | Replaying 3 real games | "LIAR!" bar 0.5 → **0.6**; he says *why*; suspicion shown without a call | Wrong calls **10 → 3**, lies caught 25 → 21 of 50 |
| He nagged ("I'm watching you" on 6 of 10 answers) | Suspicion at a fixed 45% while the player's lie rate was ~50% | Suspicion only when clearly above *your* usual | 1 of 30 in replay |
| You come clean when re-asked | Only 5 of 16 re-asked answers were lies (62% overall) | Learns each player's re-ask habit | |
| Calls right, item rarely named | 11 of 12 calls right, fruit named 0 of 3 | When naming the item, he trusts his own calls (after ≥2 catches in a round) | Replay: 0 → 1 of 3 named |
| Believed the opposite of everything | After a 5-of-8-lies round, he assumed 53% lies; the next round was honest | Assumed lie rate capped at 45% | |
| Practice was confusing, then too one-sided | Per-question "LIE · say NO" notes caused mix-ups; free practice gave 9 lies and 3 truths | Blocks: LIE ×3, TRUTH ×3, repeat (also cancels drift) | 12 of 12 followed |

<p><img src="docs/images/chart-liar-bar.png" width="420"></p>

**Design changes from playtesting:**
- **Cards → fruits.** Card questions confused people. Fruits use simple questions ("Is it red?", "Is it spiky?"), every fruit has a unique set of answers, and every pair differs on at least 2 questions.
- **Lie-based scoring.** He rarely named the item, so rounds are scored on lies caught versus lies that slipped by.
- **Removed: the "lineup" finale** ("Is it THIS card?"). It worked once (2× slower denial of the real card) but felt like being forced to confess.

<p><img src="docs/images/v4-lineup.png" width="200"> <img src="docs/images/v5-pick-fruits.png" width="200"> <img src="docs/images/v5-report.png" width="260"></p>

*The removed lineup finale; the 12 fruits that replaced the cards; the redesigned evidence report (stat tiles, one row per answer, a verdict chip such as Caught, Flip-flop, Missed or Wrong call).*
- **Removed: Mr. Whiskers** (a cartoon cat squirted on every "LIAR!"). Fun, but a distraction from the core.
- **Declined:** voice analysis and a countdown clock.

### 5. Is the Face ID sensor actually catching lies?

We checked all 169 answers with known truth from six real games:

| What the cop uses | Separates lies from truths |
|---|---|
| Face + timing alone (15 hand-picked measurements at the time) | **52%** (coin flip); varied 38–61% by game |
| Timing alone | 49% |
| Face + timing + logic (contradictions) | 67% |

<p><img src="docs/images/chart-sensor.png" width="640"></p>

**Lesson.** The sensor delivers plenty of data (about 100 snapshots × 59 values per answer), but the **hand-picked summaries weren't capturing the tell**. Almost all catches came from logic. Simulations kept assuming faces behave tidily; real data showed they don't. From here on, **real data decides**.

### 6. Going heavy on the sensor: searching the raw data

**Change.** Every answer's full sensor stream (all 51 face values, head position and phone twist, 60 times a second, from before the question to after the answer) is saved with its truth label, one file per game on the phone.

**Test** (`tools/raw_tells.py`): 293 candidate signals (each channel at four moments around the answer, plus timing and motion). A signal counts only if it separates lies from truths **the same way in two separate games**, compared against shuffled labels to see what luck produces.

**Results:**
- 30 signals agreed across both games, where luck gives ~1 (at most 17).
- Most were confounded: practice answers were mostly truths and round answers mostly lies, and the two phases differ anyway. Checked **within practice only** and **within rounds only**, one group survived everywhere: **the "mouth freeze"**. In the first 0.6 s after the question, the upper lip, dimples, nose and lower lip go still before a lie.
- As one score it separates the owner's lies **67–74%** per game. It's now one of the cop's measurements.

<p><img src="docs/images/chart-raw-search.png" width="420"></p>

### 7. A personal lie model for each player

**Idea.** A small model per player, trained on that player's own labelled answers, that gets better every game.

**How** (`web/learner.js`):
- Each answer becomes 235 numbers from the raw stream.
- A regularised logistic-regression model (about 700 numbers, ~10 KB) trains on the phone in well under a second.
- Profiles persist per player between games, along with the cop's learned habits.

**The honesty check:** at the end of each game, the model trained on *earlier* games scores *this* game. That's one point on the learning curve in the notebook. The model only gets a say in "LIAR!" calls once it has read **3 new games** well. Fewer games aren't enough, because a model trained on shuffled labels can reach ~70% by luck with only two games.

**Tests:**

| Test | Result |
|---|---|
| Simulated frame streams with a planted mouth-freeze tell, 4 games | Reads unseen games 77–92%, earns full trust |
| Same, no tell | 50–63% (no invented tell), trust ≈ 0 |
| Training speed, 160 answers × 235 measurements | 46 ms on a Mac |
| Owner's 2 recorded games: train on one, test on the other | **71% and 73%**: encouraging, not yet proven |

<p><img src="docs/images/v5-case-notebook.png" width="260"></p>

*End of a game with Snoop's notebook. This screenshot comes from a test run on top of the owner's real profile: games 1–2 are the owner's recorded games (game 2's 71% is real), and the last bar is the simulated test game.*

---

## Where it stands

- **Working well:** the "LIAR!" calls (about 90% right in recent real games), honest scoring and a fair reveal. Your tells are logged game after game.
- **The open question** this build is designed to answer: does the personal Face ID model keep reading *new* games better than chance as games accumulate? The notebook curve shows it per player.
- **Known limit:** against a player who lies on about half their answers, naming the item stays rare (simulations: 6–16% whatever we tune). Half-lies carry almost no information about the item, so the game scores lies instead.

---

## How it learns

In plain terms: Snoop keeps a scorecard on each player. Every answer whose truth he knows becomes a worked example ("here's what this player's face, head and hand did, and it *was* a lie"). From those he learns how much each measurement tips the odds towards a lie, and uses that to judge new answers. Three parts learn; two parts are plain reasoning.

**1. The personal model** (`web/learner.js`), the machine-learning part.

| Step | What happens |
|---|---|
| Labels | Practice answers are labelled at once (the fruit is visible); round answers when the player reveals their fruit |
| Inputs (235 numbers per answer) | 58 sensor channels (51 face values, 6 head-pose values, phone twist) × 4 moments: the first 0.6 s after the question, while thinking, around the tap (−0.2 s to +0.3 s), and the biggest change. Each is relative to the face just before the question. Plus answer time and overall face and head motion |
| Preparation | Standardised against the player's own data, capped at ±3 standard deviations; missing values count as average |
| Model | **Logistic regression with L2 regularisation** (λ = 1.0), class-balanced so "he usually lies" can't be learned as a shortcut. Batch gradient descent, 600 steps, learning rate 0.1, on the phone. Size: ~700 numbers (~10 KB) |
| Why this model | Each game gives ~40 examples. A neural network would need thousands from one person; logistic regression copes with tens to hundreds, resists flukes, and its weights show what it relies on |
| Memory | Up to 640 examples per player (~16 games) in their profile on the phone |

**2. The honesty check: is it actually learning?**
- **Forward test each game:** at the end of a game, the model trained *only on earlier games* scores this game. That number is the bar in Snoop's notebook, and the bars form the learning curve.
- **What the score means:** take one of the player's lies and one of their truths at random; how often does the model rate the lie as more suspicious? 50% is a coin flip, 100% is perfect. Statisticians call this the AUC.
- **When it gets a say:** only after **3** scored games. Its trust ramps from 0 at an average of 58% to full at 72%, weighting recent games more. With only 2 games, a model trained on shuffled labels can reach ~70% by luck, which is why it needs 3.
- **How its vote is used:** added to the cop's own face reading in proportion to that trust (summed on the log-odds scale). Its opinion is capped at 15–85%, so it can never decide a call on its own.

**3. The cop's ongoing learning** (`web/interrogation.js`), every game:

| What | How |
|---|---|
| Tell score per measurement (16 summaries, including the mouth freeze) | Lie-vs-truth gap in units of normal wobble, shrunk towards a starting guess (8 imaginary examples' worth), capped at 1.5, with a noise floor per measurement. Starting guesses: hesitation +0.6, mouth freeze −0.3, others 0 |
| Recent normal | Each answer is compared with the median of the player's last 8 answers (faces drift during a game) |
| Lie rate | Starts at 35%; each revealed round updates it, the latest round counting most (each older round half as much). **Capped at 45%** so answers always count as some evidence |
| Re-ask habit | How often the player lies when asked again, shrunk towards their usual rate |
| His own track record | How often his calls are right, and how often believed answers were lies |

**Plain reasoning, not learning:**
- **Which fruit:** Bayes' rule. He keeps odds for each of the 12 fruits and updates them after every answer, trusting each answer by its face reading. Once he has caught the player at least twice in a round, his own "LIAR!" calls also count as evidence.
- **Which question:** the one with the most information gain (the answer that would narrow the fruits down most), with a re-ask after questions 4 and 6 if an earlier answer is at least 30% suspect.
- **When to call "LIAR!":** combined chance ≥ 60%, and the face reading alone ≥ 35%, so logic can't accuse a face that looks honest. "Suspicious" (no call) when clearly above the player's usual.

All of these settings were chosen by replaying real game logs; the simulated players only check that nothing breaks.

---

## How to test

```bash
node tests/analysis.test.mjs        # poker statistics: planted tell found, no tell not flagged
node tests/interrogation.test.mjs   # the cop vs simulated players (see the scenarios below)
node tests/learner.test.mjs         # the personal model: finds real tells, doesn't invent them, is fast
```

**Simulated players** in `tests/interrogation.test.mjs`. They're a safety check, not a prediction; real logs decide:
- an honest player, who should be caught almost always and rarely accused
- a poker face lying 40% of the time, who should usually escape
- tells in the face (lip press), the relief smirk and hand fidget, which should be caught more and called more accurately
- "like the real game": a drifting face, slow practice lies, lying 60%
- a constant liar (90%), who should be caught most of the time
- the practice plan: 6 lies and 6 truths in alternating blocks, each mixing yes- and no-answers, never the same question twice in a row

**Real-data tools** (copy files off the phone first, see CLAUDE.md):

```bash
python3 tools/raw_tells.py game-A.jsonl game-B.jsonl   # which raw signals hold up across games
node tools/learning_curve.mjs game-*.jsonl             # personal model trained on some games, tested on others
python3 tools/make_charts.py                           # redraws the charts in docs/images/
```

**Keeping the record.** Every experiment adds its numbers and a picture here: screenshots of each stage in `docs/images/` (`v1-` the original poker version → `v5-` today) and charts of the results (`chart-*`).

---

## Repo layout

```
web/                 the game (static site, also bundled into the iPhone app)
  index.html, styles.css
  app.js             screens, sensor bridge, game flow, profiles, notebook
  interrogation.js   the cop's brain: questions, beliefs, calls, scoring (no DOM, testable in Node)
  learner.js         the personal lie model: raw-stream features, training, honesty check
  analysis.js        bluff-poker statistics
  art.js             the 12 fruit tiles (SVG)
ios/TellMapper/      the iPhone app: ARKit Face ID sensor, web view, game log, raw recordings, profiles
tests/               automated tests (above)
tools/               analysis of real recordings and the charts (above)
docs/images/         screenshots of every stage and charts of the results
project.yml          Xcode project definition (XcodeGen)
vercel.json          serves web/ as a static site
```

**Build and run on an iPhone:** see [CLAUDE.md](CLAUDE.md). **Website:** import the repo on Vercel; `vercel.json` serves `web/` with no build step.
