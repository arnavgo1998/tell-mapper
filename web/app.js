// Tell Mapper — game flow, face tracking, the Snoop mascot, sound and results.
//
// Two ways to read a face:
//   1. Inside the iPhone app (ios/): the Face ID TrueDepth sensor via Apple ARKit.
//      The app pushes frames into window.TellMapperNative.frame(...).
//   2. In any normal browser: the front camera + Google MediaPipe (fallback).
// Both produce the same 51 ARKit-named sliders, so the analysis is identical.

import {
  BLEND_NAMES, analyse, baselineFrom, roundFeatures, poseFromMatrix,
  demoSession, traces, framesToCSV, describeBlend,
} from "./analysis.js";
import {
  DECK, practicePlan, PRACTICE_BLOCK, PRACTICE_FRUITS, answerFeatures, afterFeatures, CopMemory, Round, QUESTIONS_PER_ROUND,
} from "./interrogation.js";
import { fruitSVG } from "./art.js";
import { featureVector, trainModel, predict, leaveOneGameOut, reliability, blend, topSignals, MIN_GAMES } from "./learner.js";

const MP_VERSION = "0.10.14";
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const CALIB_MS = 15000;
const PEEK_MS = 2500;   // cards visible
const SAY_MS = 3000;    // yell the line
const WINDOW_MS = PEEK_MS + SAY_MS;
const GAZE_FLIP = 1;
const SNAP_EVERY_MS = 100;  // replay pictures: ~10 a second, during hands only
const SNAP_WIDTH = 240;    // set to -1 if Snoop's pupil follows your head the wrong way

const STRONG = [["A", "♠", "A", "♥"], ["K", "♦", "K", "♣"], ["Q", "♥", "Q", "♠"], ["A", "♥", "K", "♥"], ["A", "♣", "K", "♣"], ["J", "♠", "J", "♦"]];
const WEAK = [["7", "♣", "2", "♦"], ["8", "♠", "3", "♥"], ["9", "♦", "2", "♣"], ["6", "♥", "2", "♠"], ["7", "♠", "3", "♦"], ["J", "♦", "3", "♣"], ["10", "♣", "4", "♥"]];

// Same lines whatever the cards, so Snoop's chatter can't leak the answer into your face differently.
const ROUND_QUIPS = [
  "Show me that poker face.", "I can smell fear. Or soup.", "Your eyebrows are talking.",
  "Big hand? Tiny hand? Hmm.", "The eye sees all.", "Easy, champ.", "Hmmmmmmm.",
  "I've seen better poker faces on a potato.", "Steady… steady…", "Is that sweat?",
  "Go on. Lie to me.", "Don't blink. Or do. I'm watching.",
];
const AFTER_QUIPS = ["Noted.", "Filed under suspicious.", "Mm-hm. Sure.", "Interesting…", "Snoop saw that.", "Logged it."];
const CALIB_QUIPS = [
  "Look at the camera. Breathe. Be a potato.", "Think about beige.", "You are a calm lake.",
  "Resting face. Not resting-villain face.", "Almost there. Stay boring.",
];
const ANALYSE_QUIPS = [
  "Shuffling your hands through 200 alternate universes…", "Interrogating your eyebrows…",
  "Cross-examining your lips…", "Checking it isn't just luck…",
];

const $ = (id) => document.getElementById(id);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const nativeBridge = window.webkit?.messageHandlers?.tellmapper || null;
const nativeInfo = window.TELLMAPPER_NATIVE || null;
const IS_NATIVE = !!nativeBridge;

// ---------------------------------------------------------------- game log
// One JSON line per event, saved by the iPhone app to Documents/tellmapper-log.jsonl.
// Numbers only (timings, scores, errors), never pictures. In a browser it stays in memory.
const memLog = [];
function glog(event, data = {}) {
  const line = JSON.stringify({ ts: Date.now(), event, ...data });
  if (memLog.push(line) > 2000) memLog.shift();
  try { nativeBridge?.postMessage({ cmd: "log", text: line }); } catch { /* logging must never break the game */ }
}
window.addEventListener("error", (e) => glog("js-error", { message: String(e.message), where: `${e.filename}:${e.lineno}` }));
window.addEventListener("unhandledrejection", (e) => glog("js-error", { message: String(e.reason?.message || e.reason) }));
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
// Frames per second the page actually received, from a list of frames with timestamps.
const fpsOf = (frames) => (frames.length > 1 ? r2((frames.length - 1) / ((frames[frames.length - 1].t - frames[0].t) / 1000)) : 0);

// ---------------------------------------------------------------- state
const state = {
  rounds: 20,
  tracker: null,
  onFace: null,          // per-frame listener for the current screen
  onSnap: null,          // camera-picture listener, only set while a hand is being played
  faceSeenAt: 0,
  lastPose: null,
  session: null,
  lastResult: null,
  mode: "interro",       // "interro" (the cop) or "poker"
  player: null,          // who's playing (their profile name)
  interro: null,
};

// ---------------------------------------------------------------- screens
const SCREENS = ["intro", "setup", "calib", "round", "analysing", "results", "onboard", "interro", "pick", "reveal", "case"];
function show(name) {
  for (const s of SCREENS) $("screen-" + s).hidden = s !== name;
  window.scrollTo(0, 0);
}

let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3200);
}

function shake() {
  const el = $("shake");
  el.classList.remove("shaking");
  void el.offsetWidth;
  el.classList.add("shaking");
}

function haptic() { if (IS_NATIVE) nativeBridge.postMessage({ cmd: "haptic" }); }

// ---------------------------------------------------------------- sound (synthesised, no files)
const Sfx = (() => {
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem("tm-muted") === "1"; } catch { /* private mode */ }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx?.state === "suspended") ctx.resume();
  }
  function tone(freq, dur, { type = "square", vol = 0.06, slide = null, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  function noise(dur, { vol = 0.12, freq = 1800, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf;
    f.type = "bandpass";
    f.frequency.value = freq;
    g.gain.value = vol;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  }
  const sounds = {
    click: () => tone(660, 0.06, { type: "triangle", vol: 0.08 }),
    swish: () => { noise(0.18, { freq: 2400 }); noise(0.18, { freq: 2000, delay: 0.09 }); },
    slam: () => { tone(140, 0.18, { type: "sine", vol: 0.25, slide: 60 }); noise(0.08, { freq: 600, vol: 0.2 }); },
    blip: () => { tone(520, 0.08); tone(780, 0.1, { delay: 0.08 }); },
    stamp: () => { tone(90, 0.22, { type: "sine", vol: 0.3, slide: 45 }); noise(0.1, { freq: 400, vol: 0.25 }); },
    tick: () => tone(1200, 0.03, { type: "square", vol: 0.03 }),
    buzzer: () => { tone(150, 0.35, { type: "sawtooth", vol: 0.08 }); tone(155, 0.35, { type: "sawtooth", vol: 0.08 }); },
    busted: () => { [0, 0.18, 0.36].forEach((d) => tone(880, 0.14, { type: "square", vol: 0.07, slide: 440, delay: d })); },
    fanfare: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: "triangle", vol: 0.09, delay: i * 0.11 })); },
    siren: () => { [0, 0.22, 0.44].forEach((d, i) => tone(i % 2 ? 620 : 880, 0.2, { type: "square", vol: 0.06, delay: d })); },
  };
  return {
    ensure,
    play(name) { try { sounds[name]?.(); } catch { /* audio is optional */ } },
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem("tm-muted", muted ? "1" : "0"); } catch { /* ignore */ }
      return muted;
    },
  };
})();

function initMute() {
  const b = $("btn-mute");
  const paint = () => {
    b.setAttribute("aria-pressed", String(Sfx.muted));
    b.setAttribute("aria-label", Sfx.muted ? "Sound off" : "Sound on");
  };
  paint();
  b.addEventListener("click", () => { Sfx.ensure(); Sfx.toggle(); paint(); Sfx.play("click"); });
  // Any tap unlocks audio (browsers only allow sound after a gesture).
  document.addEventListener("pointerdown", () => Sfx.ensure(), { once: true });
}

// ---------------------------------------------------------------- Snoop, the eyeball mascot
const MOODS = {
  normal: { top: 16, bot: 0, brow: 0 },
  wide: { top: 0, bot: 0, brow: -8 },
  squint: { top: 40, bot: 26, brow: 10 },
  sus: { top: 30, bot: 12, brow: 6 },
};
const eyes = [];
function makeEye(slot) {
  slot.innerHTML = `
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <defs><clipPath id="clip-${slot.dataset.eye}"><circle cx="60" cy="62" r="46"/></clipPath></defs>
      <g class="bob">
        <path class="brow" d="M22 14 Q60 0 98 14" fill="none" stroke="#151018" stroke-width="8" stroke-linecap="round"/>
        <circle cx="60" cy="62" r="46" fill="#fff8e7"/>
        <g clip-path="url(#clip-${slot.dataset.eye})">
          <path d="M18 52 q8 3 13 -2 M20 84 q8 -5 15 0 M102 46 q-8 4 -13 -1 M100 82 q-7 -5 -13 2" stroke="#ff4b3e" stroke-width="2.2" fill="none" stroke-linecap="round"/>
          <g class="iris"><circle r="21" fill="#2f5bff" stroke="#151018" stroke-width="4"/><circle r="9" fill="#151018"/><circle cx="-6" cy="-7" r="4" fill="#fff"/></g>
          <rect class="lid-top" x="0" y="0" width="120" height="16" fill="#ff8bd8" stroke="#151018" stroke-width="4"/>
          <rect class="lid-bot" x="0" y="120" width="120" height="0" fill="#ff8bd8" stroke="#151018" stroke-width="4"/>
        </g>
        <circle cx="60" cy="62" r="46" fill="none" stroke="#151018" stroke-width="5"/>
      </g>
    </svg>`;
  const e = {
    slot,
    iris: slot.querySelector(".iris"),
    top: slot.querySelector(".lid-top"),
    bot: slot.querySelector(".lid-bot"),
    brow: slot.querySelector(".brow"),
    x: 0, y: 0, lt: 16, lb: 0, br: 0,
    mood: "normal",
    blinkUntil: 0,
    nextBlink: performance.now() + 1500 + Math.random() * 2500,
    wander: { x: 0, y: 0, at: 0 },
  };
  eyes.push(e);
  return e;
}
function setMood(mood) { for (const e of eyes) e.mood = mood; }

function eyeLoop(now) {
  requestAnimationFrame(eyeLoop);
  const pose = state.lastPose;
  const fresh = pose && now - state.faceSeenAt < 500;
  for (const e of eyes) {
    if (!e.slot.offsetParent) continue; // not on screen
    let tx, ty;
    if (fresh) {
      tx = Math.max(-1, Math.min(1, (GAZE_FLIP * pose[3]) / 20)) * 13;
      ty = Math.max(-1, Math.min(1, -pose[4] / 15)) * 10;
    } else {
      if (now > e.wander.at) e.wander = { x: (Math.random() * 2 - 1) * 14, y: (Math.random() * 2 - 1) * 9, at: now + 700 + Math.random() * 1600 };
      tx = e.wander.x; ty = e.wander.y;
    }
    e.x += (tx - e.x) * 0.2;
    e.y += (ty - e.y) * 0.2;
    if (now > e.nextBlink) { e.blinkUntil = now + 130; e.nextBlink = now + 1800 + Math.random() * 3500; }
    const m = MOODS[e.mood] || MOODS.normal;
    const blinking = now < e.blinkUntil;
    const lt = blinking ? 70 : m.top, lb = blinking ? 50 : m.bot;
    e.lt += (lt - e.lt) * 0.35;
    e.lb += (lb - e.lb) * 0.35;
    e.br += (m.brow - e.br) * 0.2;
    e.iris.setAttribute("transform", `translate(${(60 + e.x).toFixed(1)} ${(62 + e.y).toFixed(1)})`);
    e.top.setAttribute("height", (16 + e.lt).toFixed(1));
    e.top.setAttribute("y", "0");
    e.bot.setAttribute("y", (108 - e.lb).toFixed(1));
    e.bot.setAttribute("height", (e.lb + 20).toFixed(1));
    e.brow.setAttribute("d", `M22 ${(14 + e.br).toFixed(1)} Q60 ${(0 + e.br * 0.2).toFixed(1)} 98 ${(14 - e.br * 0.6).toFixed(1)}`);
  }
}

