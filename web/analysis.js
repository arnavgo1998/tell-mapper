// Tell Mapper — statistics.
// Pure functions only (no DOM), so they can be tested outside the browser.

export const BLEND_NAMES = [
  "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
  "eyeBlinkLeft", "eyeBlinkRight",
  "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft", "eyeLookInRight",
  "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight",
  "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight",
  "jawForward", "jawLeft", "jawOpen", "jawRight",
  "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight",
  "mouthPressLeft", "mouthPressRight", "mouthPucker", "mouthRight",
  "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
  "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight",
  "mouthUpperUpLeft", "mouthUpperUpRight", "noseSneerLeft", "noseSneerRight",
];
const IDX = Object.fromEntries(BLEND_NAMES.map((n, i) => [n, i]));

// Plain-language meaning and face region for each slider (side removed).
const PHRASES = {
  browDown: ["Brow lowers into a frown", "brow"],
  browInnerUp: ["Inner eyebrows lift (worried look)", "brow"],
  browOuterUp: ["Outer eyebrow lifts", "brow"],
  cheekPuff: ["Cheeks puff out", "cheek"],
  cheekSquint: ["Cheek rises", "cheek"],
  eyeBlink: ["Eyelid closes", "eye"],
  eyeLookDown: ["Eye looks down", "eye"],
  eyeLookIn: ["Eye looks toward the nose", "eye"],
  eyeLookOut: ["Eye looks off to the side", "eye"],
  eyeLookUp: ["Eye looks up", "eye"],
  eyeSquint: ["Eye narrows", "eye"],
  eyeWide: ["Eye widens", "eye"],
  jawForward: ["Jaw juts forward", "jaw"],
  jawLeft: ["Jaw shifts to your left", "jaw"],
  jawRight: ["Jaw shifts to your right", "jaw"],
  jawOpen: ["Jaw drops open", "jaw"],
  mouthClose: ["Lips seal while jaw is open", "mouth"],
  mouthDimple: ["Mouth corner pulls back (dimple)", "mouth"],
  mouthFrown: ["Mouth corner turns down", "mouth"],
  mouthFunnel: ["Lips funnel into an O", "mouth"],
  mouthLeft: ["Mouth shifts to your left", "mouth"],
  mouthRight: ["Mouth shifts to your right", "mouth"],
  mouthLowerDown: ["Lower lip pulls down", "mouth"],
  mouthPress: ["Lips press together", "mouth"],
  mouthPucker: ["Lips pucker", "mouth"],
  mouthRollLower: ["Lower lip rolls in", "mouth"],
  mouthRollUpper: ["Upper lip rolls in", "mouth"],
  mouthShrugLower: ["Chin pushes up (lip shrug)", "jaw"],
  mouthShrugUpper: ["Upper lip pushes up", "mouth"],
  mouthSmile: ["Mouth corner pulls up (smile)", "mouth"],
  mouthStretch: ["Mouth stretches wide (tension)", "mouth"],
  mouthUpperUp: ["Upper lip raises (sneer)", "mouth"],
  noseSneer: ["Nose wrinkles", "nose"],
};
const DIRECTIONAL = new Set(["jawLeft", "jawRight", "mouthLeft", "mouthRight"]);

export function describeBlend(name) {
  let base = name, side = null;
  if (!DIRECTIONAL.has(name)) {
    if (name.endsWith("Left")) { base = name.slice(0, -4); side = "left"; }
    else if (name.endsWith("Right")) { base = name.slice(0, -5); side = "right"; }
  }
  const [phrase, region] = PHRASES[base] || [name, "head"];
  return { phrase, region, side };
}

// ---------- feature catalogue ----------
// Each round becomes one row of numbers. Features:
//   mean:<blend>  average slider value over the hand (0–1)
//   peak:<blend>  strongest moment of that slider (0–1)
//   plus whole-face extras below.
const EXTRAS = [
  { key: "x:blinkRate", phrase: "Blink rate", unit: "/min", region: "eye", side: null },
  { key: "x:headMove", phrase: "Head movement", unit: "mm/s", region: "head", side: null },
  { key: "x:headTurn", phrase: "Head turning", unit: "°/s", region: "head", side: null },
  { key: "x:gazeOff", phrase: "Eyes drift off the lens", unit: "", region: "eye", side: null },
  { key: "x:energy", phrase: "Overall face activity", unit: "", region: "head", side: null },
  { key: "x:peakTime", phrase: "Timing of biggest reaction", unit: "s", region: "head", side: null },
];

export function featureCatalogue() {
  const out = [];
  for (const n of BLEND_NAMES) {
    const d = describeBlend(n);
    out.push({ key: "mean:" + n, blend: n, stat: "mean", ...d, unit: "%" });
    out.push({ key: "peak:" + n, blend: n, stat: "peak", ...d, unit: "%" });
  }
  for (const e of EXTRAS) out.push({ ...e, stat: "extra" });
  return out;
}

