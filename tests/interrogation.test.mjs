// Checks the cop's brain with simulated players.  Run: node tests/interrogation.test.mjs
//
// The simulated players include what a real game showed (Dec 2026 log): faces drift over a
// game, players get faster with practice, warm-up lies are slow only because you have to
// flip the answer, and some players lie on almost every answer.
import assert from "node:assert/strict";
import {
  DECK, ANSWER_FEATURES, calibrationPlan, CopMemory, Round, lineupQuestion,
} from "../web/interrogation.js";

let seed = 11;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// 1. Warm-up is balanced: half lies, and lies are split across yes- and no-answers.
for (const card of DECK) {
  const plan = calibrationPlan(card, 12, rand);
  assert.equal(plan.length, 12);
  assert.equal(plan.filter((p) => p.order === "lie").length, 6);
  const lieOnYes = plan.filter((p) => p.order === "lie" && p.q.test(card)).length;
  assert.equal(lieOnYes, 3, `lies split across yes/no for ${card.id}`);
}
// …and never the same question twice in a row (checked over many shuffles).
for (let t = 0; t < 500; t++) {
  const plan = calibrationPlan(DECK[t % DECK.length], 12, rand);
  for (let i = 1; i < plan.length; i++) assert.notEqual(plan[i].q.id, plan[i - 1].q.id, "no back-to-back repeats");
}

// A simulated player. Every measurement is noise (in units of normal wobble) except:
//  - `tell` shifts by `d` when lying (it may be a relief-window measurement like smileAfter);
//  - `drift`: the "busier face" reading creeps up and answers get faster over the game;
//  - `warmupFlip`: ordered lies in the warm-up are slow, because you must flip the answer.
const POST = ANSWER_FEATURES.filter((x) => x.post).map((x) => x.key);
function player({ tell = null, d = 0, drift = false, warmupFlip = false } = {}) {
  let t = 0;
  return (lie, warm) => {
    const main = {}, post = {};
    for (const x of ANSWER_FEATURES) (x.post ? post : main)[x.key] = gauss() + (lie && x.key === tell ? d : 0);
    if (drift) { main.energy += 0.05 * t; main.latency -= 0.03 * t; }
    if (warm && lie && warmupFlip) main.latency += 1.2;
    t++;
    return { main, post };
  };
}

// One game through the same code the app runs (CopMemory + Round).
function playGame(face, lieChance, rounds = 3, lineup = true) {
  const sample = DECK[Math.floor(rand() * DECK.length)];
  const mem = new CopMemory();
  // The warm-up has a relief window too (the pause after the cop's "Noted.").
  mem.learnWarmup(calibrationPlan(sample, 12, rand).map(({ order }) => { const f = face(order === "lie", true); return { f: { ...f.main, ...f.post }, lie: order === "lie" ? 1 : 0 }; }));
  const out = { won: 0, calls: 0, falseCalls: 0, lies: 0, caught: 0, flips: 0, late: 0, reasks: 0 };
  for (let r = 0; r < rounds; r++) {
    const secret = Math.floor(rand() * DECK.length);
    const round = new Round(mem);
    while (!round.done) {
      const { q, reaskOf } = round.next(rand);
      // On a re-ask, a liar decides afresh, so sometimes flips (that's what gets them caught).
      const lie = rand() < lieChance;
      const ans = lie ? !q.test(DECK[secret]) : q.test(DECK[secret]);
      const f = face(lie, false);
      const e = round.hear(q, ans, f.main, reaskOf);
      if (reaskOf != null) out.reasks++;
      if (!e.called && round.after(e, f.post)) out.late++;
    }
    // The lineup: "Is it THIS card?" for his top suspects; the player says NO every time.
    if (lineup) for (const idx of round.lineupCards()) {
      const lie = idx === secret;
      const f = face(lie, false);
      const e = round.hear(lineupQuestion(DECK[idx]), false, f.main, null);
      round.after(e, f.post);
    }
    const res = round.reveal(secret);
    out.won += res.busted;
    out.lies += res.lies; out.caught += res.caught; out.falseCalls += res.falseCalls;
    out.calls += round.log.filter((e) => e.called).length;
    out.flips += round.log.filter((e) => e.flip).length;
  }
  return out;
}

