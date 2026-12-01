"""Which raw Face ID signals separate a player's lies from truths, consistently across games?

Usage:  python3 tools/raw_tells.py game-A.jsonl game-B.jsonl
Input:  raw recordings from the phone (Documents/raw/game-*.jsonl, see CLAUDE.md).
Needs:  numpy.

For every answer it computes 293 candidate signals (each of 51 face values, 6 head-pose values
and phone twist at four moments relative to the face just before the question, plus answer time
and overall motion), then reports:
  - signals that separate lies from truths the same way in BOTH games, vs how many shuffled
    labels produce by luck;
  - a detector trained on one game and tested on the other, vs luck.
Caution: check findings within the practice round and within real rounds separately: practice is
mostly truths and real rounds mostly lies, so phase differences can masquerade as tells.
"""
import json, sys, numpy as np
NAMES = ["browDownLeft","browDownRight","browInnerUp","browOuterUpLeft","browOuterUpRight","cheekPuff","cheekSquintLeft","cheekSquintRight","eyeBlinkLeft","eyeBlinkRight","eyeLookDownLeft","eyeLookDownRight","eyeLookInLeft","eyeLookInRight","eyeLookOutLeft","eyeLookOutRight","eyeLookUpLeft","eyeLookUpRight","eyeSquintLeft","eyeSquintRight","eyeWideLeft","eyeWideRight","jawForward","jawLeft","jawOpen","jawRight","mouthClose","mouthDimpleLeft","mouthDimpleRight","mouthFrownLeft","mouthFrownRight","mouthFunnel","mouthLeft","mouthLowerDownLeft","mouthLowerDownRight","mouthPressLeft","mouthPressRight","mouthPucker","mouthRight","mouthRollLower","mouthRollUpper","mouthShrugLower","mouthShrugUpper","mouthSmileLeft","mouthSmileRight","mouthStretchLeft","mouthStretchRight","mouthUpperUpLeft","mouthUpperUpRight","noseSneerLeft","noseSneerRight"]
CH = NAMES + ["headX","headY","headZ","yaw","pitch","roll","twist"]
SCALE = [1000]*51 + [100]*6 + [1000]

def arr(frames):
    if not frames: return np.zeros((0, 1 + len(CH)))
    a = np.array([[np.nan if v is None else v for v in f] for f in frames], dtype=float)
    a[:, 1:] /= np.array(SCALE)
    return a

def features(r):
    pre, dur, post = arr(r["pre"]), arr(r["during"]), arr(r["post"])
    L = r["latencyMs"]
    base = np.nanmean(pre[:, 1:], axis=0) if len(pre) else np.nanmean(dur[:5, 1:], axis=0)
    def win(a, lo, hi):
        m = (a[:, 0] >= lo) & (a[:, 0] < hi) if len(a) else np.zeros(0, bool)
        return np.nanmean(a[m, 1:], axis=0) - base if m.sum() >= 3 else np.full(len(CH), np.nan)
    out = {"latency": np.log(max(L, 150) / 1000)}
    W = {"early": win(dur, 0, 600), "think": win(dur, 600, max(L, 601)), "answer": win(dur, L - 200, L + 300),
         "after": win(post, -1e9, 1e9), "peak": (np.nanmax(dur[:, 1:], axis=0) - base) if len(dur) else np.full(len(CH), np.nan)}
    for w, v in W.items():
        for c, x in zip(CH, v): out[f"{w}:{c}"] = x
    # movement energy per window (sum of |frame-to-frame change|)
    if len(dur) > 2:
        d = np.abs(np.diff(dur[:, 1:52], axis=0)).sum(axis=1)
        out["motion:face"] = np.nanmean(d)
        hp = np.abs(np.diff(dur[:, 52:58], axis=0)).sum(axis=1); out["motion:head"] = np.nanmean(hp)
    return out

def load(path):
    recs = [json.loads(l) for l in open(path) if l.strip()]
    rows = [(features(r), r["lie"], r["phase"]) for r in recs]
    keys = sorted({k for f, _, _ in rows for k in f})
    X = np.array([[f.get(k, np.nan) for k in keys] for f, _, _ in rows], dtype=float)
    y = np.array([l for _, l, _ in rows]); ph = np.array([p for _, _, p in rows])
    return keys, X, y, ph

