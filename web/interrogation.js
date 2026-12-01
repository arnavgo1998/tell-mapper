// Tell Mapper — "Interrogation" mode: the cop's brain.
//
// You secretly pick one of 12 fruits. The cop asks yes/no questions and may decide you
// lied. He combines two clues:
//   1. your face and timing, compared with a practice round where we KNOW which answers were lies;
//   2. logic: an answer that contradicts what he already believes is suspicious.
// No DOM in here, so it can be tested with plain Node.

import { BLEND_NAMES } from "./analysis.js";
import { blend } from "./learner.js";

const IDX = Object.fromEntries(BLEND_NAMES.map((n, i) => [n, i]));

// ---------------------------------------------------------------- the fruit bowl and the questions
// Every question must have ONE obvious answer for every fruit, or the cop can't tell what was
// a lie (a fuzzy question once got an honest answer scored as a lie). So: colours as drawn,
// plus one obvious feature. Each fruit has a unique set of answers.
// (The list is called DECK for historical reasons: it used to be playing cards.)
export const DECK = [
  { id: "apple", name: "Apple", colour: "red" },
  { id: "strawberry", name: "Strawberry", colour: "red", seeds: true },
  { id: "cherries", name: "Cherries", colour: "red", pair: true },
  { id: "banana", name: "Banana", colour: "yellow", long: true },
  { id: "lemon", name: "Lemon", colour: "yellow", sour: true },
  { id: "pineapple", name: "Pineapple", colour: "yellow", spiky: true },
  { id: "pear", name: "Pear", colour: "green" },
  { id: "watermelon", name: "Watermelon", colour: "green", stripes: true },
  { id: "lime", name: "Lime", colour: "green", sour: true },
  { id: "orange", name: "Orange", colour: "orange" },
  { id: "peach", name: "Peach", colour: "orange", fuzzy: true },
  { id: "grapes", name: "Grapes", colour: "purple" },
];

// Short, plain questions anyone can answer instantly: the colour, or one obvious thing.
export const QUESTIONS = [
  { id: "red", text: "Is it red?", test: (f) => f.colour === "red" },
  { id: "yellow", text: "Is it yellow?", test: (f) => f.colour === "yellow" },
  { id: "green", text: "Is it green?", test: (f) => f.colour === "green" },
  { id: "orangeColour", text: "Is it orange?", test: (f) => f.colour === "orange" },
  { id: "purple", text: "Is it purple?", test: (f) => f.colour === "purple" },
  { id: "sour", text: "Is it sour?", test: (f) => !!f.sour },
  { id: "long", text: "Is it long?", test: (f) => !!f.long },
  { id: "spiky", text: "Is it spiky?", test: (f) => !!f.spiky },
  { id: "stripes", text: "Does it have stripes?", test: (f) => !!f.stripes },
  { id: "fuzzy", text: "Is it fuzzy?", test: (f) => !!f.fuzzy },
  { id: "pair", text: "Does it come in a pair?", test: (f) => !!f.pair },
  { id: "seeds", text: "Are there seeds on the outside?", test: (f) => !!f.seeds },
];
export const questionById = (id) => QUESTIONS.find((q) => q.id === id);