function tally(label, makeFace, lieChance, games = 200, lineup = true) {
  const t = { won: 0, calls: 0, falseCalls: 0, lies: 0, caught: 0, flips: 0, late: 0, reasks: 0, rounds: 0 };
  for (let g = 0; g < games; g++) {
    const o = playGame(makeFace(), lieChance, 3, lineup);
    for (const k of Object.keys(o)) t[k] += o[k];
    t.rounds += 3;
  }
  const r = {
    winRate: t.won / t.rounds,
    catchRate: t.lies ? t.caught / t.lies : 0,
    falsePerRound: t.falseCalls / t.rounds,
    precision: t.calls ? (t.calls - t.falseCalls) / t.calls : 0,
    callsPerRound: t.calls / t.rounds,
  };
  const pc = (x) => `${Math.round(100 * x)}%`.padStart(4);
  console.log(`${label.padEnd(40)} cop wins ${pc(r.winRate)} · lies caught ${pc(r.catchRate)} · false calls/round ${r.falsePerRound.toFixed(2)} · sprays/round ${r.callsPerRound.toFixed(1)} · re-asks/round ${(t.reasks / t.rounds).toFixed(1)} · flip-flops/round ${(t.flips / t.rounds).toFixed(1)} · "you smirked"/round ${(t.late / t.rounds).toFixed(2)}`);
  return r;
}

const R = {
  honest: tally("honest player", () => player(), 0),
  poker: tally("poker face, lies 40%", () => player(), 0.4),
  lips: tally("lip press when lying (d=1.5)", () => player({ tell: "mouthPress", d: 1.5 }), 0.4),
  smirk: tally("smirks when believed (d=1.5)", () => player({ tell: "smileAfter", d: 1.5 }), 0.4),
  fidget: tally("hand fidgets when lying (d=1.5)", () => player({ tell: "fidget", d: 1.5 }), 0.4),
  real: tally("like the real game: drift, slow warm-up", () => player({ tell: "browDown", d: 0.8, drift: true, warmupFlip: true }), 0.6),
  liar90: tally("lies 90%, poker face", () => player(), 0.9),
};

// The lineup must never make the cop worse. (Its real benefit — people react more to seeing
// their actual card — isn't in these simulated players, so judge that from real game logs.)
const noLineup = {
  poker: tally("  (no lineup) poker face, lies 40%", () => player(), 0.4, 200, false),
  lips: tally("  (no lineup) lip press when lying (d=1.5)", () => player({ tell: "mouthPress", d: 1.5 }), 0.4, 200, false),
};
assert.ok(R.lips.winRate >= noLineup.lips.winRate - 0.03, "lineup doesn't hurt against a leaky player");
assert.ok(R.poker.winRate >= noLineup.poker.winRate - 0.05, "lineup doesn't hurt against a poker face");

// 2. An honest player is caught nearly always, and rarely accused.
assert.ok(R.honest.winRate > 0.9, "cop finds an honest player's card");
assert.ok(R.honest.falsePerRound < 0.5, "few false alarms on an honest player");
// 3. A poker face usually escapes. Any real tell (face, relief smirk or fidget) gets you caught
//    more: the cop names your card more often and his "LIAR!" calls are more often right.
assert.ok(R.poker.winRate < 0.5, "a poker face usually escapes");
for (const k of ["lips", "smirk", "fidget"]) {
  assert.ok(R[k].winRate > R.poker.winRate + 0.08, `${k} tell: cop names the card more often`);
  assert.ok(R[k].precision > R.poker.precision, `${k} tell: LIAR! calls are more often right`);
}
// 4. Lying about everything doesn't work.
assert.ok(R.liar90.catchRate > 0.6, "a constant liar gets caught most of the time");
console.log("ok");