// ---------------------------------------------------------------- confetti
function confetti() {
  const cv = $("confetti");
  const ctx = cv.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const colors = ["#ffe14d", "#ff4b3e", "#3ee6a8", "#ff8bd8", "#fff8e7", "#151018"];
  const bits = Array.from({ length: 170 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
    r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
    w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, c: pick(colors),
  }));
  const end = performance.now() + 3200;
  (function frame(now) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += 0.35; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r);
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    if (now < end) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(performance.now());
}

// ---------------------------------------------------------------- trackers
// A tracker calls onFrame({t, b:[51], pose:[6]}) or onFrame(null) when no face.

function createNativeTracker() {
  let cb = null;
  // Add to the bridge object (the player-profile callbacks live on it too).
  window.TellMapperNative = Object.assign(window.TellMapperNative || {}, {
    frame(f) {
      if (!cb) return;
      if (!f || !f.tracked) return cb(null);
      cb({ t: f.t, b: f.b, pose: f.m ? poseFromMatrix(f.m) : null, rot: f.r ?? null });
    },
    snap(t, src) { if (cb) handleSnap({ t, src }); },
    error(msg) { toast(msg); $("intro-status").textContent = msg; },
  });
  return {
    name: "Face ID sensor (TrueDepth)",
    usesVideo: false,
    async start(onFrame) {
      if (nativeInfo && nativeInfo.supported === false) throw new Error("This iPhone has no Face ID sensor.");
      cb = onFrame;
      nativeBridge.postMessage({ cmd: "start" });
    },
    stop() { cb = null; nativeBridge.postMessage({ cmd: "stop" }); },
    rec(on) { nativeBridge.postMessage({ cmd: "rec", on }); },
  };
}

function createCameraTracker() {
  const video = $("cam");
  let landmarker = null, stream = null, raf = 0, cb = null, recording = false, lastSnap = 0;
  const snapCanvas = document.createElement("canvas");
  // Small mirrored JPEG of the camera, same timestamp clock as the face frames.
  const snap = (now) => {
    const w = SNAP_WIDTH, h = Math.round((w * video.videoHeight) / (video.videoWidth || 1));
    if (!h) return;
    snapCanvas.width = w; snapCanvas.height = h;
    const g = snapCanvas.getContext("2d");
    g.setTransform(-1, 0, 0, 1, w, 0);
    g.drawImage(video, 0, 0, w, h);
    handleSnap({ t: now, src: snapCanvas.toDataURL("image/jpeg", 0.55) });
  };
  return {
    name: "Front camera (MediaPipe)",
    usesVideo: true,
    video,
    async start(onFrame, progress) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't open the camera. Try Safari or Chrome.");
      progress("Asking for the camera…");
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      });
      video.srcObject = stream;
      await video.play().catch(() => {});
      progress("Loading Snoop's brain (4 MB)…");
      const { FaceLandmarker, FilesetResolver } = await import(`${MP_BASE}/vision_bundle.mjs`);
      const fileset = await FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
      for (const delegate of ["GPU", "CPU"]) {
        try {
          landmarker = await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: "models/face_landmarker.task", delegate },
            runningMode: "VIDEO", numFaces: 1,
            outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
          });
          break;
        } catch (e) { if (delegate === "CPU") throw e; }
      }
      cb = onFrame;
      let lastTime = -1;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        if (video.readyState < 2 || video.currentTime === lastTime) return;
        lastTime = video.currentTime;
        const now = performance.now();
        if (recording && now - lastSnap >= SNAP_EVERY_MS) { lastSnap = now; snap(now); }
        const r = landmarker.detectForVideo(video, now);
        if (!r.faceBlendshapes?.length) return cb?.(null);
        const scores = {};
        for (const c of r.faceBlendshapes[0].categories) scores[c.categoryName] = c.score;
        const m = r.facialTransformationMatrixes?.[0]?.data;
        cb?.({ t: now, b: BLEND_NAMES.map((n) => scores[n] ?? 0), pose: m ? poseFromMatrix(m) : null });
      };
      tick();
    },
    stop() {
      cancelAnimationFrame(raf);
      cb = null;
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      recording = false;
    },
    rec(on) { recording = on; lastSnap = 0; },
  };
}

function handleSnap(s) {
  state.onSnap?.(s);
  for (const img of document.querySelectorAll(".stage .live-snap")) {
    // Only the stage on screen. Ask the stage, not the img: the img stays hidden until it has a picture.
    if (img.parentElement?.offsetParent) img.src = s.src;
  }
}

function handleFrame(f) {
  if (f) { state.faceSeenAt = performance.now(); if (f.pose) state.lastPose = f.pose; }
  state.onFace?.(f);
  updateSketch(f);
}
const faceLocked = () => performance.now() - state.faceSeenAt < 400;

// ---------------------------------------------------------------- stage (preview)
// Camera mode shows the mirrored video. Sensor mode draws a live face sketch,
// because ARKit owns the camera.
const BI = Object.fromEntries(BLEND_NAMES.map((n, i) => [n, i]));
function mountStage(id) {
  const stage = $(id);
  stage.replaceChildren();
  const tr = state.tracker;
  if (tr.usesVideo) {
    tr.video.hidden = false;
    stage.appendChild(tr.video);
    tr.video.play().catch(() => {});
  } else {
    // Live picture from the phone's camera (sent ~15 times a second); the sketch shows until it arrives.
    stage.insertAdjacentHTML("beforeend", `<img class="live-snap" alt="">`);
    tr.rec?.(true);
    stage.insertAdjacentHTML("beforeend", `
      <svg class="sensor-face" viewBox="0 0 100 120" aria-hidden="true">
        <ellipse cx="50" cy="60" rx="40" ry="52" fill="none" stroke="currentColor" stroke-width="3"/>
        <path class="sk-bl" d="M22 42 Q32 36 42 42" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
        <path class="sk-br" d="M58 42 Q68 36 78 42" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
        <ellipse class="sk-el" cx="33" cy="52" rx="6" ry="4" fill="currentColor"/>
        <ellipse class="sk-er" cx="67" cy="52" rx="6" ry="4" fill="currentColor"/>
        <path d="M50 58 L46 74 L52 74" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <ellipse class="sk-m" cx="50" cy="90" rx="14" ry="2" fill="none" stroke="currentColor" stroke-width="3.5"/>
      </svg>`);
  }
  const pill = document.createElement("span");
  pill.className = "face-status";
  pill.textContent = "Looking…";
  stage.appendChild(pill);
}
let sketchT = 0;
function updateSketch(f) {
  const now = performance.now();
  if (now - sketchT < 33) return;
  sketchT = now;
  const locked = !!f;
  document.querySelectorAll(".stage").forEach((s) => {
    s.classList.toggle("locked", locked);
    const p = s.querySelector(".face-status");
    if (p) p.textContent = locked ? "Face locked" : "Where'd you go?";
  });
  const pill = $("face-pill");
  pill.textContent = locked ? "Face locked" : "No face";
  pill.className = "pill" + (locked ? " on" : "");
  if (!f || state.tracker?.usesVideo) return;
  const b = f.b;
  document.querySelectorAll(".sensor-face").forEach((svg) => {
    // ARKit "Left" = your left, which appears on the right of a mirror-view sketch.
    svg.querySelector(".sk-er").setAttribute("ry", (4 * (1 - b[BI.eyeBlinkLeft]) + 0.4).toFixed(2));
    svg.querySelector(".sk-el").setAttribute("ry", (4 * (1 - b[BI.eyeBlinkRight]) + 0.4).toFixed(2));
    const m = svg.querySelector(".sk-m");
    m.setAttribute("ry", (2 + 16 * b[BI.jawOpen]).toFixed(2));
    m.setAttribute("rx", (14 + 8 * (b[BI.mouthSmileLeft] + b[BI.mouthSmileRight]) / 2 - 6 * b[BI.mouthPucker]).toFixed(2));
    const up = 10 * b[BI.browInnerUp];
    svg.querySelector(".sk-bl").setAttribute("d", `M22 ${42 - 8 * b[BI.browOuterUpRight]} Q32 ${36 - up + 6 * b[BI.browDownRight]} 42 ${42 - up + 4 * b[BI.browDownRight]}`);
    svg.querySelector(".sk-br").setAttribute("d", `M58 ${42 - up + 4 * b[BI.browDownLeft]} Q68 ${36 - up + 6 * b[BI.browDownLeft]} 78 ${42 - 8 * b[BI.browOuterUpLeft]}`);
  });
}

// ---------------------------------------------------------------- intro
function initIntro() {
  document.querySelectorAll(".chip-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".chip-btn").forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
      state.rounds = Number(btn.dataset.rounds);
      Sfx.play("click");
    });
  });
  const line = $("sensor-line");
  if (IS_NATIVE) {
    line.textContent = "Face ID sensor engaged. Real depth, 60 frames a second.";
    line.classList.add("native");
  } else {
    line.textContent = "Camera mode. Open the Tell Mapper iPhone app for full Face ID sensor power.";
  }
  initPlayers();
  $("btn-interro").addEventListener("click", () => {
    if (!state.player) { $("new-player").hidden = false; $("player-name").focus(); toast("Who's playing? Type your name first."); return; }
    // First time: a short walkthrough, then the game.
    if (!onboarded()) showOnboarding(() => startSession("interro"));
    else startSession("interro");
  });
  $("btn-howto").addEventListener("click", () => { Sfx.play("click"); showOnboarding(() => show("intro")); });
  $("btn-start").addEventListener("click", () => startSession("poker"));
  $("btn-demo").addEventListener("click", () => {
    Sfx.play("click");
    const s = demoSession(20);
    s.sensor = "Demo data";
    runAnalysis(s);
  });
}

async function startSession(mode = "poker") {
  Sfx.play("click");
  state.mode = mode;
  glog("session-start", { mode, native: IS_NATIVE, screen: `${innerWidth}x${innerHeight}` });
  const status = $("intro-status");
  const btn = $(mode === "interro" ? "btn-interro" : "btn-start");
  btn.disabled = true;
  try {
    if (!state.tracker) {
      const tr = IS_NATIVE ? createNativeTracker() : createCameraTracker();
      await tr.start(handleFrame, (msg) => (status.textContent = msg));
      state.tracker = tr;
    }
    status.textContent = "";
    requestWakeLock();
    goSetup();
  } catch (e) {
    console.error(e);
    Sfx.play("buzzer");
    glog("tracker-failed", { message: String(e?.message || e) });
    status.textContent = e?.name === "NotAllowedError"
      ? "Camera access was blocked. Allow it in your browser settings, then reload."
      : (e?.message || "Couldn't start the face tracker.");
    state.tracker = null;
  } finally {
    btn.disabled = false;
  }
}