// ---------- basic stats ----------
export const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
export function sd(a) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
}
// Cohen's d: difference in averages measured in units of normal wobble.
export function cohenD(a, b) {
  const na = a.length, nb = b.length;
  if (na < 2 || nb < 2) return 0;
  const pooled = Math.sqrt(((na - 1) * sd(a) ** 2 + (nb - 1) * sd(b) ** 2) / (na + nb - 2));
  if (!(pooled > 1e-9)) return 0;
  return (mean(a) - mean(b)) / pooled;
}

// ---------- per-frame helpers ----------
// pose = [tx, ty, tz (cm), yaw, pitch, roll (degrees)]
export function poseFromMatrix(m) {
  const toDeg = 180 / Math.PI;
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return [
    m[12], m[13], m[14],
    Math.atan2(m[8], m[10]) * toDeg,
    Math.asin(clamp(-m[9])) * toDeg,
    Math.atan2(m[1], m[5]) * toDeg,
  ];
}

function gazeOffset(b) {
  const h = (b[IDX.eyeLookOutLeft] + b[IDX.eyeLookInRight] - b[IDX.eyeLookInLeft] - b[IDX.eyeLookOutRight]) / 2;
  const v = (b[IDX.eyeLookUpLeft] + b[IDX.eyeLookUpRight] - b[IDX.eyeLookDownLeft] - b[IDX.eyeLookDownRight]) / 2;
  return Math.hypot(h, v);
}

export function baselineFrom(frames) {
  const base = new Array(BLEND_NAMES.length).fill(0);
  if (!frames.length) return base;
  for (const f of frames) for (let k = 0; k < base.length; k++) base[k] += f.b[k];
  return base.map((v) => v / frames.length);
}

// Turn one hand's frames into a feature row (object keyed by feature key).
export function roundFeatures(frames, baseline) {
  const row = {};
  const n = frames.length;
  const K = BLEND_NAMES.length;
  for (let k = 0; k < K; k++) {
    let s = 0, peak = 0;
    for (let i = 0; i < n; i++) {
      s += frames[i].b[k];
      // 3-frame moving average so a single glitchy frame can't be the "peak"
      const lo = Math.max(0, i - 1), hi = Math.min(n - 1, i + 1);
      let w = 0;
      for (let j = lo; j <= hi; j++) w += frames[j].b[k];
      peak = Math.max(peak, w / (hi - lo + 1));
    }
    row["mean:" + BLEND_NAMES[k]] = n ? s / n : 0;
    row["peak:" + BLEND_NAMES[k]] = peak;
  }
  const dur = n > 1 ? (frames[n - 1].t - frames[0].t) / 1000 : 1;

  // blinks: rising crossings of 0.45 on the averaged eyelids
  let blinks = 0, closed = false;
  for (const f of frames) {
    const e = (f.b[IDX.eyeBlinkLeft] + f.b[IDX.eyeBlinkRight]) / 2;
    if (!closed && e > 0.45) { blinks++; closed = true; }
    else if (closed && e < 0.3) closed = false;
  }
  row["x:blinkRate"] = (blinks / Math.max(dur, 0.5)) * 60;

  let move = 0, turn = 0, gaze = 0, energy = 0, bestE = -1, bestT = 0;
  for (let i = 0; i < n; i++) {
    const f = frames[i];
    if (i > 0 && f.pose && frames[i - 1].pose) {
      const p = f.pose, q = frames[i - 1].pose;
      move += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 10; // cm → mm
      turn += Math.hypot(p[3] - q[3], p[4] - q[4], p[5] - q[5]);
    }
    gaze += gazeOffset(f.b);
    let e = 0;
    for (let k = 0; k < K; k++) e += Math.abs(f.b[k] - baseline[k]);
    energy += e;
    if (e > bestE) { bestE = e; bestT = (f.t - frames[0].t) / 1000; }
  }
  row["x:headMove"] = move / Math.max(dur, 0.5);
  row["x:headTurn"] = turn / Math.max(dur, 0.5);
  row["x:gazeOff"] = n ? gaze / n : 0;
  row["x:energy"] = n ? energy / n : 0;
  row["x:peakTime"] = bestT;
  return row;
}

