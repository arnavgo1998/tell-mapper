// Tell Mapper — the per-player lie learner.
//
// A small model, one per player, trained only on that player's answers whose truth is known
// (practice answers straight away, round answers once the fruit is revealed). Each answer is
// summarised from the raw sensor stream — all 51 face values, head pose and phone twist —
// at four moments, relative to the face just before the question:
//   early  (first 0.6 s after the question), think (0.6 s until the answer),
//   answer (around the tap), peak (biggest change while answering)
// plus answer time and overall movement. The model is regularised logistic regression,
// trained on the phone in a fraction of a second. It only gets a say in the game once it
// reliably reads the player's OTHER games (leave-one-game-out), so a half-trained model can
// never make the cop worse. No DOM in here, so it can be tested with plain Node.

import { BLEND_NAMES } from "./analysis.js";

const CHANNELS = 51 + 6 + 1;   // face values, head pose (x, y, z, yaw, pitch, roll), phone twist
const WINDOWS = ["early", "think", "answer", "peak"];
export const FEATURE_COUNT = CHANNELS * WINDOWS.length + 3;
export const EARLY_MS = 600;

const channelName = (c) => (c < 51 ? BLEND_NAMES[c] : c < 57 ? ["headX", "headY", "headZ", "yaw", "pitch", "roll"][c - 51] : "twist");
export const FEATURE_NAMES = [
  ...WINDOWS.flatMap((w) => Array.from({ length: CHANNELS }, (_, c) => `${w}:${channelName(c)}`)),
  "latency", "motion:face", "motion:head",
];

const vec = (f) => [...f.b, ...(f.pose || [NaN, NaN, NaN, NaN, NaN, NaN]), f.rot ?? NaN];

// One answer → a fixed-length list of numbers (NaN where a window had too few frames).
// frames: [{t (ms), b: [51], pose: [6] | null, rot: number | null}] from the question onwards;
// pre: the frames just before the question (the baseline).
export function featureVector(pre, frames, latencyMs) {
  const out = new Float64Array(FEATURE_COUNT).fill(NaN);
  if (!frames || frames.length < 3) { out[FEATURE_COUNT - 3] = Math.log(Math.max(150, latencyMs) / 1000); return out; }
  const t0 = frames[0].t;
  const rows = frames.map((f) => ({ t: f.t - t0, v: vec(f) }));
  const baseRows = (pre && pre.length >= 5 ? pre : frames.slice(0, 5)).map(vec);
  const base = new Array(CHANNELS).fill(0).map((_, c) => {
    let s = 0, n = 0;
    for (const r of baseRows) if (Number.isFinite(r[c])) { s += r[c]; n++; }
    return n ? s / n : NaN;
  });
  const windowMean = (lo, hi, slot) => {
    const sel = rows.filter((r) => r.t >= lo && r.t < hi);
    if (sel.length < 3) return;
    for (let c = 0; c < CHANNELS; c++) {
      let s = 0, n = 0;
      for (const r of sel) if (Number.isFinite(r.v[c])) { s += r.v[c]; n++; }
      if (n) out[slot * CHANNELS + c] = s / n - base[c];
    }
  };
  windowMean(0, EARLY_MS, 0);
  windowMean(EARLY_MS, Math.max(latencyMs, EARLY_MS + 1), 1);
  windowMean(latencyMs - 200, latencyMs + 300, 2);
  for (let c = 0; c < CHANNELS; c++) {
    let m = -Infinity;
    for (const r of rows) if (Number.isFinite(r.v[c])) m = Math.max(m, r.v[c]);
    if (m > -Infinity) out[3 * CHANNELS + c] = m - base[c];
  }
  out[FEATURE_COUNT - 3] = Math.log(Math.max(150, latencyMs) / 1000);
  let face = 0, head = 0;
  for (let i = 1; i < rows.length; i++) {
    for (let c = 0; c < 51; c++) face += Math.abs(rows[i].v[c] - rows[i - 1].v[c]);
    for (let c = 51; c < 57; c++) if (Number.isFinite(rows[i].v[c])) head += Math.abs(rows[i].v[c] - rows[i - 1].v[c]);
  }
  out[FEATURE_COUNT - 2] = face / (rows.length - 1);
  out[FEATURE_COUNT - 1] = head / (rows.length - 1);
  return out;
}