// ---------------------------------------------------------------- practice plan
// The practice round in blocks: LIE on the next 3, TRUTH on the next 3, and so on (6 of each).
// Alternating blocks keep it easy to follow while stopping drift over time (getting faster,
// relaxing) from looking like a tell. Each block mixes yes- and no-answers, so lying never
// simply means "say NO".
export const PRACTICE_BLOCK = 3;
// Practice uses a fruit with at least two "yes" questions, so it isn't the same question on repeat.
export const PRACTICE_FRUITS = DECK.filter((f) => QUESTIONS.filter((q) => q.test(f)).length >= 2);
export function practicePlan(card, blocks = 4, rand = Math.random) {
  const shuffled = (a) => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const yes = shuffled(QUESTIONS.filter((q) => q.test(card)));
  const no = shuffled(QUESTIONS.filter((q) => !q.test(card)));
  let yi = 0, ni = 0;
  const startWithLie = rand() < 0.5;
  const items = [];
  for (let b = 0; b < blocks; b++) {
    const order = (b % 2 === 0) === startWithLie ? "lie" : "truth";
    // One question whose true answer is YES and two whose answer is NO, in random order.
    const kinds = shuffled(["yes", "no", "no"]);
    for (const k of kinds) {
      const q = k === "yes" ? yes[yi++ % yes.length] : no[ni++ % no.length];
      items.push({ q, order, block: b });
    }
  }
  // Never the same question twice in a row (swap within the block if needed).
  for (let i = 1; i < items.length; i++) {
    if (items[i].q.id !== items[i - 1].q.id) continue;
    const j = items.findIndex((x, k) => k > i && x.block === items[i].block && x.q.id !== items[i - 1].q.id);
    if (j > 0) [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// ---------------------------------------------------------------- per-answer measurements
// A dozen measurements per answer: few enough that 12 warm-up answers can say something.
// `lieDir` is what research expects when lying (+1 more, -1 less, 0 no expectation);
// only hesitation gets a head start, because it is the best-supported lie cue.
const pair = (b, name) => (b[IDX[name + "Left"]] + b[IDX[name + "Right"]]) / 2;
export const ANSWER_FEATURES = [
  { key: "latency", floor: 0.12, phrase: "You hesitate before answering", opposite: "You answer suspiciously fast", unit: "s", prior: 0.6 },
  { key: "blinks", floor: 0.25, phrase: "You blink more", opposite: "You stop blinking", unit: "/s" },
  { key: "browDown", floor: 0.03, phrase: "Your brows pull into a frown", opposite: "Your brows relax" },
  { key: "browInnerUp", floor: 0.03, phrase: "Your inner brows lift (worried look)", opposite: "Your brows go flat" },
  { key: "eyeSquint", floor: 0.02, phrase: "Your eyes narrow", opposite: "Your eyes open wider" },
  { key: "mouthPress", floor: 0.03, phrase: "You press your lips together", opposite: "Your lips loosen" },
  { key: "mouthRoll", floor: 0.03, phrase: "You tuck your lips in", opposite: "Your lips push out" },
  { key: "smile", floor: 0.03, phrase: "You crack a sneaky little smile", opposite: "Your smile disappears" },
  { key: "noseSneer", floor: 0.03, phrase: "Your nose wrinkles", opposite: "Your nose relaxes" },
  { key: "gazeOff", floor: 0.02, phrase: "Your eyes wander off", opposite: "You stare dead ahead" },
  { key: "headMove", floor: 1.5, phrase: "Your head moves more", opposite: "Your head goes still" },
  { key: "energy", floor: 0.04, phrase: "Your whole face gets busier", opposite: "Your face freezes" },
  // The first 0.6 s after the question: upper lip, dimples, nose and lower lip, compared with the
  // face just before it. Found in the owner's raw sensor data (Dec 2026): it goes still when
  // they are about to lie, in practice and real rounds, in both recorded games. Gentle prior.
  { key: "mouthFreeze", floor: 0.01, phrase: "Your mouth jumps into action", opposite: "Your mouth freezes for a split second", prior: -0.3 },
  // The phone's motion sensor: how much your hand wobbles while you answer (iPhone app only).
  { key: "fidget", floor: 0.03, phrase: "Your hand fidgets (the phone wobbles)", opposite: "Your hand goes dead still" },
  // Measured in the 1.3 s AFTER the cop says he believes you (only for believed answers).
  { key: "smileAfter", floor: 0.03, phrase: "You smirk when he believes you", opposite: "Your smile drops once he believes you", post: true },
  { key: "blinkRebound", floor: 0.3, phrase: "You blink a lot right after lying", opposite: "You blink less after answering", post: true },
];
export const featureInfo = (key) => ANSWER_FEATURES.find((f) => f.key === key);

const blinkRate = (frames) => {
  let blinks = 0, closed = false;
  for (const f of frames) {
    const e = (f.b[IDX.eyeBlinkLeft] + f.b[IDX.eyeBlinkRight]) / 2;
    if (!closed && e > 0.45) { blinks++; closed = true; } else if (closed && e < 0.3) closed = false;
  }
  const n = frames.length;
  return blinks / Math.max(0.3, n > 1 ? (frames[n - 1].t - frames[0].t) / 1000 : 0.3);
};
const smileOf = (b) => pair(b, "mouthSmile");

const FREEZE_GROUP = ["mouthUpperUpLeft", "mouthUpperUpRight", "mouthDimpleLeft", "mouthDimpleRight", "noseSneerLeft", "noseSneerRight", "mouthShrugLower"].map((n) => IDX[n]);
export const FREEZE_MS = 600;

export function answerFeatures(frames, latencyMs, base) {
  const out = { latency: Math.log(Math.max(150, latencyMs) / 1000) };
  // Mouth freeze: movement of the mouth/nose group in the first FREEZE_MS after the question,
  // relative to the face just before it (base). Lower = stiller.
  if (base && frames.length >= 5) {
    const early = frames.filter((f) => f.t - frames[0].t < FREEZE_MS);
    if (early.length >= 3) {
      let s = 0;
      for (const f of early) for (const k of FREEZE_GROUP) s += f.b[k] - base[k];
      out.mouthFreeze = s / (early.length * FREEZE_GROUP.length);
    }
  }
  const rots = frames.map((f) => f.rot).filter((v) => v != null && Number.isFinite(v));
  if (rots.length >= 5) out.fidget = rots.reduce((s, v) => s + v, 0) / rots.length;
  const n = frames.length;
  if (n < 5) return out; // face lost: timing (and fidget) only
  const smooth = (get) => {
    let peak = 0, sum = 0;
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - 1), hi = Math.min(n - 1, i + 1);
      let w = 0;
      for (let j = lo; j <= hi; j++) w += get(frames[j].b);
      peak = Math.max(peak, w / (hi - lo + 1));
      sum += get(frames[i].b);
    }
    return { peak, mean: sum / n };
  };
  out.browDown = smooth((b) => pair(b, "browDown")).peak;
  out.browInnerUp = smooth((b) => b[IDX.browInnerUp]).peak;
  out.eyeSquint = smooth((b) => pair(b, "eyeSquint")).mean;
  out.mouthPress = smooth((b) => pair(b, "mouthPress")).peak;
  out.mouthRoll = smooth((b) => (b[IDX.mouthRollLower] + b[IDX.mouthRollUpper]) / 2).peak;
  out.smile = smooth((b) => pair(b, "mouthSmile")).peak;
  out.noseSneer = smooth((b) => pair(b, "noseSneer")).peak;

  const dur = Math.max(0.3, (frames[n - 1].t - frames[0].t) / 1000);
  let blinks = 0, closed = false, gaze = 0, move = 0, energy = 0;
  for (let i = 0; i < n; i++) {
    const b = frames[i].b;
    const e = (b[IDX.eyeBlinkLeft] + b[IDX.eyeBlinkRight]) / 2;
    if (!closed && e > 0.45) { blinks++; closed = true; } else if (closed && e < 0.3) closed = false;
    const h = (b[IDX.eyeLookOutLeft] + b[IDX.eyeLookInRight] - b[IDX.eyeLookInLeft] - b[IDX.eyeLookOutRight]) / 2;
    const v = (b[IDX.eyeLookUpLeft] + b[IDX.eyeLookUpRight] - b[IDX.eyeLookDownLeft] - b[IDX.eyeLookDownRight]) / 2;
    gaze += Math.hypot(h, v);
    if (i > 0 && frames[i].pose && frames[i - 1].pose) {
      const p = frames[i].pose, q = frames[i - 1].pose;
      move += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 10;
    }
    if (base) for (let k = 0; k < b.length; k++) energy += Math.abs(b[k] - base[k]);
  }
  out.blinks = blinks / dur;
  out.gazeOff = gaze / n;
  out.headMove = move / dur;
  if (base) out.energy = energy / n;
  return out;
}

// The relief window: your face in the moments after the cop says he believes you,
// compared with your face while you were answering.
export function afterFeatures(post, during) {
  if (post.length < 10 || during.length < 5) return null;
  let peak = 0;
  for (let i = 1; i < post.length - 1; i++) peak = Math.max(peak, (smileOf(post[i - 1].b) + smileOf(post[i].b) + smileOf(post[i + 1].b)) / 3);
  const meanDuring = during.reduce((s, f) => s + smileOf(f.b), 0) / during.length;
  return { smileAfter: peak - meanDuring, blinkRebound: blinkRate(post) - blinkRate(during) };
}

// ---------------------------------------------------------------- the lie detector
// Trained on answers whose truth is known. For each measurement it learns how far
// lies sit from truths in units of normal wobble (a signal, d), shrunk towards the
// research prior so 12 answers can't make it cocky. A new answer's score is the sum
// of signal × (how lie-like this value is), damped for the number of measurements.
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
const logit = (p) => Math.log(p / (1 - p));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// Samples may carry a weight `w` (default 1): the warm-up counts less once real rounds exist.
const wmean = (xs) => { let s = 0, w = 0; for (const [v, wt] of xs) { s += v * wt; w += wt; } return w ? s / w : 0; };
const wvarSum = (xs, m) => xs.reduce((s, [v, wt]) => s + wt * (v - m) ** 2, 0);
const wsum = (xs) => xs.reduce((s, [, wt]) => s + wt, 0);

// norm "keff": divide the score by sqrt(sum of (d / strongest d)^2), so measurements that
// tell us nothing don't dilute the ones that do. "k": divide by sqrt(number of measurements).
export function trainDetector(samples, { priorN = 8, lieRate = 0.35, maxD = 1.5, minD = 0.15, damp = true, norm = "k" } = {}) {
  const model = [];
  for (const f of ANSWER_FEATURES) {
    const lies = [], truths = [];
    for (const s of samples) {
      const v = s.f?.[f.key];
      if (v == null || !Number.isFinite(v)) continue;
      (s.lie ? lies : truths).push([v, s.w ?? 1]);
    }
    const all = [...lies, ...truths];
    if (all.length < 4) continue;
    const W1 = wsum(lies), W0 = wsum(truths), W = W1 + W0;
    const m1 = lies.length ? wmean(lies) : wmean(all), m0 = truths.length ? wmean(truths) : wmean(all);
    const mAll = wmean(all);
    const pooledVar = lies.length > 1 && truths.length > 1
      ? (wvarSum(lies, m1) + wvarSum(truths, m0)) / Math.max(W - 2, 1)
      : wvarSum(all, mAll) / Math.max(W - 1, 1);
    // Never trust a wobble smaller than the measurement's noise floor: a 0.01 smile change is not a tell.
    const sigma = Math.max(f.floor ?? 0, Math.sqrt(pooledVar) || Math.sqrt(wvarSum(all, mAll) / Math.max(W - 1, 1)) || 1e-6);
    const dObs = lies.length && truths.length ? (m1 - m0) / sigma : 0;
    const nEff = lies.length && truths.length ? (2 * W1 * W0) / W : 0;
    const prior = f.prior || 0;
    const d = Math.max(-maxD, Math.min(maxD, (nEff * dObs + priorN * prior) / (nEff + priorN)));
    model.push({ key: f.key, d, dObs, n1: lies.length, n0: truths.length, mid: (m1 + m0) / 2, sigma });
  }
  const used = model.filter((m) => Math.abs(m.d) >= minD);
  const dMax = Math.max(1e-9, ...used.map((m) => Math.abs(m.d)));
  return {
    model,
    // Chance this answer is a lie, from face and timing alone. Never fully sure.
    predict(f) {
      let s = 0, k = 0, keff = 0;
      for (const m of used) {
        const v = f?.[m.key];
        if (v == null || !Number.isFinite(v)) continue;
        const z = Math.max(-3, Math.min(3, (v - m.mid) / m.sigma));
        s += m.d * z; k++; keff += (m.d / dMax) ** 2;
      }
      const div = !damp ? 1 : norm === "keff" ? Math.sqrt(Math.max(1, keff)) : Math.sqrt(k);
      const p = sigmoid(logit(lieRate) + (k ? s / div : 0));
      return Math.max(0.08, Math.min(0.92, p));
    },
    // The measurement that pushed this answer hardest towards "lie", and which way it moved.
    explain(f) {
      let best = null, bestC = 0;
      for (const m of used) {
        const v = f?.[m.key];
        if (v == null || !Number.isFinite(v)) continue;
        const z = Math.max(-3, Math.min(3, (v - m.mid) / m.sigma));
        const c = m.d * z;
        if (c > bestC) { bestC = c; best = { key: m.key, up: z > 0 }; }
      }
      return best;
    },
    // Measurements ranked by how strongly they separated lies from truths (observed).
    tells() {
      return model
        .filter((m) => m.n1 >= 3 && m.n0 >= 3)
        .map((m) => { const f = featureInfo(m.key); return { ...m, ...f, says: m.dObs >= 0 ? f.phrase : f.opposite }; })
        .sort((a, b) => Math.abs(b.dObs) - Math.abs(a.dObs));
    },
  };
}

// ---------------------------------------------------------------- the cop's memory
// Lessons from a real game (Dec 2026 log): over a game your face drifts (the "busier face"
// reading crept from 0.5 to 1.5 on every answer, true or not) and you get faster with
// practice (lies went from 1.7–3 s in the warm-up to under 1 s by round 3). So every
// measurement is judged against YOUR RECENT NORMAL (median of your last 8 answers), the
// cop learns how often you lie from each reveal, and once real rounds exist the
// warm-up's instructed lies count half.
const RECENT = 8;
const median = (a) => { const b = a.slice().sort((x, y) => x - y); const n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : 0; };
function medians(rows) {
  const out = {};
  for (const f of ANSWER_FEATURES) {
    const vals = rows.map((r) => r?.[f.key]).filter((v) => v != null && Number.isFinite(v));
    if (vals.length) out[f.key] = median(vals);
  }
  return out;
}
const minus = (f, ref) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, ref[k] == null ? v : v - ref[k]]));