let wakeLock = null;
async function requestWakeLock() {
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch { /* optional */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && wakeLock?.released) requestWakeLock();
});

// ---------------------------------------------------------------- setup
function goSetup() {
  show("setup");
  mountStage("stage-setup");
  const btn = $("btn-calibrate");
  btn.disabled = true;
  btn.textContent = "Snoop can't see you yet…";
  let wasOk = false;
  const setupAt = performance.now();
  state.onFace = () => {
    const ok = faceLocked();
    if (ok && !wasOk) { Sfx.play("blip"); glog("face-locked", { afterMs: Math.round(performance.now() - setupAt) }); }
    wasOk = ok;
    btn.disabled = !ok;
    btn.textContent = !ok ? "Snoop can't see you yet…"
      : state.mode === "interro" ? "Found you. Call in the cop" : "Found you. Start the 15-second stare";
  };
  btn.onclick = state.mode === "interro" ? startInterrogation : goCalibrate;
}

// ---------------------------------------------------------------- calibrate
function goCalibrate() {
  Sfx.play("click");
  show("calib");
  mountStage("stage-calib");
  const frames = [];
  const t0 = performance.now();
  state.onFace = (f) => { if (f) frames.push(f); };
  const fuse = $("calib-fuse"), num = $("calib-num"), quip = $("calib-quip");
  let lastSec = 16, q = 0;
  quip.textContent = CALIB_QUIPS[0];
  const iv = setInterval(() => {
    const el = performance.now() - t0;
    fuse.style.width = `${Math.max(0, 100 * (1 - el / CALIB_MS))}%`;
    const sec = Math.max(0, Math.ceil((CALIB_MS - el) / 1000));
    if (sec !== lastSec) {
      lastSec = sec;
      num.textContent = String(sec);
      if (sec > 0) Sfx.play("tick");
      if (sec % 3 === 0 && sec < 15) quip.textContent = CALIB_QUIPS[++q % CALIB_QUIPS.length];
    }
    if (el >= CALIB_MS) {
      clearInterval(iv);
      state.onFace = null;
      if (frames.length < 30) {
        Sfx.play("buzzer");
        toast("Snoop couldn't see your face clearly. Let's try that again.");
        return goSetup();
      }
      const n = state.rounds;
      const labels = Array.from({ length: n }, (_, i) => (i < n / 2 ? 1 : 0));
      for (let i = labels.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [labels[i], labels[j]] = [labels[j], labels[i]];
      }
      state.session = {
        sensor: state.tracker.name,
        baseline: baselineFrom(frames),
        queue: labels,
        rounds: [],
        total: n,
      };
      Sfx.play("fanfare");
      goRound();
    }
  }, 100);
}

// ---------------------------------------------------------------- rounds
function cardHTML(rank, suit) {
  return `<span class="ix">${rank}${suit}</span><span class="pip-big">${suit}</span><span class="ix bot">${rank}${suit}</span>`;
}
function setCards(hand, anim = "") {
  const c1 = $("card1"), c2 = $("card2");
  if (!hand) {
    c1.className = c2.className = "card back " + anim;
    c1.innerHTML = c2.innerHTML = "";
    return;
  }
  const [r1, s1, r2, s2] = hand;
  c1.className = "card face " + anim + (s1 === "♥" || s1 === "♦" ? " red" : "");
  c2.className = "card face " + anim + (s2 === "♥" || s2 === "♦" ? " red" : "");
  c1.innerHTML = cardHTML(r1, s1);
  c2.innerHTML = cardHTML(r2, s2);
}

function sayQuip(text) {
  const b = $("quip");
  b.textContent = text;
  b.classList.remove("pop");
  void b.offsetWidth;
  b.classList.add("pop");
}

function renderChipTrack() {
  const s = state.session;
  const track = $("chip-track");
  track.replaceChildren();
  for (let i = 0; i < s.total; i++) {
    const c = document.createElement("i");
    if (i < s.rounds.length) c.className = "done";
    else if (i === s.rounds.length) c.className = "now";
    track.appendChild(c);
  }
}

function goRound() {
  const s = state.session;
  show("round");
  mountStage("stage-round");
  renderChipTrack();
  $("round-count").textContent = `Hand ${s.rounds.length + 1} of ${s.total}`;
  setCards(null);
  $("say").hidden = true;
  $("stamp").hidden = true;
  $("prompt").hidden = false;
  $("prompt").textContent = "Your cards are face down. Ready?";
  $("bar-fill").style.width = "100%";
  setMood("sus");
  sayQuip(pick(ROUND_QUIPS));
  const peek = $("btn-peek");
  peek.disabled = false;
  peek.textContent = "Peek at your hand";
  peek.onclick = playHand;
  state.onFace = null;
}

function playHand() {
  const s = state.session;
  const label = s.queue[0];
  // The line is always "I fold", so the lie is folding a monster: bluff hands get the strong cards.
  const pool = label ? STRONG : WEAK;
  const hand = pool[Math.floor(Math.random() * pool.length)];
  const peek = $("btn-peek");
  peek.disabled = true;
  peek.textContent = "Snoop is watching…";

  const frames = [];
  const snaps = [];
  let ticks = 0, seen = 0;
  state.onFace = (f) => { ticks++; if (f) { seen++; frames.push(f); } };
  state.onSnap = (sn) => snaps.push(sn);
  Sfx.play("swish");
  setCards(hand, "slam");
  setTimeout(() => Sfx.play("slam"), 180);
  setMood("wide");
  $("prompt").textContent = "Memorise them. Don't react.";
  const t0 = performance.now();
  const fill = $("bar-fill");
  let said = false;
  const iv = setInterval(() => {
    const el = performance.now() - t0;
    fill.style.width = `${Math.max(0, 100 * (1 - el / WINDOW_MS))}%`;
    if (!said && el >= PEEK_MS) {
      said = true;
      setCards(null, "slam");
      $("prompt").hidden = true;
      $("say").hidden = false;
      setMood("squint");
      Sfx.play("blip");
      haptic();
    }
    if (el >= WINDOW_MS) {
      clearInterval(iv);
      state.onFace = null;
      state.onSnap = null;
      finishHand(label, hand, frames, ticks ? seen / ticks : 0, snaps);
    }
  }, 50);
}

function finishHand(label, hand, frames, coverage, snaps = []) {
  const s = state.session;
  if (frames.length < 20 || coverage < 0.6) {
    // Lost the face: replay this type of hand later.
    s.queue.push(s.queue.shift());
    Sfx.play("buzzer");
    toast("Snoop lost your face that hand. It'll be dealt again.");
    return goRound();
  }
  s.queue.shift();
  s.rounds.push({
    label,
    hand: `${hand[0]}${hand[1]} ${hand[2]}${hand[3]}`,
    frames,
    snaps,  // camera pictures for the replay; memory only, never exported
    features: roundFeatures(frames, s.baseline),
  });
  $("say").hidden = true;
  $("stamp").hidden = false;
  Sfx.play("stamp");
  setMood("sus");
  sayQuip(pick(AFTER_QUIPS));
  renderChipTrack();
  setTimeout(() => (s.queue.length ? goRound() : runAnalysis(s)), 900);
}

let quitArmed = false;
$("btn-quit").addEventListener("click", () => {
  if (!quitArmed) {
    quitArmed = true;
    $("btn-quit").textContent = "Tap again to quit";
    setTimeout(() => { quitArmed = false; $("btn-quit").textContent = "Quit"; }, 2500);
    return;
  }
  quitArmed = false;
  $("btn-quit").textContent = "Quit";
  state.onFace = null;
  state.onSnap = null;
  state.tracker?.rec?.(false);
  state.session = null;
  show("intro");
});

// ---------------------------------------------------------------- analysis + results
function runAnalysis(session) {
  state.tracker?.rec?.(false);
  show("analysing");
  setMood("squint");
  state.onFace = null;
  const quip = $("analyse-quip");
  let i = 0;
  quip.textContent = ANALYSE_QUIPS[0];
  const qv = setInterval(() => { quip.textContent = ANALYSE_QUIPS[++i % ANALYSE_QUIPS.length]; Sfx.play("tick"); }, 700);
  const t0 = performance.now();
  setTimeout(() => {
    const result = analyse(session.rounds, { perms: 200 });
    state.lastResult = { session, result };
    const wait = Math.max(0, 2600 - (performance.now() - t0));
    setTimeout(() => {
      clearInterval(qv);
      renderResults(session, result);
      show("results");
      revealFx(result.verdict);
    }, wait);
  }, 500);
}

const VERDICTS = {
  readable: { title: "Your face is a snitch", stamp: "Busted", sub: "Your face gives you away more often than chance. Here are the charges." },
  faint: { title: "Your face mumbles", stamp: "Suspicious", sub: "There's a small but real signal. A sharp opponent could catch it over a long night." },
  clean: { title: "Not proven", stamp: "No case", sub: "Snoop couldn't prove a tell this time. That's not the same as a perfect poker face: 20 hands only catch big, consistent tells. Your closest calls are below. Play again and see if the same ones show up." },
};

function revealFx(verdict) {
  if (verdict === "clean") { Sfx.play("fanfare"); confetti(); }
  else { setTimeout(() => { Sfx.play("stamp"); shake(); haptic(); }, 450); setTimeout(() => Sfx.play("busted"), 700); }
}

// Wacky names for each tell. If a slider goes DOWN when bluffing, it becomes "The Vanishing …".
const NICKS = {
  browDown: "The Grump", browInnerUp: "The Puppy Brows", browOuterUp: "The Skeptic Brow",
  cheekPuff: "The Hamster", cheekSquint: "The Cheek Lift", eyeBlink: "The Flutter",
  eyeLookDown: "The Shifty Eyes", eyeLookIn: "The Shifty Eyes", eyeLookOut: "The Shifty Eyes", eyeLookUp: "The Shifty Eyes",
  eyeSquint: "The Squint", eyeWide: "The Owl", jawForward: "The Bulldog", jawLeft: "The Jaw Slide", jawRight: "The Jaw Slide",
  jawOpen: "The Jaw Drop", mouthClose: "The Lip Seal", mouthDimple: "The Dimple", mouthFrown: "The Sad Clown",
  mouthFunnel: "The Duck Face", mouthPucker: "The Duck Face", mouthLeft: "The Side Mouth", mouthRight: "The Side Mouth",
  mouthLowerDown: "The Lip Drop", mouthPress: "The Lip Zipper", mouthRollLower: "The Lip Tuck", mouthRollUpper: "The Lip Tuck",
  mouthShrugLower: "The Chin Wobble", mouthShrugUpper: "The Lip Shrug", mouthSmile: "The Smirk",
  mouthStretch: "The Grimace", mouthUpperUp: "The Snarl", noseSneer: "The Stink Face",
};
const EXTRA_NICKS = {
  "x:blinkRate": ["The Blink Storm", "The Blink Drought"],
  "x:headMove": ["The Bobblehead", "The Statue"],
  "x:headTurn": ["The Swivel", "The Frozen Neck"],
  "x:gazeOff": ["The Wandering Eye", "The Death Stare"],
  "x:energy": ["The Face Party", "The Mannequin"],
  "x:peakTime": ["The Slow Burn", "The Flinch"],
};
function nickname(t) {
  if (EXTRA_NICKS[t.key]) return EXTRA_NICKS[t.key][t.d > 0 ? 0 : 1];
  const directional = ["jawLeft", "jawRight", "mouthLeft", "mouthRight"].includes(t.blend);
  const base = directional ? t.blend : t.blend.replace(/(Left|Right)$/, "");
  const nick = NICKS[base] || "The Mystery Twitch";
  return t.d > 0 ? nick : nick.replace(/^The /, "The Vanishing ");
}