// ---------- the bluff detector ----------
function shuffle(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Effect size of every column between bluff (y=1) and honest (y=0) rows in `idx`.
function columnDs(X, y, idx) {
  const F = X[0].length;
  const ds = new Float64Array(F);
  for (let f = 0; f < F; f++) {
    const a = [], b = [];
    for (const i of idx) (y[i] ? a : b).push(X[i][f]);
    ds[f] = cohenD(a, b);
  }
  return ds;
}

// Leave-one-out: hide one hand, learn from the rest, guess the hidden one.
// The learner picks its own top-K features each time (so it never peeks at
// the hidden hand) and guesses by "which average face is this hand closer to".
export function looAccuracy(X, y, K = 5) {
  const n = X.length;
  const F = X[0].length;
  let correct = 0;
  const all = [...Array(n).keys()];
  for (let t = 0; t < n; t++) {
    const train = all.filter((i) => i !== t);
    const mu = new Float64Array(F), sg = new Float64Array(F);
    for (let f = 0; f < F; f++) {
      const col = train.map((i) => X[i][f]);
      mu[f] = mean(col);
      sg[f] = sd(col) || 1;
    }
    const ds = columnDs(X, y, train);
    const top = [...Array(F).keys()].sort((a, b) => Math.abs(ds[b]) - Math.abs(ds[a])).slice(0, K);
    const c1 = top.map(() => 0), c0 = top.map(() => 0);
    let n1 = 0, n0 = 0;
    for (const i of train) {
      const tgt = y[i] ? c1 : c0;
      y[i] ? n1++ : n0++;
      top.forEach((f, j) => { tgt[j] += (X[i][f] - mu[f]) / sg[f]; });
    }
    // Each slider's vote is weighted by how strongly it split bluffs from honest
    // hands in training (d²). With equal votes, one real tell gets outvoted by the
    // four lucky-noise sliders that fill out the top 5.
    let d1 = 0, d0 = 0;
    top.forEach((f, j) => {
      const z = (X[t][f] - mu[f]) / sg[f];
      const w = ds[f] * ds[f];
      d1 += w * (z - c1[j] / Math.max(n1, 1)) ** 2;
      d0 += w * (z - c0[j] / Math.max(n0, 1)) ** 2;
    });
    const guess = d1 < d0 ? 1 : 0;
    if (guess === y[t]) correct++;
  }
  return correct / n;
}

/**
 * Full analysis.
 * rounds: [{ label: 1 (bluff) | 0 (honest), features: {key: number}, frames }]
 * Returns everything the results screen needs.
 */
export function analyse(rounds, { perms = 200, K = 5, seed = 7 } = {}) {
  const cat = featureCatalogue();
  const keys = cat.map((c) => c.key);
  const X = rounds.map((r) => keys.map((k) => r.features[k] ?? 0));
  const y = rounds.map((r) => r.label);
  const n = X.length;
  const all = [...Array(n).keys()];

  const ds = columnDs(X, y, all);
  const acc = looAccuracy(X, y, K);

  // Permutation test: shuffle which hands were bluffs, many times.
  // If shuffled labels score as well as the real ones, the "tell" was luck.
  const rand = mulberry32(seed);
  let beat = 0;
  const maxDs = [];
  for (let p = 0; p < perms; p++) {
    const ys = shuffle(y, rand);
    if (looAccuracy(X, ys, K) >= acc) beat++;
    const pd = columnDs(X, ys, all);
    let m = 0;
    for (const v of pd) m = Math.max(m, Math.abs(v));
    maxDs.push(m);
  }
  const pValue = (beat + 1) / (perms + 1);
  maxDs.sort((a, b) => a - b);
  const threshold = maxDs[Math.floor(0.95 * (maxDs.length - 1))] || Infinity;

  const tells = cat
    .map((c, f) => {
      const bluffVals = [], honestVals = [];
      rounds.forEach((r, i) => (y[i] ? bluffVals : honestVals).push(X[i][f]));
      return {
        ...c,
        d: ds[f],
        bluffMean: mean(bluffVals),
        honestMean: mean(honestVals),
        bluffVals, honestVals,
        status: Math.abs(ds[f]) >= threshold ? "confirmed" : Math.abs(ds[f]) >= 0.8 ? "suspected" : "none",
      };
    })
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));

  // Keep only the stronger of mean/peak for the same slider in the list.
  const seen = new Set();
  const ranked = [];
  for (const t of tells) {
    const id = t.blend || t.key;
    if (seen.has(id)) continue;
    seen.add(id);
    ranked.push(t);
  }

  const score = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, acc - 0.5) * 200)));
  let verdict;
  if (pValue < 0.05 && acc >= 0.7) verdict = "readable";
  else if (pValue < 0.05) verdict = "faint";
  else verdict = "clean";

  // Face-map heat per region/side: strongest |d| that touches it.
  const heat = {};
  for (const t of ranked) {
    const sides = t.side ? [t.side] : ["left", "right", null];
    for (const s of sides) {
      const k = t.region + (s ? "-" + s : "");
      heat[k] = Math.max(heat[k] || 0, Math.abs(t.d));
    }
  }

  return { n, nBluff: y.filter(Boolean).length, acc, pValue, threshold, score, verdict, ranked, heat, perms };
}