export class CopMemory {
  // warmupLatency false: the warm-up doesn't teach hesitation (reading a LIE note slows
  // you down in a way real lies don't), so timing is learned from real rounds only.
  // habits: what was learned about this player in earlier games (see habits()), if any.
  constructor({ priorLieRate = 0.35, priorWeight = 4, detector = {}, warmupLatency = true, habits = null } = {}) {
    this.detOpts = detector;
    this.warmupLatency = warmupLatency;
    this.savedHabits = habits;
    this.history = [];      // raw measurements of every answer so far, in order
    this.samples = [];      // answers whose truth we know, as {f (relative), lie, w, warm}
    this.rounds = [];       // {lies, n} per revealed round
    this.reask = { lies: 0, n: 0 };   // lies on re-asked questions (some people come clean when asked again)
    // His own track record: how often his "LIAR!" calls are right, and how often an answer he
    // believed turns out to be a lie. Used when working out the secret.
    this.record = { calls: 0, right: 0, believed: 0, missed: 0 };
    if (habits) {
      if (habits.reask) this.reask = { ...habits.reask };
      if (habits.record) this.record = { ...habits.record };
      if (habits.rounds) this.rounds = habits.rounds.slice(-6);
    }
    this.priorLieRate = priorLieRate;
    this.priorWeight = priorWeight;
    this.det = trainDetector([]);
  }
  // How often this player lies when they get to choose (warm-up lies were ordered, so they
  // don't count). The latest round counts most, so a change of strategy shows up quickly.
  get lieRate() {
    let num = this.priorLieRate * this.priorWeight, den = this.priorWeight;
    this.rounds.forEach((r, i) => {
      const w = 0.5 ** (this.rounds.length - 1 - i);
      num += w * r.lies; den += w * r.n;
    });
    // Capped below 50%: above that he'd believe the opposite of every answer, and a player who
    // lied a lot last round and switches to the truth would fool him completely (playtest log).
    return Math.max(0.15, Math.min(MAX_LIE_RATE, num / den));
  }
  // Warm-up: [{f (raw), lie}]. Centred on the warm-up's own normal.
  learnWarmup(items) {
    const ref = medians(items.map((x) => x.f));
    for (const x of items) {
      const f = minus(x.f, ref);
      if (!this.warmupLatency) delete f.latency;
      this.samples.push({ f, lie: x.lie, w: 1, warm: true });
    }
    this.history.push(...items.map((x) => x.f));
    this.retrain();
  }
  // A new round answer: its measurements relative to your recent normal, and where it sits
  // in the history (to attach the relief-window readings later).
  observe(fRaw) {
    const rel = minus(fRaw, medians(this.history.slice(-RECENT)));
    this.history.push({ ...fRaw });
    return { rel, hid: this.history.length - 1 };
  }
  addPost(hid, postRaw) {
    const rel = minus(postRaw, medians(this.history.slice(Math.max(0, hid - RECENT), hid)));
    Object.assign(this.history[hid], postRaw);
    return rel;
  }
  predict(fRel) { return this.det.predict(fRel); }
  // After a reveal: [{f (relative), lie}].
  // What to remember about this player for next time.
  habits() { return { reask: this.reask, record: this.record, rounds: this.rounds.slice(-6) }; }