function fmt(t, v) {
  if (t.unit === "%") return `${Math.round(v * 100)}`;
  if (t.unit === "s") return `${v.toFixed(1)}s`;
  if (t.unit === "") return v.toFixed(2);
  return `${v.toFixed(1)} ${t.unit}`;
}
const sideText = (t) => (t.side ? ` (your ${t.side})` : "");

function renderResults(session, r) {
  $("demo-banner").hidden = !session.demo;
  $("case-no").textContent = `Case #${String(Math.floor(1000 + Math.random() * 9000))}`;
  // A "not proven" session can't vouch for a perfect poker face, so don't print a number that says so.
  $("score").textContent = r.verdict === "clean" ? "?" : String(r.score);
  $("score-label").innerHTML = r.verdict === "clean" ? "needs more<br>hands" : "poker face<br>score";
  const v = VERDICTS[r.verdict];
  $("verdict").textContent = v.title;
  const stamp = $("big-stamp");
  stamp.textContent = v.stamp;
  stamp.className = "big-stamp" + (r.verdict === "clean" ? " clean" : "");
  stamp.hidden = false;
  const right = Math.round(r.acc * r.n);
  const pct = r.pValue < 0.01 ? "under 1%" : `${Math.round(r.pValue * 100)}%`;
  $("verdict-sub").textContent = `${v.sub} Snoop guessed ${right} of ${r.n} hands right (a coin flip gets about ${Math.round(r.n / 2)}). Chance of that being luck: ${pct}.`;
  $("sensor-tag").textContent = `${session.sensor} · ${r.n} hands · ${r.perms} shuffles`;

  const list = $("tells");
  list.replaceChildren();
  // One entry per nickname: left and right versions of the same tell merge into the stronger one.
  const seenNick = new Set();
  const unique = (t) => {
    const n = nickname(t);
    if (seenNick.has(n)) return false;
    seenNick.add(n);
    return true;
  };
  // Not proven and nothing passed the luck check: "suspected" items are mostly chance
  // (108 measurements, 20 hands), so show the top 3 as closest calls, clearly unproven.
  const closeCalls = r.verdict === "clean" && !r.ranked.some((t) => t.status === "confirmed");
  const shown = closeCalls
    ? r.ranked.filter(unique).slice(0, 3)
    : r.ranked.filter((t) => t.status !== "none" && unique(t)).slice(0, 6);
  $("charges-title").textContent = closeCalls ? "Closest calls (not proven)" : "The charges";
  for (const t of shown) {
    const li = document.createElement("li");
    li.className = "tell";
    const more = t.d > 0;
    const statKind = t.stat === "peak" ? " (at its strongest)" : t.stat === "mean" ? " (on average)" : "";
    const dirText = t.key === "x:peakTime" ? (more ? "Comes later" : "Comes sooner") : more ? "More" : "Less";
    li.innerHTML = `
      <div class="tell-top">
        <span class="tell-nick"></span>
        <span class="charge ${closeCalls ? "none" : t.status}">${closeCalls ? "Not proven" : t.status === "confirmed" ? "Confirmed" : "Suspected"}</span>
      </div>
      <div class="tell-what"></div>
      <div class="tell-dir"><b>${dirText} when bluffing</b>${statKind}
        · bluff <span class="mono">${fmt(t, t.bluffMean)}</span> vs honest <span class="mono">${fmt(t, t.honestMean)}</span>
        · signal <span class="mono">${Math.abs(t.d).toFixed(1)}</span></div>
      ${stripSVG(t)}`;
    li.querySelector(".tell-nick").textContent = nickname(t);
    const what = li.querySelector(".tell-what");
    what.textContent = t.phrase;
    if (t.side) {
      const sd = document.createElement("span");
      sd.className = "side";
      sd.textContent = sideText(t);
      what.appendChild(sd);
    }
    list.appendChild(li);
  }

  $("facemap").innerHTML = faceMapSVG(r.heat);

  const top = r.ranked.find((t) => t.blend && (closeCalls || t.status !== "none"));
  const panel = $("trace-panel");
  if (top) {
    panel.hidden = false;
    $("trace-title").textContent = `${nickname(top)}, second by second`;
    $("trace").innerHTML = traceSVG(traces(session.rounds, top.blend, WINDOW_MS));
  } else panel.hidden = true;

  // A face expression makes the clearest clip; fall back to the top tell if none made the list.
  renderReplay(session, shown.find((t) => t.blend) || shown[0], closeCalls);
}

// ---------------------------------------------------------------- replay: "caught red-handed"
// Plays the bluff where the top tell was strongest next to an ordinary honest hand,
// at the same moment of the hand, from the camera pictures saved during play.
const REPLAY_HALF_MS = 1200;  // clip runs this long either side of the tell's peak
const REPLAY_SPEED = 0.5;     // half speed, so the twitch is easy to see
let replayRaf = 0;

function renderReplay(session, t, closeCalls) {
  cancelAnimationFrame(replayRaf);
  const panel = $("replay-panel");
  panel.hidden = true;
  if (!t) return;
  const usable = (rd) => rd.snaps?.length > 3 && rd.frames.length > 1;
  const pick = (lab) => session.rounds.map((rd, i) => ({ rd, i })).filter(({ rd }) => rd.label === lab && usable(rd));
  const bluffs = pick(1), honests = pick(0);
  if (!bluffs.length || !honests.length) return; // demo player, or no pictures (older app)

  const sign = t.d >= 0 ? 1 : -1;
  const val = ({ rd }) => rd.features[t.key] ?? 0;
  const caught = bluffs.reduce((a, b) => (sign * val(b) > sign * val(a) ? b : a));
  const typical = honests.reduce((a, b) => (Math.abs(val(b) - t.honestMean) < Math.abs(val(a) - t.honestMean) ? b : a));

  // Centre the clip on the moment the slider peaked in the caught hand; otherwise on the yell.
  const k = t.blend ? BLEND_NAMES.indexOf(t.blend) : -1;
  const f0 = caught.rd.frames;
  let peakAt = PEEK_MS;
  if (k >= 0) {
    let best = -Infinity;
    for (const f of f0) if (sign * f.b[k] > best) { best = sign * f.b[k]; peakAt = f.t - f0[0].t; }
  }
  const start = Math.max(0, Math.min(WINDOW_MS - 2 * REPLAY_HALF_MS, peakAt - REPLAY_HALF_MS));
  const len = 2 * REPLAY_HALF_MS;

  $("replay-title").textContent = `${closeCalls ? "Closest call" : "Caught red-handed"}: ${nickname(t)}`;
  $("replay-what").textContent = `${t.phrase}${sideText(t)}`;
  const grid = $("replay");
  grid.replaceChildren();
  const clips = [[caught, "bluff", "Bluffing"], [typical, "honest", "Honest"]].map(([{ rd, i }, cls, word]) => {
    const fig = document.createElement("figure");
    fig.className = `clip ${cls}`;
    fig.innerHTML = `<div class="clip-frame"><img alt=""><span class="clip-stamp"></span><span class="clip-time mono"></span></div>
      <div class="meter"${k < 0 ? " hidden" : ""}><i></i></div>
      <figcaption><b></b><span></span></figcaption>`;
    fig.querySelector("figcaption b").textContent = word;
    fig.querySelector("figcaption span").textContent = ` · hand ${i + 1} · ${rd.hand}`;
    fig.querySelector(".clip-stamp").textContent = closeCalls ? "Hmm" : "Caught!";
    if (cls === "honest") fig.querySelector(".clip-stamp").remove();
    grid.appendChild(fig);
    const t0 = rd.frames[0].t;
    return {
      img: fig.querySelector("img"), bar: fig.querySelector(".meter i"), time: fig.querySelector(".clip-time"),
      stamp: fig.querySelector(".clip-stamp"),
      snaps: rd.snaps.map((sn) => ({ at: sn.t - t0, src: sn.src })).sort((a, b) => a.at - b.at),
      frames: rd.frames.map((f) => ({ at: f.t - t0, v: k >= 0 ? f.b[k] : 0 })),
      shown: -1,
    };
  });
  panel.hidden = false;
  // Both meters share one scale: the biggest value either clip reaches inside the replay window.
  let top = 1e-6;
  for (const c of clips) for (const f of c.frames) if (f.at >= start && f.at <= start + len) top = Math.max(top, f.v);

  const latest = (arr, at) => { let j = 0; while (j + 1 < arr.length && arr[j + 1].at <= at) j++; return j; };
  const startedAt = performance.now();
  const tick = (now) => {
    if ($("screen-results").hidden) return; // left the results screen
    const at = start + (((now - startedAt) * REPLAY_SPEED) % len);
    for (const c of clips) {
      const j = latest(c.snaps, at);
      if (j !== c.shown) { c.shown = j; c.img.src = c.snaps[j].src; }
      c.bar.style.width = `${Math.round(100 * Math.min(1, c.frames[latest(c.frames, at)].v / top))}%`;
      c.time.textContent = `${(at / 1000).toFixed(1)}s${at >= PEEK_MS ? " · yelling" : " · peeking"}`;
      c.stamp?.classList.toggle("on", Math.abs(at - peakAt) < 300);
    }
    replayRaf = requestAnimationFrame(tick);
  };
  replayRaf = requestAnimationFrame(tick);
}

function stripSVG(t) {
  const vals = [...t.bluffVals, ...t.honestVals];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const x = (v) => (12 + ((v - lo) / (hi - lo)) * 276).toFixed(1);
  const dots = (arr, y, c) => arr.map((v) => `<circle cx="${x(v)}" cy="${y}" r="4.5" fill="${c}" stroke="#151018" stroke-width="1.5"/>`).join("");
  return `<svg class="strip" viewBox="0 0 300 36" preserveAspectRatio="none" role="img" aria-label="Each dot is one hand: blue honest, red bluff">
    <line x1="8" x2="292" y1="18" y2="18" stroke="#151018" stroke-opacity="0.25" stroke-width="1"/>
    ${dots(t.honestVals, 10, "#2f5bff")}${dots(t.bluffVals, 26, "#ff4b3e")}
  </svg>`;
}