def dvec(X, y):
    out = []
    for j in range(X.shape[1]):
        a, b = X[y == 1, j], X[y == 0, j]; a, b = a[~np.isnan(a)], b[~np.isnan(b)]
        if len(a) < 3 or len(b) < 3: out.append(np.nan); continue
        sp = np.sqrt(((len(a)-1)*a.var(ddof=1) + (len(b)-1)*b.var(ddof=1)) / (len(a)+len(b)-2))
        out.append((a.mean() - b.mean()) / sp if sp > 1e-9 else np.nan)
    return np.array(out)

def auc(score, y):
    m = ~np.isnan(score); s, t = score[m], y[m]
    pos, neg = s[t == 1], s[t == 0]
    if len(pos) == 0 or len(neg) == 0: return np.nan
    return ((pos[:, None] > neg[None, :]).mean() + 0.5 * (pos[:, None] == neg[None, :]).mean())

def train_score(Xa, ya, Xb, k=8):
    d = dvec(Xa, ya); d = np.where(np.isnan(d), 0, d)
    top = np.argsort(-np.abs(d))[:k]
    mu = np.nanmean(Xa[:, top], axis=0); sd = np.nanstd(Xa[:, top], axis=0) + 1e-9
    Z = (Xb[:, top] - mu) / sd
    return np.nansum(Z * d[top], axis=1), top

files = sys.argv[1:]
games = [load(p) for p in files]
keys = games[0][0]; assert all(g[0] == keys for g in games)
print(f"candidate signals per answer: {len(keys)}")
for i, (k, X, y, ph) in enumerate(games): print(f"game {i+1}: {len(y)} answers ({int(y.sum())} lies, {int((1-y).sum())} truths)")

dA, dB = dvec(games[0][1], games[0][2]), dvec(games[1][1], games[1][2])
ok = ~np.isnan(dA) & ~np.isnan(dB)
corr = np.corrcoef(dA[ok], dB[ok])[0, 1]
both = [(keys[j], dA[j], dB[j]) for j in range(len(keys)) if ok[j] and abs(dA[j]) >= 0.5 and abs(dB[j]) >= 0.5 and np.sign(dA[j]) == np.sign(dB[j])]
print(f"\ndo the same signals point the same way in both games? correlation of signal strengths: {corr:+.2f} (0 = no relation)")
print(f"signals strong (|d|>=0.5) and same direction in BOTH games: {len(both)}")
for n, a, b in sorted(both, key=lambda x: -min(abs(x[1]), abs(x[2])))[:12]: print(f"   {n:28} game1 d={a:+.2f}  game2 d={b:+.2f}")

# chance baseline: shuffle labels within each game
rng = np.random.default_rng(1); counts = []; corrs = []
for _ in range(300):
    ya = rng.permutation(games[0][2]); yb = rng.permutation(games[1][2])
    a, b = dvec(games[0][1], ya), dvec(games[1][1], yb); m = ~np.isnan(a) & ~np.isnan(b)
    counts.append(sum(1 for j in range(len(keys)) if m[j] and abs(a[j]) >= 0.5 and abs(b[j]) >= 0.5 and np.sign(a[j]) == np.sign(b[j])))
    corrs.append(np.corrcoef(a[m], b[m])[0, 1])
counts = np.array(counts); corrs = np.array(corrs)
print(f"by pure luck (labels shuffled): typically {np.median(counts):.0f} such signals (95% of shuffles <= {np.percentile(counts,95):.0f}); correlation 95% range {np.percentile(corrs,2.5):+.2f}..{np.percentile(corrs,97.5):+.2f}")

# cross-game detector
for (i, j) in [(0, 1), (1, 0)]:
    s, top = train_score(games[i][1], games[i][2], games[j][1])
    a = auc(s, games[j][2])
    null = []
    for _ in range(300):
        s2, _ = train_score(games[i][1], rng.permutation(games[i][2]), games[j][1]); null.append(auc(s2, games[j][2]))
    null = np.array(null)
    print(f"\ntrained on game {i+1}, tested on game {j+1}: separates lies from truths {a:.0%} of the time (luck: 95% of shuffles <= {np.nanpercentile(null,95):.0%})")
    print("   it used:", ", ".join(keys[t] for t in top[:8]))