  // Starts from sensible defaults and adjusts to each player as rounds are revealed.
  get callPrecision() { const w = 6; return Math.max(0.55, Math.min(0.95, (this.record.right + 0.85 * w) / (this.record.calls + w))); }
  get missRate() { const w = 6; return Math.max(0.05, Math.min(0.45, (this.record.missed + 0.25 * w) / (this.record.believed + w))); }

  // How often this player lies when re-asked, shrunk towards their overall rate.
  get reaskLieRate() {
    const w = 4;
    return Math.max(0.1, Math.min(0.9, (this.reask.lies + this.lieRate * w) / (this.reask.n + w)));
  }
  // Face/timing chance, shifted to this player's habit for the kind of question (first ask or re-ask).
  predictIn(fRel, isReask) {
    const p = this.det.predict(fRel);
    if (!isReask) return p;
    const lo = (x) => Math.log(x / (1 - x));
    const shifted = 1 / (1 + Math.exp(-(lo(p) + lo(this.reaskLieRate) - lo(this.lieRate))));
    return Math.max(0.08, Math.min(0.92, shifted));
  }
  learnRound(items) {
    for (const x of items) {
      if (x.reask) { this.reask.n++; this.reask.lies += x.lie ? 1 : 0; }
      if (x.called) { this.record.calls++; if (x.lie || x.flip) this.record.right++; }
      else { this.record.believed++; if (x.lie) this.record.missed++; }
    }
    for (const x of items) this.samples.push({ f: x.f, lie: x.lie, w: 1, warm: false });
    this.rounds.push({ lies: items.filter((x) => x.lie).length, n: items.length });
    this.retrain();
  }
  retrain() {
    const real = this.samples.filter((s) => !s.warm).length;
    for (const s of this.samples) if (s.warm) s.w = real >= 8 ? 0.5 : 1;
    this.det = trainDetector(this.samples, { ...this.detOpts, lieRate: this.lieRate });
  }
}