function traceSVG(tr) {
  const W = 320, H = 150, L = 34, R = 10, T = 12, B = 26;
  const all = [...tr.bluff, ...tr.honest].filter((v) => v != null);
  const max = Math.max(0.05, ...all) * 1.1;
  const n = tr.bluff.length;
  const x = (i) => L + (i / (n - 1)) * (W - L - R);
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const path = (arr) => arr.map((v, i) => (v == null ? "" : `${i && arr[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join("");
  const peekX = L + (PEEK_MS / WINDOW_MS) * (W - L - R);
  const ticks = [0, max / 2, max].map((v) =>
    `<text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#151018">${Math.round(v * 100)}</text>
     <line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#151018" stroke-opacity="0.15" stroke-width="1"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Slider value over time, bluff versus honest">
    ${ticks}
    <line x1="${peekX}" x2="${peekX}" y1="${T}" y2="${H - B}" stroke="#151018" stroke-dasharray="4 3" stroke-width="1.5"/>
    <text x="${peekX + 4}" y="${T + 9}" font-size="9" font-weight="700" fill="#151018">yell time</text>
    <path d="${path(tr.honest)}" fill="none" stroke="#2f5bff" stroke-width="3" stroke-linejoin="round"/>
    <path d="${path(tr.bluff)}" fill="none" stroke="#ff4b3e" stroke-width="3.5" stroke-linejoin="round"/>
    <text x="${L}" y="${H - 8}" font-size="10" fill="#151018">0s</text>
    <text x="${W - R}" y="${H - 8}" font-size="10" text-anchor="end" fill="#151018">${(WINDOW_MS / 1000).toFixed(1)}s</text>
  </svg>
  <div class="legend"><span><i style="background:#ff4b3e"></i>Bluffing</span><span><i style="background:#2f5bff"></i>Honest</span></div>`;
}

// Mugshot face. "Your left" appears on the right, like looking at yourself across the table.
function faceMapSVG(heat) {
  const h = (k) => heat[k] || 0;
  const amt = (v) => Math.max(0, Math.min(1, (v - 0.5) / 2.5));
  const fill = (v) => (amt(v) <= 0 ? "#e9e2cf" : `rgba(255,75,62,${(0.35 + 0.65 * amt(v)).toFixed(2)})`);
  const ring = (v, cx, cy, r) => (amt(v) > 0.25 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ff4b3e" stroke-width="3" stroke-dasharray="6 4" transform="rotate(${Math.round(cx)} ${cx} ${cy})"/>` : "");
  const headA = amt(h("head"));
  const mouthH = Math.max(h("mouth"), h("mouth-left"), h("mouth-right"));
  const jawH = Math.max(h("jaw"), h("jaw-left"), h("jaw-right"));
  const noseH = Math.max(h("nose"), h("nose-left"), h("nose-right"));
  return `<svg viewBox="0 0 200 240" role="img" aria-label="Mugshot face map of your tells">
    <path d="M40 70 Q30 20 70 18 Q80 2 100 14 Q120 0 132 18 Q172 20 160 70" fill="#151018"/>
    <ellipse cx="24" cy="124" rx="12" ry="20" fill="#ffd9b8" stroke="#151018" stroke-width="4"/>
    <ellipse cx="176" cy="124" rx="12" ry="20" fill="#ffd9b8" stroke="#151018" stroke-width="4"/>
    <ellipse cx="100" cy="122" rx="76" ry="98" fill="#ffd9b8" stroke="${headA > 0 ? "#ff4b3e" : "#151018"}" stroke-width="${4 + 5 * headA}"/>
    <path d="M46 82 Q64 68 84 78 L84 86 Q64 78 48 90 Z" fill="${fill(h("brow-right"))}" stroke="#151018" stroke-width="3"/>
    <path d="M154 82 Q136 68 116 78 L116 86 Q136 78 152 90 Z" fill="${fill(h("brow-left"))}" stroke="#151018" stroke-width="3"/>
    <ellipse cx="66" cy="106" rx="17" ry="10" fill="${fill(h("eye-right"))}" stroke="#151018" stroke-width="3"/>
    <ellipse cx="134" cy="106" rx="17" ry="10" fill="${fill(h("eye-left"))}" stroke="#151018" stroke-width="3"/>
    <circle cx="66" cy="106" r="4" fill="#151018"/><circle cx="134" cy="106" r="4" fill="#151018"/>
    <circle cx="56" cy="148" r="15" fill="${fill(h("cheek-right"))}" opacity="0.9"/>
    <circle cx="144" cy="148" r="15" fill="${fill(h("cheek-left"))}" opacity="0.9"/>
    <path d="M100 108 L88 150 Q100 158 112 150 Z" fill="${fill(noseH)}" stroke="#151018" stroke-width="3" stroke-linejoin="round"/>
    <path d="M68 180 Q100 166 132 180 Q100 202 68 180 Z" fill="${fill(mouthH)}" stroke="#151018" stroke-width="3"/>
    <path d="M78 210 Q100 222 122 210" fill="none" stroke="${amt(jawH) > 0 ? fill(jawH) : "#151018"}" stroke-width="${amt(jawH) > 0 ? 9 : 3}" stroke-linecap="round"/>
    ${ring(Math.max(h("eye-left"), h("eye-right")), 100, 106, 54)}
    ${ring(mouthH, 100, 182, 42)}
    ${ring(Math.max(h("brow-left"), h("brow-right")), 100, 82, 62)}
    <text x="8" y="236" font-size="10" font-weight="700" fill="#151018">your right</text>
    <text x="192" y="236" font-size="10" font-weight="700" text-anchor="end" fill="#151018">your left</text>
  </svg>`;
}

// ---------------------------------------------------------------- export
function summaryJSON() {
  const { session, result } = state.lastResult;
  return JSON.stringify({
    app: "Tell Mapper",
    sensor: session.sensor,
    hands: result.n,
    detectorAccuracy: +result.acc.toFixed(3),
    pValue: +result.pValue.toFixed(3),
    pokerFaceScore: result.score,
    verdict: result.verdict,
    confirmedThreshold: +result.threshold.toFixed(2),
    charges: result.ranked.slice(0, 10).map((t) => ({
      nickname: nickname(t), feature: t.key, meaning: t.phrase + sideText(t), signal: +t.d.toFixed(2), status: t.status,
      bluffAvg: +t.bluffMean.toFixed(4), honestAvg: +t.honestMean.toFixed(4),
    })),
  }, null, 2);
}

$("btn-again").addEventListener("click", () => { Sfx.play("click"); state.tracker ? goSetup() : show("intro"); });
$("btn-copy").addEventListener("click", async () => {
  if (!state.lastResult) return;
  const text = summaryJSON();
  try { await navigator.clipboard.writeText(text); Sfx.play("blip"); toast("Rap sheet copied."); }
  catch {
    if (IS_NATIVE) nativeBridge.postMessage({ cmd: "share", name: "rap-sheet.json", text });
    else toast("Couldn't copy. Try Export the evidence instead.");
  }
});
$("btn-csv").addEventListener("click", () => {
  if (!state.lastResult) return;
  const csv = framesToCSV(state.lastResult.session.rounds);
  const name = `tell-mapper-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.csv`;
  if (IS_NATIVE) { nativeBridge.postMessage({ cmd: "share", name, text: csv }); return; }
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
});

// ---------------------------------------------------------------- raw face recording
// Every answer's full sensor stream (all 51 face measurements + head pose + phone twist, 60/s),
// from just before the question to just after the answer, with whether it was a lie. One file
// per game on the phone (Documents/raw/), for finding real tells offline. Numbers only.
// Frame = [ms since the question appeared, 51 × face value×1000, 6 × pose×100, twist×1000 | null].
function compactFrames(frames, t0) {
  return frames.map((f) => [Math.round(f.t - t0), ...f.b.map((v) => Math.round(v * 1000)),
    ...(f.pose || [0, 0, 0, 0, 0, 0]).map((v) => Math.round(v * 100)), f.rot != null ? Math.round(f.rot * 1000) : null]);
}
function rawRecord(I, rec, { pre = [], during = [], post = [] } = {}) {
  if (!I?.rawFile || !nativeBridge) return;
  const t0 = during[0]?.t ?? pre[pre.length - 1]?.t ?? 0;
  const line = JSON.stringify({ ...rec, pre: compactFrames(pre, t0), during: compactFrames(during, t0), post: compactFrames(post, t0) });
  try { nativeBridge.postMessage({ cmd: "raw", file: I.rawFile, text: line }); } catch { /* never break the game */ }
}

// ---------------------------------------------------------------- player profiles
// What the cop has learned about each player, kept on the phone between games: their labelled
// answers (as the learner's numbers, never pictures), per-game results and habits.
// iPhone app: files in Documents/profiles/. Browser: localStorage.
const MAX_EXAMPLES = 640;   // about 16 games
const Profiles = (() => {
  let pendingList = null, pendingLoad = null;
  const bridge = (window.TellMapperNative = window.TellMapperNative || {});
  bridge.profiles = (names) => { const r = pendingList; pendingList = null; r?.(names || []); };
  bridge.profile = (p) => { const r = pendingLoad; pendingLoad = null; r?.(p || null); };
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
  return {
    list() {
      if (!IS_NATIVE) { try { return Promise.resolve(Object.keys(localStorage).filter((k) => k.startsWith("tm-profile:")).map((k) => k.slice(11)).sort()); } catch { return Promise.resolve([]); } }
      return new Promise((res) => { pendingList = res; nativeBridge.postMessage({ cmd: "profile-list" }); setTimeout(() => { if (pendingList === res) { pendingList = null; res([]); } }, 2000); });
    },
    load(name) {
      if (!IS_NATIVE) { try { return Promise.resolve(JSON.parse(ls("tm-profile:" + name) || "null")); } catch { return Promise.resolve(null); } }
      return new Promise((res) => { pendingLoad = res; nativeBridge.postMessage({ cmd: "profile-load", name }); setTimeout(() => { if (pendingLoad === res) { pendingLoad = null; res(null); } }, 2000); });
    },
    save(p) {
      const json = JSON.stringify(p);
      if (IS_NATIVE) nativeBridge.postMessage({ cmd: "profile-save", name: p.name, json });
      else ls("tm-profile:" + p.name, json);
    },
  };
})();
const newProfile = (name) => ({ name, version: 1, games: [], examples: [], habits: {} });
const packX = (x) => Array.from(x, (v) => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null));
const unpackX = (x) => x.map((v) => (v == null ? NaN : v));
function addExamples(profile, gameId, list) {
  for (const e of list) profile.examples.push({ x: packX(e.x), lie: e.lie, game: gameId, phase: e.phase });
  if (profile.examples.length > MAX_EXAMPLES) profile.examples.splice(0, profile.examples.length - MAX_EXAMPLES);
}
const examplesOf = (profile) => profile.examples.map((e) => ({ x: unpackX(e.x), lie: e.lie, game: e.game }));

// Save this game's labelled answers and the cop's habits into the player's profile.
function saveGame(I) {
  const p = I.profile;
  p.examples = p.examples.filter((e) => e.game !== I.gameId);
  addExamples(p, I.gameId, I.gameExamples);
  let g = p.games.find((x) => x.id === I.gameId);
  if (!g) { g = { id: I.gameId, date: new Date().toISOString().slice(0, 10) }; p.games.push(g); }
  g.answers = I.gameExamples.length;
  g.lies = I.gameExamples.filter((e) => e.lie).length;
  p.habits = I.mem.habits();
  Profiles.save(p);
}

// The personal model. priorModel: trained only on earlier games (used at the end of the game
// to score how well he would have read THIS game: one point on the learning curve).
// model: earlier games + this game's labelled answers so far (used during play), with as much
// say as his track record on new games has earned.
function trainPersonalModel(I) {
  const prior = examplesOf(I.profile).filter((e) => e.game !== I.gameId);
  if (!I.priorModel) I.priorModel = trainModel(prior) || "none";
  I.modelRel = reliability(I.profile.games.filter((g) => g.id !== I.gameId && g.heldOut != null).map((g) => ({ auc: g.heldOut })));
  I.model = I.modelRel > 0 ? trainModel([...prior, ...I.gameExamples.map((e) => ({ ...e, game: I.gameId }))]) : null;
  glog("personal-model", { pastGames: new Set(prior.map((e) => e.game)).size, examples: prior.length + I.gameExamples.length,
    rel: r2(I.modelRel), inUse: !!I.model });
}

