"""Charts of the key experiment results for the README (docs/images/chart-*.png).
Numbers come from real game logs and the analyses described in the README.
Usage: python3 tools/make_charts.py   (needs matplotlib)"""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

INK, COBALT, TOMATO, LEMON, MINT, PINK, PAPER = "#151018", "#2f5bff", "#ff4b3e", "#ffe14d", "#3ee6a8", "#ff8bd8", "#fff8e7"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 11, "axes.edgecolor": INK, "axes.linewidth": 1.5,
                     "axes.spines.top": False, "axes.spines.right": False, "figure.facecolor": PAPER, "axes.facecolor": PAPER})
OUT = "docs/images/"

def save(fig, name):
    fig.tight_layout(); fig.savefig(OUT + name, dpi=160); plt.close(fig); print("wrote", OUT + name)

# 1. Playtest timeline: 10 real games
games = list(range(1, 11))
told = [18, 21, 16, 13, 17, 19, 12, 9, 21, 23]
caught = [7, 15, 9, 5, 7, 6, 11, 5, 12, 12]
wrong = [0, 0, 4, 3, 0, 0, 1, 0, 0, 1]
labels = ["first cop", "drift fix,\nlearns\nlie rate", "re-ask,\nsmirk,\nfidget", "noise floors,\nface veto", "LIAR! bar 0.6,\nreasons",
          "lineup\n(removed)", "fruits", "trusts own\ncalls", "raw recording,\nmouth freeze", ""]
fig, ax = plt.subplots(figsize=(11, 4.6))
ax.bar([g - 0.2 for g in games], [100 * c / t for c, t in zip(caught, told)], 0.4, color=MINT, edgecolor=INK, label="lies caught (%)")
ax2 = ax.twinx()
ax2.bar([g + 0.2 for g in games], wrong, 0.4, color=TOMATO, edgecolor=INK, label='wrong "LIAR!" calls')
ax.set_ylim(0, 100); ax2.set_ylim(0, 8); ax.set_ylabel("lies caught (%)"); ax2.set_ylabel('wrong "LIAR!" calls'); ax2.spines["right"].set_visible(True)
ax.set_xticks(games, [f"game {g}\n{l}" for g, l in zip(games, labels)], fontsize=7.5)
ax.set_title("Ten real playtests: what changed before each game, and how the cop did", fontweight="bold")
h1, l1 = ax.get_legend_handles_labels(); h2, l2 = ax2.get_legend_handles_labels(); ax.legend(h1 + h2, l1 + l2, loc="upper left", frameon=False)
save(fig, "chart-playtests.png")

# 2. Is the sensor catching lies? (separation of lies vs truths, 50% = coin flip)
fig, ax = plt.subplots(figsize=(9, 4.4))
names = ["timing\nalone", "15 hand-picked\nface measures", "face + logic\n(contradictions)", "mouth freeze\ngame A", "mouth freeze\ngame B", "personal model\ngame A → B", "personal model\ngame B → A"]
vals = [49, 52, 67, 74, 67, 71, 73]
cols = [PINK, PINK, LEMON, MINT, MINT, COBALT, COBALT]
ax.bar(names, vals, color=cols, edgecolor=INK)
for i, v in enumerate(vals): ax.text(i, v + 1, f"{v}%", ha="center", fontweight="bold")
ax.axhline(50, color=INK, ls="--", lw=1); ax.text(6.45, 51, "coin flip", ha="right", fontsize=9)
ax.set_ylim(0, 90); ax.set_ylabel("separates lies from truths (%)"); ax.tick_params(axis="x", labelsize=8.5)
ax.set_title("Is the Face ID sensor catching lies? (owner's real games)", fontweight="bold")
save(fig, "chart-sensor.png")

# 3. Replaying 3 real games: LIAR! bar 0.5 vs 0.6
fig, ax = plt.subplots(figsize=(6.5, 4))
x = [0, 1]
ax.bar([i - 0.2 for i in x], [10, 3], 0.4, color=TOMATO, edgecolor=INK, label="wrong calls")
ax.bar([i + 0.2 for i in x], [25, 21], 0.4, color=MINT, edgecolor=INK, label="lies caught (of 50)")
for i, (a, b) in enumerate([(10, 25), (3, 21)]): ax.text(i - 0.2, a + 0.5, str(a), ha="center", fontweight="bold"); ax.text(i + 0.2, b + 0.5, str(b), ha="center", fontweight="bold")
ax.set_xticks(x, ['"LIAR!" bar 0.5\n(as played)', '"LIAR!" bar 0.6']); ax.legend(frameon=False); ax.set_ylim(0, 30)
ax.set_title("Same 3 real games, replayed through two cops", fontweight="bold")
save(fig, "chart-liar-bar.png")

# 4. Raw-data search: consistent signals vs luck
fig, ax = plt.subplots(figsize=(6.5, 4))
ax.bar(["found in both\nreal games", "by luck\n(typical)", "by luck\n(95% of shuffles ≤)"], [30, 1, 17], color=[MINT, PINK, PINK], edgecolor=INK)
for i, v in enumerate([30, 1, 17]): ax.text(i, v + 0.6, str(v), ha="center", fontweight="bold")
ax.set_ylabel("signals pointing the same way in both games"); ax.set_ylim(0, 36)
ax.set_title("293 raw sensor signals searched", fontweight="bold")
save(fig, "chart-raw-search.png")

# 5. Poker: how many hands to catch a moderate tell (simulated)
fig, ax = plt.subplots(figsize=(6.5, 4))
ax.plot([30, 60, 90], [10, 67, 83], "o-", color=COBALT, lw=3, ms=9, mec=INK)
for xv, yv in zip([30, 60, 90], [10, 67, 83]): ax.text(xv, yv + 4, f"{yv}%", ha="center", fontweight="bold")
ax.set_xlabel("hands played"); ax.set_ylabel("moderate tell caught (%)"); ax.set_ylim(0, 100); ax.set_xticks([30, 60, 90])
ax.set_title("Bluff poker: a moderate tell needs 60+ hands", fontweight="bold")
save(fig, "chart-hands.png")