// ---------------------------------------------------------------- the cop
// Beliefs: a chance for each of the 12 cards. Each answer reweights them, trusting the
// answer by (1 - chance it was a lie).
// Tuned with simulated players (tests/interrogation.test.mjs): 8 questions and a 50% bar
// let an honest player get caught ~96% of the time, a poker face escape ~83%, and a
// leaky face get caught about twice as often, with ~2 "LIAR!" calls a round.
export const QUESTIONS_PER_ROUND = 8;
// Raised from 0.5 to 0.6 after replaying three real games: wrong calls 10 → 3, lies caught 25 → 21.
// Between SUSPECT_AT and LIAR_AT he says he's suspicious but doesn't call it.
export const LIAR_AT = 0.6;
export const SUSPECT_AT = 0.45;
export const TRUST_AFTER_CALLS = 2;
export const MAX_LIE_RATE = 0.45;
export const SUSPECT_MARGIN = 0.08;

export function newCase() {
  return { belief: DECK.map(() => 1 / DECK.length), asked: [] };
}

const entropy = (p) => -p.reduce((s, v) => s + (v > 0 ? v * Math.log2(v) : 0), 0);

// The question that, on average, narrows the cards down the most, assuming answers
// are lies `noise` of the time. Never asks the same thing twice in a round.
export function nextQuestion(cs, { noise = 0.35, rand = Math.random } = {}) {
  let best = [], bestGain = -Infinity;
  const h0 = entropy(cs.belief);
  for (const q of QUESTIONS) {
    if (cs.asked.includes(q.id)) continue;
    let gain = h0;
    for (const a of [true, false]) {
      const lik = DECK.map((c) => (q.test(c) === a ? 1 - noise : noise));
      const joint = cs.belief.map((p, i) => p * lik[i]);
      const pa = joint.reduce((s, v) => s + v, 0);
      if (pa > 0) gain -= pa * entropy(joint.map((v) => v / pa));
    }
    if (gain > bestGain + 1e-9) { best = [q]; bestGain = gain; }
    else if (Math.abs(gain - bestGain) <= 1e-9) best.push(q);
  }
  return best[Math.floor(rand() * best.length)];
}