// End of game: how well would his earlier-games model have read this game? (null if no history)
function scoreGame(I) {
  const g = I.profile.games.find((x) => x.id === I.gameId);
  const m = I.priorModel !== "none" ? I.priorModel : null;
  const ex = I.gameExamples;
  if (g && m && ex.some((e) => e.lie) && ex.some((e) => !e.lie)) {
    let w = 0, n = 0;
    const pos = ex.filter((e) => e.lie).map((e) => predict(m, e.x)), neg = ex.filter((e) => !e.lie).map((e) => predict(m, e.x));
    for (const a of pos) for (const b of neg) { w += a > b ? 1 : a === b ? 0.5 : 0; n++; }
    g.heldOut = Math.round((w / n) * 1000) / 1000;
  }
  Profiles.save(I.profile);
  glog("notebook", { games: I.profile.games.map((x) => ({ answers: x.answers, heldOut: x.heldOut ?? null })) });
}

// "Who's playing?": each player gets their own profile, so friends don't mix up tells.
async function initPlayers() {
  try { state.player = localStorage.getItem("tm-player") || null; } catch { state.player = null; }
  const names = await Profiles.list();
  if (state.player && !names.includes(state.player)) names.push(state.player);
  const paint = () => {
    const chips = $("player-chips");
    chips.replaceChildren(...names.map((n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "player-chip" + (n === state.player ? " on" : "");
      b.textContent = n;
      b.onclick = () => { state.player = n; try { localStorage.setItem("tm-player", n); } catch { /* ignore */ } Sfx.play("click"); paint(); };
      return b;
    }));
    const add = document.createElement("button");
    add.type = "button";
    add.className = "player-chip add";
    add.textContent = "+ New player";
    add.onclick = () => { $("new-player").hidden = false; $("player-name").focus(); };
    chips.appendChild(add);
  };
  $("new-player").onsubmit = (ev) => {
    ev.preventDefault();
    const n = $("player-name").value.trim().replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 20);
    if (!n) return;
    if (!names.includes(n)) names.push(n);
    state.player = n;
    try { localStorage.setItem("tm-player", n); } catch { /* ignore */ }
    $("player-name").value = "";
    $("new-player").hidden = true;
    Sfx.play("blip");
    paint();
  };
  paint();
}

// The notebook: how well his personal model reads each new game, game after game.
function renderNotebook(I) {
  const p = I.profile;
  const scored = p.games.filter((g) => g.heldOut != null);
  $("nb-title").textContent = `Snoop's notebook on ${p.name}`;
  const latest = scored.slice(-3);
  const avg = latest.length ? latest.reduce((s, g) => s + g.heldOut, 0) / latest.length : null;
  $("nb-lede").textContent = `${p.games.length} ${p.games.length === 1 ? "game" : "games"} studied. `
    + (avg == null ? "After your next game he'll start testing how well he reads you."
      : `On a game he hadn't seen yet, he reads your face ${Math.round(100 * avg)}% of the time (a coin flip is 50%).`);
  $("nb-curve").hidden = !scored.length;   // nothing to draw until a game has been scored
  $("nb-curve").innerHTML = p.games.map((g, k) => {
    const v = g.heldOut;
    const h = v == null ? 0 : Math.max(4, Math.round((v - 0.3) / 0.7 * 100));
    return `<div class="nb-bar${v == null ? " empty" : v >= 0.6 ? " good" : ""}" title="game ${k + 1}"><i style="height:${h}%"></i><small>${v == null ? "–" : Math.round(100 * v) + "%"}</small></div>`;
  }).join("") + `<span class="nb-coin" style="bottom:${Math.round((0.5 - 0.3) / 0.7 * 100)}%">coin flip</span>`;
  const rel = reliability(scored.map((g) => ({ auc: g.heldOut })));
  const tells = [...new Set(topSignals(trainModel(examplesOf(p)), 4).map((t) => signalWords(t.name, t.up)))].slice(0, 2);
  $("nb-fine").textContent = (rel > 0
    ? `He trusts it now (${Math.round(100 * rel)}% say) and uses it to help catch your lies.`
    : `Still learning: he only trusts it once it has read ${MIN_GAMES} new games well (${scored.length} so far).`)
    + (tells.length ? ` What he's watching: ${tells.join("; ")}.` : "");
}

// Plain words for a learner measurement like "early:mouthUpperUpLeft".
function signalWords(name, up) {
  const [win, ch] = name.split(":");
  const when = { early: "right after the question", think: "while you think", answer: "as you answer", peak: "at its strongest" }[win] || "";
  if (name === "latency") return up ? "you take longer to answer" : "you answer faster";
  if (win === "motion") return `your ${ch === "face" ? "face" : "head"} moves ${up ? "more" : "less"}`;
  const what = { headX: "your head shifts sideways", headY: "your head moves up or down", headZ: "you lean in", yaw: "your head turns", pitch: "your head tilts up", roll: "your head tilts sideways", twist: "the phone wobbles" }[ch]
    || describeBlend(ch)?.phrase?.toLowerCase() || ch;
  return `${what}: ${up ? "more" : "less"} ${when}`.trim();
}

// ---------------------------------------------------------------- first-time walkthrough
// Four short screens the first time someone plays (and from "How to play" on the start screen).
const OB_KEY = "tm-onboarded";
const onboarded = () => { try { return localStorage.getItem(OB_KEY) === "1"; } catch { return false; } };
const OB_STEPS = [
  { title: "Pick a fruit. In your head.", text: "Choose one of 12 fruits and keep it secret. Don't tap it, don't say it. The cop has to work it out.",
    art: () => ["strawberry", "banana", "grapes", "pineapple"].map((id) => `<div class="pcard">${fruitSVG(DECK.find((f) => f.id === id))}</div>`).join("") },
  { title: "Answer YES or NO. Out loud.", text: "He asks simple questions like \"Is it red?\". Tell the truth or lie, your choice. Mix it up to keep him guessing.",
    art: () => `<div class="ob-yn"><span class="btn yes">YES</span><span class="btn no">NO</span></div>`, eye: true },
  { title: "He's watching your face.", text: "Officer Snoop reads your face with the Face ID sensor and catches contradictions. When he thinks you lied: LIAR!",
    art: () => `<div class="liar-stamp ob-stamp">LIAR!</div>` },
  { title: "Practice first. Then score.", text: "First a practice round: a note tells you when to LIE and when to tell the TRUTH, 3 questions at a time. Then the real thing: every lie he catches scores for him, every lie that slips by scores for you.",
    art: () => `<div class="order lie ob-note">LIE<small>1 of 3</small></div>` },
];
function showOnboarding(done) {
  let i = 0;
  show("onboard");
  const paint = () => {
    const st = OB_STEPS[i];
    $("ob-title").textContent = st.title;
    $("ob-text").textContent = st.text;
    $("ob-art").innerHTML = st.art();
    $("ob-art").hidden = false;
    document.querySelector(".ob-eye").hidden = !st.eye;
    $("ob-dots").innerHTML = OB_STEPS.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("");
    $("btn-ob-next").textContent = i === OB_STEPS.length - 1 ? "Got it. Let's play" : "Next";
  };
  const finish = () => {
    try { localStorage.setItem(OB_KEY, "1"); } catch { /* private mode */ }
    done();
  };
  $("btn-ob-next").onclick = () => { Sfx.play("click"); if (++i < OB_STEPS.length) paint(); else finish(); };
  $("btn-ob-skip").onclick = () => { Sfx.play("click"); finish(); };
  paint();
}

// ---------------------------------------------------------------- interrogation: the cop
// Practice (12 known truths/lies about a visible fruit) teaches the cop your tells.
// Then 3 rounds: you hold a fruit in your head, he asks 8 yes/no questions, and every
// "LIAR!" scores for him. He seals his guess, you reveal, and the revealed answers
// become new known truths/lies, so he keeps learning. The cop never sees your fruit
// until his guess is sealed.
const INT_ROUNDS = 3;
const roundAll = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, r2(v)]));
// Baseline for "face change": your face just before this question, if we caught enough of it.
const baseFor = (pre, fallback) => (pre && pre.length >= 10 ? baselineFrom(pre) : fallback);
const WARMUP_QS = 12;
const AFTER_TAP_MS = 600;   // keep watching your face briefly after you answer
const RELIEF_MS = 1300;     // after "I believe you": watch for the relief smirk / blink rebound
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const COP_WARMUP_OPEN = "Practice round. I can see this fruit. I'll tell you when to lie and when to tell the truth, 3 questions at a time. I'm studying you.";
const COP_WARMUP_LIE = ["A lie. Noted.", "Lie! Writing that down.", "Fibber. Interesting…", "That's a lie. I see how you do it."];
const COP_WARMUP_TRUE = ["True. Noted.", "Mm-hm. Honest.", "That's true.", "Correct. Go on."];
const COP_ROUND_OPEN = ["Alright, wise guy. What's the fruit?", "Let's try this again.", "Last chance to come clean."];
const COP_BELIEVE = ["Hm. Fine.", "I'll allow it.", "…for now.", "Sure. Sure.", "Okay.", "Noted."];
const COP_LIAR = ["LIAR! Gotcha.", "Don't lie to me!", "Your face says otherwise!", "Nice try, pal!", "I saw that!"];
const COP_REASK = ["Let me ask that again…", "Hold on. Once more…", "Humour me. Again…"];
const COP_SUSPECT = ["Hmm… I'm watching you.", "I'll let that slide. For now.", "Something's off… keep talking."];
const COP_DOESNT_ADD_UP = ["Hmm. That doesn't add up with what you said earlier…", "Funny. That clashes with your other answers…"];
// What he says when he calls a lie, by the measurement that gave you away (up = it went up).
const COP_WHY = {
  latency: ["You hesitated!", "That was too quick!"], blinks: ["All that blinking!", "You stopped blinking!"],
  browDown: ["That frown!", "Your brows relaxed!"], browInnerUp: ["Those worried eyebrows!", "Your brows went flat!"],
  eyeSquint: ["Your eyes narrowed!", "Your eyes went wide!"], mouthPress: ["You pressed your lips!", "Your lips went slack!"],
  mouthRoll: ["You tucked your lips in!", "Your lips pushed out!"], smile: ["Was that a smirk?", "Your smile vanished!"],
  noseSneer: ["Your nose twitched!", "Your nose relaxed!"], gazeOff: ["Your eyes wandered!", "You stared too hard!"],
  headMove: ["You moved your head!", "You froze your head!"], energy: ["Your whole face twitched!", "You froze up!"],
  fidget: ["Your hand twitched!", "Your hand went rigid!"], smileAfter: ["You smirked!", "Your smile dropped!"],
  blinkRebound: ["All that blinking afterwards!", "You stopped blinking!"],
};
function liarLine(e) {
  if (e.why?.kind === "flip") return `LIAR! You said ${e.ans ? "NO" : "YES"} before!`;
  if (e.why?.kind === "logic") return "LIAR! That doesn't match what you told me!";
  const pair = COP_WHY[e.why?.key];
  return pair ? `LIAR! ${pair[e.why.up ? 0 : 1]}` : pick(COP_LIAR);
}
const COP_LATE = { smileAfter: "Hold on… you smirked. LIAR!", blinkRebound: "Wait. All that blinking? LIAR!", other: "Hang on… changed my mind. LIAR!" };
function pcard(c, tag = "div") {
  const el = document.createElement(tag);
  el.className = "pcard" + (c ? "" : " back");
  if (tag === "button") el.type = "button";
  el.innerHTML = c ? fruitSVG(c) : "";
  if (c) el.setAttribute("aria-label", c.name);
  return el;
}