// ---------------------------------------------------------------- the model
// examples: [{x: number[] (FEATURE_COUNT), lie: 0 | 1}]
export function trainModel(examples, { lambda = 1.0, iters = 600, lr = 0.1 } = {}) {
  const n = examples.length, F = FEATURE_COUNT;
  const lies = examples.filter((e) => e.lie).length;
  if (n < 10 || lies < 3 || n - lies < 3) return null;
  // Standardise each feature on the training examples; missing → average (0 after scaling).
  const mu = new Float64Array(F), sd = new Float64Array(F);
  for (let j = 0; j < F; j++) {
    let s = 0, s2 = 0, k = 0;
    for (const e of examples) { const v = e.x[j]; if (Number.isFinite(v)) { s += v; s2 += v * v; k++; } }
    mu[j] = k ? s / k : 0;
    const v = k > 1 ? s2 / k - mu[j] * mu[j] : 0;
    sd[j] = v > 1e-12 ? Math.sqrt(v) : 1;
  }
  const X = examples.map((e) => scale(e.x, mu, sd));
  const y = examples.map((e) => (e.lie ? 1 : 0));
  // Class balance: many players lie far more than they tell the truth (or vice versa).
  const wPos = 0.5 / (lies / n), wNeg = 0.5 / (1 - lies / n);
  const w = new Float64Array(F);
  let b = 0;
  for (let it = 0; it < iters; it++) {
    const g = new Float64Array(F);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      let z = b;
      const xi = X[i];
      for (let j = 0; j < F; j++) z += w[j] * xi[j];
      const p = 1 / (1 + Math.exp(-z));
      const err = (p - y[i]) * (y[i] ? wPos : wNeg);
      for (let j = 0; j < F; j++) g[j] += err * xi[j];
      gb += err;
    }
    for (let j = 0; j < F; j++) w[j] -= lr * (g[j] / n + lambda * w[j]);
    b -= lr * (gb / n);
  }
  return { mu: Array.from(mu), sd: Array.from(sd), w: Array.from(w), b };
}

function scale(x, mu, sd) {
  const out = new Float64Array(FEATURE_COUNT);
  for (let j = 0; j < FEATURE_COUNT; j++) {
    const v = x[j];
    out[j] = Number.isFinite(v) ? Math.max(-3, Math.min(3, (v - mu[j]) / sd[j])) : 0;
  }
  return out;
}

// Chance this answer is a lie, according to the model (0..1).
export function predict(model, x) {
  if (!model) return 0.5;
  const s = scale(x, model.mu, model.sd);
  let z = model.b;
  for (let j = 0; j < FEATURE_COUNT; j++) z += model.w[j] * s[j];
  return 1 / (1 + Math.exp(-z));
}

// The measurements the model leans on most, for display.
export function topSignals(model, k = 3) {
  if (!model) return [];
  return model.w.map((w, j) => [w, j]).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, k)
    .map(([w, j]) => ({ name: FEATURE_NAMES[j], up: w > 0 }));
}

export function auc(scores, labels) {
  const pos = [], neg = [];
  scores.forEach((s, i) => (labels[i] ? pos : neg).push(s));
  if (!pos.length || !neg.length) return NaN;
  let w = 0;
  for (const p of pos) for (const q of neg) w += p > q ? 1 : p === q ? 0.5 : 0;
  return w / (pos.length * neg.length);
}

// ---------------------------------------------------------------- the honesty check
// For each game, train on all the OTHER games and score this one. Returns per-game results
// in order, so the notebook can show a learning curve: result k = how well he read game k
// using only what he learned from the other games.
export function leaveOneGameOut(examples) {
  const games = [...new Set(examples.map((e) => e.game))];
  return games.map((g) => {
    const train = examples.filter((e) => e.game !== g), test = examples.filter((e) => e.game === g);
    const model = trainModel(train);
    const a = model ? auc(test.map((e) => predict(model, e.x)), test.map((e) => e.lie)) : NaN;
    return { game: g, auc: a, trainedOn: train.length };
  });
}

// How much say the model gets (0 = none, 1 = full), from its track record on games it didn't
// learn from. Needs MIN_GAMES past games (with 2, a model trained on shuffled labels can reach
// ~70% by luck); ramps up from TRUST_FROM to TRUST_FULL accuracy.
export const MIN_GAMES = 3;
export const TRUST_FROM = 0.58;
export const TRUST_FULL = 0.72;
export function reliability(heldOut) {
  const scored = heldOut.filter((h) => Number.isFinite(h.auc));
  if (scored.length < MIN_GAMES) return 0;   // with fewer games, luck alone can look this good
  // weight recent games more: they reflect the most training data
  let s = 0, w = 0;
  scored.forEach((h, i) => { const wt = 1 + i; s += wt * h.auc; w += wt; });
  const a = s / w;
  return Math.max(0, Math.min(1, (a - TRUST_FROM) / (TRUST_FULL - TRUST_FROM)));
}

// Combine the cop's own face reading with the model, by how much the model has earned.
export function blend(pFace, pModel, rel) {
  if (!rel) return pFace;
  const lo = (p) => Math.log(p / (1 - p));
  const pm = Math.max(0.15, Math.min(0.85, pModel));
  const z = lo(Math.max(0.02, Math.min(0.98, pFace))) + rel * lo(pm);
  return Math.max(0.08, Math.min(0.92, 1 / (1 + Math.exp(-z))));
}