// ---------------------------------------------------------------- a round of questioning
// Runs one round: picks questions (and re-asks), hears answers, reads the relief window,
// and scores everything once the card is revealed. Used by the app and by the tests.
const REASK_AFTER = [4, 6];   // after this many new questions, maybe re-ask a doubtful one
const REASK_MIN_P = 0.3;      // only answers he half-suspects are worth asking again

export class Round {
  // faceVeto: logic alone can't call "LIAR!" when the face/timing reading says "probably true"
  // (below this). Stops one undetected lie turning later true answers into accusations.
  // flipNeutral: after a flip-flop, neither answer counts when working out the card.
  // callAt: how sure he must be to yell "LIAR!".
  // trustCalls: when working out the secret (and picking questions), count his own "LIAR!" calls
  // as evidence, more firmly the more he's catching this player this round.
  constructor(mem, { faceVeto = 0.35, flipNeutral = false, callAt = LIAR_AT, trustCalls = true } = {}) {
    this.mem = mem;
    this.trustCalls = trustCalls;
    this.faceVeto = faceVeto;
    this.flipNeutral = flipNeutral;
    this.callAt = callAt;
    this.cs = newCase();
    this.log = [];
    this.newAsked = 0;
    this.slotsUsed = new Set();
  }
  get done() { return this.newAsked >= QUESTIONS_PER_ROUND; }