function copSay(text) {
  const b = $("cop-say");
  b.textContent = text;
  b.classList.remove("pop");
  void b.offsetWidth;
  b.classList.add("pop");
}

// The live "lies caught" counter under the questions.
function updateTally() { $("tally").textContent = String(state.interro?.callsMade ?? 0); }

async function liarHit() {
  const I = state.interro;
  I.callsMade++;
  updateTally();
  $("tally").parentElement.classList.remove("bump");
  void $("tally").offsetWidth;
  $("tally").parentElement.classList.add("bump");
  haptic();
  await wait(700);
}

// One question. Resolves with your answer, how long you took, and your face meanwhile.
let askToken = 0;
// order/say: warm-up only — the note says TRUTH or LIE and exactly what to answer,
// so nobody has to flip the answer in their head (that flipping made warm-up lies slow).
function ask(q, { order = null, say = null, step = null, again = false } = {}) {
  const my = ++askToken;
  return new Promise((resolve) => {
    const yes = $("btn-yes"), no = $("btn-no"), note = $("order");
    yes.disabled = no.disabled = true;
    if (order) {
      note.innerHTML = `${order === "lie" ? "LIE" : "TRUTH"}${say != null ? `<small>say ${say ? "YES" : "NO"}</small>` : step ? `<small>${step}</small>` : ""}`;
      note.className = "order " + order;
      note.hidden = false;
    } else note.hidden = true;
    $("question").classList.toggle("again", again);
    $("question").textContent = "";
    // Your face just before the question: the baseline for "how much did your face change".
    const pre = [];
    state.onFace = (f) => { if (f) pre.push(f); };
    setTimeout(() => {
      if (my !== askToken) return;
      $("question").textContent = again ? `Again: ${q.text}` : q.text;
      const frames = [], snaps = [];
      state.onFace = (f) => { if (f) frames.push(f); };
      state.onSnap = (sn) => snaps.push(sn);
      Sfx.play("blip");
      const t0 = performance.now();
      yes.disabled = no.disabled = false;
      const done = (ans) => {
        if (my !== askToken) return;
        const latency = performance.now() - t0;
        yes.disabled = no.disabled = true;
        const btn = ans ? yes : no;
        btn.classList.add("picked");
        Sfx.play("click");
        setTimeout(() => {
          if (my !== askToken) return;
          state.onFace = null;
          state.onSnap = null;
          btn.classList.remove("picked");
          resolve({ ans, latency, frames, snaps, pre });
        }, AFTER_TAP_MS);
      };
      yes.onclick = () => done(true);
      no.onclick = () => done(false);
    }, order && say != null ? 1100 : 500);
  });
}

function enterInterroScreen(tag, card) {
  show("interro");

  mountStage("stage-interro");
  state.tracker?.rec?.(true);
  setMood("sus");
  $("iq-tag").textContent = tag;
  $("iq-card").replaceChildren(pcard(card));
  $("order").hidden = true;
  $("liar-stamp").hidden = true;
  $("question").textContent = "";
  updateTally();
}

async function startInterrogation() {
  Sfx.play("click");
  const name = state.player || "Player 1";
  const profile = (await Profiles.load(name)) || newProfile(name);
  const gameId = `g${Date.now()}`;
  const I = state.interro = {
    profile, gameId, gameExamples: [], model: null, modelRel: 0, priorModel: null,
    // Practice lies are told on instruction, which slows people down in a way real lies
    // don't, so he learns your face from practice but your hesitation only from real rounds.
    alive: true, mem: new CopMemory({ warmupLatency: false, habits: profile.habits }), base: null, round: 0, callsMade: 0,
    escapes: 0, calls: { right: 0, wrong: 0 }, lies: { told: 0, caught: 0 }, answers: [], current: null,
    score: { you: 0, cop: 0 },
    rawFile: `game-${new Date().toISOString().replace(/[:.]/g, "-")}`,
  };
  const sample = pick(PRACTICE_FRUITS);
  enterInterroScreen("Warm-up", sample);
  copSay(COP_WARMUP_OPEN);
  await wait(2800);

  // Practice round in blocks: LIE on the next 3, TRUTH on the next 3 (6 of each). The fruit
  // is visible, so the truth of each answer comes from the fruit even if you slip up.
  const raw = [], allFrames = [];
  const plan = practicePlan(sample);
  let lies = 0;
  for (let i = 0; i < plan.length; i++) {
    if (state.interro !== I) return; // quit
    const { q, order } = plan[i];
    const inBlock = i % PRACTICE_BLOCK;
    if (inBlock === 0) {
      copSay(order === "lie" ? "Now LIE to me. The next 3 questions." : "Now tell me the TRUTH. The next 3 questions.");
      Sfx.play("blip");
    }
    $("iq-tag").textContent = `Practice ${i + 1} of ${plan.length}`;
    const truth = q.test(sample);
    const r = await ask(q, { order, step: `${inBlock + 1} of ${PRACTICE_BLOCK}` });
    allFrames.push(...r.frames);
    // The pause before this question was the relief window of the previous answer.
    if (raw.length) raw[raw.length - 1].post = r.pre;
    const lie = r.ans !== truth ? 1 : 0;
    lies += lie;
    raw.push({ r, lie });
    glog("warmup-answer", { i: i + 1, q: q.id, order, ans: r.ans, lie, followed: (order === "lie") === !!lie,
      latencyMs: Math.round(r.latency), frames: r.frames.length, fps: fpsOf(r.frames), snaps: r.snaps.length });
    if (inBlock < PRACTICE_BLOCK - 1) copSay(pick(lie ? COP_WARMUP_LIE : COP_WARMUP_TRUE));
  }
  raw[raw.length - 1].post = await watchFace(RELIEF_MS);
  raw.forEach(({ r, lie, post }, k) => rawRecord(I, { phase: "practice", i: k + 1, q: plan[k].q.id, order: plan[k].order,
    ans: r.ans, lie, latencyMs: Math.round(r.latency), fruit: sample.id }, { pre: r.pre, during: r.frames, post: post || [] }));
  I.base = baselineFrom(allFrames);
  const warm = raw.map(({ r, lie, post }) => ({
    f: { ...answerFeatures(r.frames, r.latency, baseFor(r.pre, I.base)), ...(afterFeatures(post || [], r.frames) || {}) }, lie,
  }));
  I.mem.learnWarmup(warm);
  // Practice answers become labelled examples for this player's personal model.
  raw.forEach(({ r, lie }) => I.gameExamples.push({ x: featureVector(r.pre, r.frames, r.latency), lie, phase: "practice" }));
  saveGame(I);
  trainPersonalModel(I);
  glog("detector-trained", { after: "warm-up", answers: warm.length, lies: warm.filter((x) => x.lie).length,
    warmup: warm.map((x) => ({ lie: x.lie, f: roundAll(x.f) })),
    model: I.mem.det.model.map((m) => ({ k: m.key, d: r2(m.d), dObs: r2(m.dObs) })) });
  const top = I.mem.det.tells()[0];
  $("order").hidden = true;
  $("question").textContent = "";
  setMood("squint");
  const studied = I.profile.games.length - 1;
  copSay(I.modelRel > 0 ? `I've studied you for ${studied} games, ${I.profile.name}. I know your face now.`
    : top && Math.abs(top.dObs) >= 0.5 ? `Interesting. When you lie: ${top.says.toLowerCase()}. Noted.`
      : "Hmm. Cool customer. We'll see about that.");
  await wait(3000);
  goPick();
}

function goPick() {
  const I = state.interro;
  show("pick");
  $("pick-title").textContent = `Round ${I.round + 1} of ${INT_ROUNDS}: pick a fruit. In your head.`;
  const grid = $("pick-grid");
  grid.replaceChildren(...DECK.map((c) => pcard(c)));
  $("btn-picked").onclick = runRound;
}

async function runRound() {
  Sfx.play("click");
  const I = state.interro;
  I.round++;
  enterInterroScreen(`Round ${I.round} of ${INT_ROUNDS}`, null);
  copSay(COP_ROUND_OPEN[(I.round - 1) % COP_ROUND_OPEN.length]);
  await wait(1600);
  const round = new Round(I.mem);
  let i = 0;
  while (!round.done) {
    if (state.interro !== I) return; // quit
    const { q, reaskOf } = round.next();
    i++;
    $("iq-tag").textContent = `Round ${I.round} · question ${Math.min(round.newAsked, QUESTIONS_PER_ROUND)} of ${QUESTIONS_PER_ROUND}${reaskOf != null ? " · re-ask" : ""}`;
    copSay(reaskOf != null ? pick(COP_REASK) : i === 1 ? "Answer me this." : pick(["Next.", "And…", "Now then.", "Tell me…"]));
    const r = await ask(q, { again: reaskOf != null });
    const fRaw = answerFeatures(r.frames, r.latency, baseFor(r.pre, I.base));
    const fv = featureVector(r.pre, r.frames, r.latency);
    const model = I.model ? { p: predict(I.model, fv), rel: I.modelRel } : null;
    const e = round.hear(q, r.ans, fRaw, reaskOf, model);
    Object.assign(e, { latency: r.latency, snaps: r.snaps, round: I.round, fv, rawFrames: { pre: r.pre, during: r.frames, post: [] } });
    const logAnswer = (extra = {}) => glog("round-answer", { round: I.round, i, q: q.id, reaskOf, ans: r.ans, latencyMs: Math.round(r.latency),
      pFace: r2(e.pFace), p: r2(e.p), called: e.called, flip: e.flip, late: e.late, frames: r.frames.length, fps: fpsOf(r.frames),
      snaps: r.snaps.length, lieRate: r2(I.mem.lieRate), f: roundAll(e.f), raw: roundAll(fRaw), ...extra });
    if (e.called) {
      logAnswer({ why: e.why });
      await liarCall(liarLine(e));
      continue;
    }
    // Believed (or merely suspected)… and he keeps watching for the relief smirk and blink rebound.
    copSay(e.suspicious ? pick(e.why?.kind === "logic" ? COP_DOESNT_ADD_UP : COP_SUSPECT) : pick(COP_BELIEVE));
    if (e.suspicious) setMood("squint");
    const post = await watchFace(RELIEF_MS);
    e.rawFrames.post = post;
    const postRaw = afterFeatures(post, r.frames);
    const late = round.after(e, postRaw);
    logAnswer({ post: postRaw && roundAll(postRaw), why: e.why, suspicious: e.suspicious });
    setMood("sus");
    if (late) {
      const why = postRaw && postRaw.smileAfter > 0.05 ? "smileAfter" : postRaw && postRaw.blinkRebound > 0.5 ? "blinkRebound" : "other";
      await liarCall(COP_LATE[why]);
    }
  }
  I.current = { round, log: round.log, guess: round.guess() };
  goReveal();
}

