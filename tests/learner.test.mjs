// Checks the per-player lie learner on simulated frame streams.  Run: node tests/learner.test.mjs
import assert from "node:assert/strict";
import { BLEND_NAMES } from "../web/analysis.js";
import { featureVector, trainModel, predict, leaveOneGameOut, reliability, blend, FEATURE_COUNT, auc } from "../web/learner.js";

let seed = 5;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const LIP = BLEND_NAMES.indexOf("mouthUpperUpLeft");

// One simulated answer at 60 frames/s. With `tell`, the upper lip stays still for the first
// 0.6 s before a lie (like the real "mouth freeze"), by `d` × its normal wobble.
function answer(lie, tell, d) {
  const latency = 900 + rand() * 900;
  const rest = BLEND_NAMES.map(() => 0.05 + rand() * 0.05);
  const frame = (t, early) => ({
    t, rot: 0.02 + Math.abs(gauss()) * 0.01, pose: [gauss() * 0.2, gauss() * 0.2, -40 + gauss() * 0.2, gauss(), gauss(), gauss()],
    b: rest.map((v, k) => Math.max(0, v + gauss() * 0.02 + (k === LIP && early ? (tell && lie ? -d : 0) * 0.02 + 0.03 : 0))),
  });
  const pre = Array.from({ length: 30 }, (_, i) => frame(-500 + i * 16.7, false));
  const frames = [];
  for (let t = 0; t < latency + 300; t += 16.7) frames.push(frame(t, t < 600));
  return { x: featureVector(pre, frames, latency), lie: lie ? 1 : 0 };
}
function games(nGames, tell, d = 1.5) {
  const out = [];
  for (let g = 0; g < nGames; g++) for (let i = 0; i < 40; i++) out.push({ ...answer(rand() < 0.5, tell, d), game: `g${g}` });
  return out;
}

// 1. Features are a fixed-length list.
const one = answer(true, false, 0);
assert.equal(one.x.length, FEATURE_COUNT);

// 2. With a real tell, the model reads games it never trained on; the honesty check trusts it.
const withTell = games(4, true);
const held = leaveOneGameOut(withTell);
const meanTell = held.reduce((s, h) => s + h.auc, 0) / held.length;
console.log(`planted tell: reads unseen games ${held.map((h) => Math.round(100 * h.auc) + "%").join(", ")} · trust ${reliability(held).toFixed(2)}`);
assert.ok(meanTell > 0.7, "finds a real tell in unseen games");
assert.ok(reliability(held) > 0.3, "earns trust when it works");

// 3. With no tell, it doesn't invent one, and gets no say.
const noTell = games(4, false);
const heldNo = leaveOneGameOut(noTell);
const meanNo = heldNo.reduce((s, h) => s + h.auc, 0) / heldNo.length;
console.log(`no tell:      reads unseen games ${heldNo.map((h) => Math.round(100 * h.auc) + "%").join(", ")} · trust ${reliability(heldNo).toFixed(2)}`);
assert.ok(meanNo < 0.62, "doesn't invent a tell");
assert.ok(reliability(heldNo) < 0.3, "gets little or no say without a tell");

// 4. Too little data: no model, no say.
assert.equal(trainModel(withTell.slice(0, 6)), null);
assert.equal(reliability(leaveOneGameOut(withTell.filter((e) => e.game === "g0"))), 0);

// 5. Blending never overrides the cop when the model has no say, and stays in bounds.
assert.equal(blend(0.3, 0.9, 0), 0.3);
const b = blend(0.3, 0.9, 1);
assert.ok(b > 0.3 && b <= 0.92, "a trusted model pulls the reading towards its view");

// 6. Fast enough for the phone: a model on 4 games of answers.
const t0 = performance.now();
const m = trainModel(withTell);
const ms = performance.now() - t0;
console.log(`training on ${withTell.length} answers × ${FEATURE_COUNT} measurements: ${ms.toFixed(0)} ms`);
assert.ok(ms < 3000, "trains quickly");
assert.ok(auc(withTell.map((e) => predict(m, e.x)), withTell.map((e) => e.lie)) > 0.7);
console.log("ok");