  // { q, reaskOf } — reaskOf is the index of the earlier answer being re-asked, or null.
  next(rand = Math.random) {
    const slot = REASK_AFTER.find((s) => s === this.newAsked && !this.slotsUsed.has(s));
    if (slot != null) {
      this.slotsUsed.add(slot);
      let best = -1, bp = REASK_MIN_P;
      this.log.forEach((e, i) => { if (!e.called && e.reaskOf == null && !e.reasked && e.p >= bp) { best = i; bp = e.p; } });
      if (best >= 0) return { q: this.log[best].q, reaskOf: best };
    }
    this.newAsked++;
    return { q: nextQuestion(this.cs, { noise: this.mem.lieRate, rand }), reaskOf: null };
  }

  // Hear an answer. Flip-flopping on a re-ask is an automatic "LIAR!".
  // model: { p, rel } from the player's personal model (learner.js): its chance this is a lie and
  // how much say it has earned. Blended into the face reading.
  hear(q, ans, fRaw, reaskOf = null, model = null) {
    const { rel, hid } = this.mem.observe(fRaw);
    const e = { q, ans, f: rel, hid, reaskOf, called: false, flip: false, late: false, p: 0, model };
    e.pFace = blend(this.mem.predictIn(rel, reaskOf != null), model?.p ?? 0.5, model?.rel ?? 0);
    this.log.push(e);
    if (!this.cs.asked.includes(q.id)) this.cs.asked.push(q.id);
    if (reaskOf != null) {
      const first = this.log[reaskOf];
      first.reasked = true;
      if (first.ans !== ans) { e.flip = true; e.called = true; }
    }
    this.rebuild();
    e.p = e.flip ? 1 : this.lieChance(this.log.length - 1);
    if (e.p >= this.callAt && e.pFace >= this.faceVeto) e.called = true;
    this.judge(e);
    return e;
  }

  // The relief window for a believed answer. Returns true if the cop changes his mind.
  after(e, postRaw) {
    if (e.called || !postRaw) return false;
    Object.assign(e.f, this.mem.addPost(e.hid, postRaw));
    e.pFace = blend(this.mem.predictIn(e.f, e.reaskOf != null), e.model?.p ?? 0.5, e.model?.rel ?? 0);
    this.rebuild();
    e.p = this.lieChance(this.log.indexOf(e));
    if (e.p >= this.callAt && e.pFace >= this.faceVeto) { e.called = true; e.late = true; this.judge(e); return true; }
    this.judge(e);
    return false;
  }

  // Why he thinks what he thinks: a flip-flop, logic (the answer clashes with the others),
  // or the measurement that pushed hardest. `suspicious`: leaning "lie" but not calling it.
  judge(e) {
    const logicPush = e.p - e.pFace, facePush = e.pFace - this.mem.lieRate;
    e.why = e.flip ? { kind: "flip" }
      : logicPush > facePush && logicPush > 0.08 ? { kind: "logic" }
        : { kind: "face", ...(this.mem.det.explain(e.f) || {}) };
    // Suspicious = clearly more suspicious than usual FOR THIS PLAYER (a frequent liar starts
    // every answer near their lie rate, so a fixed bar would make him nag on every answer).
    e.suspicious = !e.called && e.p >= Math.max(SUSPECT_AT, this.mem.lieRate + SUSPECT_MARGIN);
  }