// Collect your face for a while (no question on screen).
function watchFace(ms) {
  const frames = [];
  state.onFace = (f) => { if (f) frames.push(f); };
  return wait(ms).then(() => { state.onFace = null; return frames; });
}

async function liarCall(line) {
  $("liar-stamp").hidden = false;
  setMood("wide");
  Sfx.play("siren");
  shake();
  copSay(line);
  await liarHit();
  await wait(400);
  $("liar-stamp").hidden = true;
  setMood("sus");
}

function goReveal() {
  const I = state.interro;
  show("reveal");
  Sfx.play("stamp");
  $("rv-title").textContent = "The cop has sealed his guess";
  $("rv-lede").textContent = "Now tap the fruit you really picked. Honestly. He's watching.";
  $("envelope").classList.remove("open");
  $("env-card").replaceChildren();
  $("rv-evidence").hidden = true;
  $("btn-next-round").hidden = true;
  const grid = $("reveal-grid");
  grid.hidden = false;
  grid.replaceChildren(...DECK.map((c, i) => {
    const b = pcard(c, "button");
    b.onclick = () => revealRound(i);
    return b;
  }));
}

async function revealRound(secretIdx) {
  const I = state.interro;
  const grid = $("reveal-grid");
  [...grid.children].forEach((b, i) => { b.disabled = true; b.classList.toggle("chosen", i === secretIdx); b.classList.toggle("dim", i !== secretIdx); });
  const secret = DECK[secretIdx];
  const { round, log, guess } = I.current;
  // Now we know the truth of every answer this round (the cop learns from it, too).
  const { lies, caught, slipped, falseCalls, points } = round.reveal(secretIdx);
  log.forEach((e) => I.gameExamples.push({ x: e.fv, lie: e.lie ? 1 : 0, phase: "round" }));
  saveGame(I);
  trainPersonalModel(I);
  log.forEach((e, k) => {
    rawRecord(I, { phase: "round", round: I.round, i: k + 1, q: e.q.id, reask: e.reaskOf != null, ans: e.ans, lie: e.lie ? 1 : 0,
      latencyMs: Math.round(e.latency), called: e.called, flip: e.flip, late: e.late, pFace: r2(e.pFace), fruit: secret.id }, e.rawFrames || {});
    delete e.rawFrames; // free the memory once saved
  });
  I.score.you += points.you;
  I.score.cop += points.cop;
  I.lies.told += lies;
  I.lies.caught += caught;
  I.calls.right += log.filter((e) => e.called && (e.lie || e.flip)).length;
  I.calls.wrong += falseCalls;
  I.answers.push(...log);
  glog("round-reveal", { lieRate: r2(I.mem.lieRate), round: I.round, secret: secret.id, guess: DECK[guess].id, busted: guess === secretIdx,
    lies, caught, slipped, falseCalls, points, reaskLieRate: r2(I.mem.reaskLieRate), lieFlags: log.map((e) => (e.lie ? 1 : 0)),
    flips: log.filter((e) => e.flip).length, late: log.filter((e) => e.late).length,
    model: I.mem.det.model.map((m) => ({ k: m.key, d: r2(m.d), dObs: r2(m.dObs) })) });

  Sfx.play("swish");
  await wait(500);
  $("envelope").classList.add("open");
  $("env-card").replaceChildren(pcard(DECK[guess]));
  const busted = guess === secretIdx;
  if (busted) { shake(); haptic(); } else I.escapes++;
  const youWin = points.you > points.cop, copWin = points.cop > points.you;
  $("rv-title").textContent = youWin ? `You win the round, ${points.you}–${points.cop}!`
    : copWin ? `The cop wins it, ${points.cop}–${points.you}.` : `Dead heat, ${points.you}–${points.cop}.`;
  Sfx.play(youWin ? "fanfare" : copWin ? "busted" : "blip");
  $("rv-lede").textContent = `${busted ? `He named your fruit: ${secret.name}. +2 to the cop.` : `He guessed ${DECK[guess].name}, but you had ${secret.name}. +2 to you.`} `
    + `Every caught lie scores for him; every lie that slipped by, or wrong accusation, scores for you. Total so far: you ${I.score.you}, cop ${I.score.cop}.`;
  grid.hidden = true;
  $("rv-sum").innerHTML = [
    [lies, "lies told"], [caught, "caught"], [slipped, "got away"], [falseCalls, "wrong calls"],
  ].map(([n, label], i) => `<span class="stat s${i}"><b>${n}</b>${label}</span>`).join("");
  const maxLat = Math.max(...log.map((e) => e.latency), 1);
  const whyText = (e) => (e.called ? liarLine(e).replace(/^LIAR! /, "") : "");
  $("rv-list").replaceChildren(...log.map((e) => {
    const [cls, label] = e.flip ? ["right", "Flip-flop"]
      : e.called ? (e.lie ? ["right", e.late ? "Smirk" : "Caught"] : ["wrong", "Wrong call"])
        : e.exposed ? ["right", "Exposed"]
          : e.lie ? ["missed", "Missed"] : ["none", "Believed"];
    const li = document.createElement("li");
    li.className = `qa${e.lie ? " is-lie" : ""}${e.reaskOf != null ? " again" : ""}`;
    li.innerHTML = `<span class="qa-ans ${e.lie ? "lie" : "truth"}">${e.ans ? "YES" : "NO"}<small>${e.lie ? "lie" : "truth"}</small></span>
      <span class="qa-q"><span class="qa-text"></span><small class="qa-sub"></small></span>
      <span class="qa-verdict ${cls}">${label}</span>
      <span class="lat"><i style="width:${Math.round((100 * e.latency) / maxLat)}%"></i></span>`;
    li.querySelector(".qa-text").textContent = `${e.reaskOf != null ? "↻ " : ""}${e.q.text}`;
    const why = whyText(e);
    li.querySelector(".qa-sub").textContent = `${(e.latency / 1000).toFixed(1)}s${why ? ` · ${why.replace(/!$/, "").toLowerCase()}` : ""}`;
    return li;
  }));
  $("rv-evidence").hidden = false;
  const next = $("btn-next-round");
  next.hidden = false;
  next.textContent = I.round < INT_ROUNDS ? "Next round" : "Close the case";
  next.onclick = () => { Sfx.play("click"); I.round < INT_ROUNDS ? goPick() : goCase(); };
}

let caseRaf = 0;
function goCase() {
  const I = state.interro;
  scoreGame(I);
  renderNotebook(I);
  glog("case-closed", { escapes: I.escapes, liarCalls: I.callsMade, lies: I.lies, calls: I.calls, score: I.score });
  state.tracker?.rec?.(false);
  show("case");
  $("case-no2").textContent = `Case #${String(Math.floor(1000 + Math.random() * 9000))}`;
  $("case-escapes").textContent = `${I.score.you}–${I.score.cop}`;
  $("case-caught").textContent = `${I.lies.caught}/${I.lies.told}`;
  const margin = I.score.you - I.score.cop;
  $("case-title").textContent = margin >= 6 ? "Untouchable" : margin > 0 ? "Slippery customer" : margin === 0 ? "Hung jury" : margin > -6 ? "Sloppy criminal" : "Book 'em";
  const calls = I.calls.right + I.calls.wrong;
  $("case-sub").textContent = `You told ${I.lies.told} lies and the cop caught ${I.lies.caught}. `
    + (calls ? `${I.calls.right} of his ${calls} "LIAR!" calls were right.` : "He never once called you a liar.");
  if (margin > 0) confetti();

  // Your tells, learned from every answer whose truth we know.
  const list = $("case-tells");
  list.replaceChildren();
  const tells = I.mem.det.tells().filter((t) => Math.abs(t.dObs) >= 0.5).slice(0, 3);
  if (!tells.length) {
    const li = document.createElement("li");
    li.className = "tell empty";
    li.textContent = "No clear tell. Your lies looked just like your truths. Nicely done.";
    list.appendChild(li);
  }
  for (const t of tells) {
    const li = document.createElement("li");
    li.className = "tell";
    const strong = Math.abs(t.dObs) >= 0.8;
    li.innerHTML = `<div class="tell-top"><span class="tell-nick"></span><span class="charge ${strong ? "confirmed" : "suspected"}">${strong ? "Clear" : "Hint"}</span></div>
      <div class="tell-dir">when lying · signal <span class="mono">${Math.abs(t.dObs) >= 3 ? "3+" : Math.abs(t.dObs).toFixed(1)}</span> · from ${t.n1} lies and ${t.n0} truths</div>`;
    li.querySelector(".tell-nick").textContent = t.says;
    list.appendChild(li);
  }

  // Replay: the lie the cop was surest about (or a true answer he wrongly called a lie).
  cancelAnimationFrame(caseRaf);
  const withPics = I.answers.filter((e) => e.snaps?.length > 3);
  const lie = withPics.filter((e) => e.lie).sort((a, b) => b.pFace - a.pFace)[0];
  const oops = withPics.filter((e) => !e.lie && e.called).sort((a, b) => b.p - a.p)[0];
  const clip = lie || oops;
  const panel = $("case-replay-panel");
  panel.hidden = !clip;
  if (clip) {
    $("case-replay-title").textContent = lie ? "Caught on camera" : "He wrongly called this a lie";
    $("case-replay-cap").textContent = `Round ${clip.round}: "${clip.q.text}" You said ${clip.ans ? "YES" : "NO"}, ${clip.lie ? "a lie" : "the truth"}. Your face alone made the cop ${Math.round(100 * clip.pFace)}% sure it was a lie. Half speed. These pictures stay on this phone.`;
    const snaps = clip.snaps;
    const t0 = snaps[0].t, len = Math.max(1, snaps[snaps.length - 1].t - t0);
    const img = $("case-clip-img"), time = $("case-clip-time");
    let shown = -1;
    const start = performance.now();
    const tick = (now) => {
      if ($("screen-case").hidden) return;
      const at = ((now - start) * 0.5) % len;
      let j = 0;
      while (j + 1 < snaps.length && snaps[j + 1].t - t0 <= at) j++;
      if (j !== shown) { shown = j; img.src = snaps[j].src; }
      time.textContent = `${(at / 1000).toFixed(1)}s`;
      caseRaf = requestAnimationFrame(tick);
    };
    caseRaf = requestAnimationFrame(tick);
  }
}

$("btn-case-again").addEventListener("click", () => { Sfx.play("click"); state.tracker ? goSetup() : show("intro"); });
$("btn-case-home").addEventListener("click", () => { Sfx.play("click"); show("intro"); });

let iquitArmed = false;
$("btn-iquit").addEventListener("click", () => {
  if (!iquitArmed) {
    iquitArmed = true;
    $("btn-iquit").textContent = "Tap again to quit";
    setTimeout(() => { iquitArmed = false; $("btn-iquit").textContent = "Quit"; }, 2500);
    return;
  }
  iquitArmed = false;
  $("btn-iquit").textContent = "Quit";
  glog("quit", { mode: "interro", round: state.interro?.round });
  askToken++;                 // cancels the open question
  state.interro = null;       // stops the round loops
  state.onFace = null;
  state.onSnap = null;
  state.tracker?.rec?.(false);
  show("intro");
});

// ---------------------------------------------------------------- boot
document.querySelectorAll(".eye-slot").forEach(makeEye);
requestAnimationFrame(eyeLoop);
initMute();
initIntro();
show("intro");
// Handy in Safari's Web Inspector.
window.TellMapper = { state, analyse, describeBlend, log: memLog };