// Average time-trace of one slider for bluffs vs honest hands, in time bins.
export function traces(rounds, blend, windowMs, bins = 22) {
  const k = IDX[blend];
  const res = { bluff: new Array(bins).fill(0), honest: new Array(bins).fill(0) };
  const cnt = { bluff: new Array(bins).fill(0), honest: new Array(bins).fill(0) };
  for (const r of rounds) {
    const g = r.label ? "bluff" : "honest";
    const t0 = r.frames[0]?.t ?? 0;
    for (const f of r.frames) {
      const bi = Math.min(bins - 1, Math.floor(((f.t - t0) / windowMs) * bins));
      if (bi < 0) continue;
      res[g][bi] += f.b[k];
      cnt[g][bi]++;
    }
  }
  for (const g of ["bluff", "honest"])
    res[g] = res[g].map((v, i) => (cnt[g][i] ? v / cnt[g][i] : null));
  return res;
}

// Fake session for the demo button: this "player" presses their lips and
// stops blinking when bluffing.
export function demoSession(nRounds = 20, seed = 5) {
  const rand = mulberry32(seed);
  const gauss = () => {
    let u = 0, v = 0;
    while (!u) u = rand();
    while (!v) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const K = BLEND_NAMES.length;
  const restFace = BLEND_NAMES.map(() => 0.02 + rand() * 0.12);
  const labels = shuffle([...Array(nRounds)].map((_, i) => (i < nRounds / 2 ? 1 : 0)), rand);
  const fps = 30, durMs = 5500;
  const mkFrames = (bluff, start) => {
    const frames = [];
    let blinkTimer = rand() * 1500;
    const roundAmp = Math.max(0, 1 + gauss() * 0.8); // some bluffs leak more than others
    for (let i = 0; i < (durMs / 1000) * fps; i++) {
      const t = start + (i * 1000) / fps;
      const b = restFace.map((v) => Math.max(0, Math.min(1, v + gauss() * 0.03)));
      const phase = (t - start) / durMs;
      if (phase > 0.45 && phase < 0.85) {
        b[IDX.jawOpen] += 0.25 + 0.1 * Math.sin(t / 90); // talking
        b[IDX.mouthLowerDownLeft] += 0.12; b[IDX.mouthLowerDownRight] += 0.12;
      }
      if (bluff && phase > 0.25) {
        b[IDX.mouthPressLeft] += (0.05 + gauss() * 0.03) * roundAmp;
        b[IDX.mouthPressRight] += (0.04 + gauss() * 0.03) * roundAmp;
        b[IDX.browInnerUp] += (0.02 + gauss() * 0.02) * roundAmp;
      }
      blinkTimer -= 1000 / fps;
      if (blinkTimer < 0) {
        b[IDX.eyeBlinkLeft] = b[IDX.eyeBlinkRight] = 0.8;
        blinkTimer = (bluff ? 1900 : 1400) + gauss() * 500;
      }
      const pose = [gauss() * 0.05, gauss() * 0.05, -40 + gauss() * 0.05, gauss() * (bluff ? 0.36 : 0.45), gauss() * 0.3, gauss() * 0.2];
      frames.push({ t, b: b.map((v) => Math.min(1, v)), pose });
    }
    return frames;
  };
  const calib = mkFrames(false, 0).map((f) => {
    const b = f.b.slice();
    b[IDX.jawOpen] = restFace[IDX.jawOpen];
    return { ...f, b };
  });
  const baseline = baselineFrom(calib);
  const rounds = labels.map((label, i) => {
    const frames = mkFrames(label === 1, 10000 + i * 8000);
    return { label, hand: label ? "7♣ 2♦" : "A♠ A♥", frames, features: roundFeatures(frames, baseline) };
  });
  return { rounds, baseline, demo: true };
}

export function framesToCSV(rounds) {
  const head = ["hand_no", "type", "cards", "t_ms", ...BLEND_NAMES, "head_x_cm", "head_y_cm", "head_z_cm", "yaw_deg", "pitch_deg", "roll_deg"];
  const lines = [head.join(",")];
  rounds.forEach((r, i) => {
    const t0 = r.frames[0]?.t ?? 0;
    for (const f of r.frames) {
      lines.push([
        i + 1, r.label ? "bluff" : "honest", `"${r.hand}"`, Math.round(f.t - t0),
        ...f.b.map((v) => v.toFixed(4)),
        ...(f.pose || [0, 0, 0, 0, 0, 0]).map((v) => v.toFixed(3)),
      ].join(","));
    }
  });
  return lines.join("\n");
}