  // Beliefs about the card from every answer, each trusted by (1 - its face/timing lie chance).
  // skip >= 0 is used while deciding a "LIAR!" call: then answers count by the face reading
  // only, so trusting earlier calls can't snowball into the next call. The overall belief
  // (used to pick questions and the final guess) trusts the calls he has made (trustCalls).
  rebuild(skip = -1) {
    const trust = this.trustCalls && skip < 0;
    const belief = DECK.map(() => 1);
    const ignored = new Set();
    if (this.flipNeutral) this.log.forEach((e, i) => { if (e.flip) { ignored.add(i); ignored.add(e.reaskOf); } });
    this.log.forEach((e, i) => {
      if (i === skip || ignored.has(i)) return;
      const pl = this.lieWeight(e, trust);
      DECK.forEach((c, k) => { belief[k] *= e.q.test(c) === e.ans ? 1 - pl : pl; });
    });
    const tot = belief.reduce((s, v) => s + v, 0) || 1;
    const out = belief.map((v) => v / tot);
    if (skip < 0) this.cs.belief = out;
    return out;
  }

  // How much he doubts an answer when working out the secret.
  // How much this player seems to be lying THIS round: the share of answers he has called
  // so far, shrunk towards their usual rate. A heavy liar gets caught a lot, an honest player
  // hardly ever, so this tracks a change of strategy within the round.
  roundLieRate() {
    const w = 4, calls = this.log.filter((e) => e.called).length;
    return Math.max(0.1, Math.min(0.85, (calls + this.mem.lieRate * w) / (this.log.length + w)));
  }

  // With trust, when working out the secret an answer he called "LIAR!" on counts as a lie,
  // more firmly the more he's catching this player this round (a stray wrong call on an honest
  // player counts for little; five calls on a heavy liar count for a lot). Answers he believed
  // keep their face reading.
  lieWeight(e, trust) {
    if (!trust || !e.called) return e.pFace;
    // Only once he has caught this player at least twice this round (one stray call proves little).
    if (this.log.filter((x) => x.called).length < TRUST_AFTER_CALLS) return e.pFace;
    return Math.max(e.pFace, Math.min(0.85, 0.45 + 0.6 * this.roundLieRate()));
  }

  // Chance answer i is a lie, given its face/timing reading AND every other answer (logic).
  lieChance(i) {
    const e = this.log[i];
    const others = this.rebuild(i);
    let lie = 0, tot = 0;
    DECK.forEach((c, k) => {
      const truthful = e.q.test(c) === e.ans;
      const w = others[k] * (truthful ? 1 - e.pFace : e.pFace);
      if (!truthful) lie += w;
      tot += w;
    });
    return tot ? lie / tot : e.pFace;
  }

  guess() { return finalGuess(this.cs); }

  // Once the card is known: mark every answer, credit catches, and teach the cop.
  reveal(secretIdx) {
    const secret = DECK[secretIdx];
    for (const e of this.log) e.lie = e.ans !== e.q.test(secret);
    for (const e of this.log) {
      // A flip-flop proves one of the two answers was a lie: credit whichever it was.
      if (e.flip) { const liar = e.lie ? e : this.log[e.reaskOf]; liar.exposed = true; }
    }
    const lies = this.log.filter((e) => e.lie).length;
    const caught = this.log.filter((e) => e.lie && (e.called || e.exposed)).length;
    const falseCalls = this.log.filter((e) => e.called && !e.lie && !e.flip).length;
    this.mem.learnRound(this.log.map((e) => ({ f: e.f, lie: e.lie ? 1 : 0, reask: e.reaskOf != null, called: e.called, flip: e.flip })));
    // Points: lies decide the round; naming the card is a 2-point bonus.
    const busted = this.guess() === secretIdx;
    const slipped = lies - caught;
    const points = { cop: caught + (busted ? 2 : 0), you: slipped + falseCalls + (busted ? 0 : 2) };
    return { lies, caught, slipped, falseCalls, busted, points };
  }
}

export function finalGuess(cs) {
  let best = 0;
  cs.belief.forEach((p, i) => { if (p > cs.belief[best]) best = i; });
  return best;
}
