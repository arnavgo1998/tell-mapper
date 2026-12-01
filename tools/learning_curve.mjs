// Personal-model learning curve on real recordings: for each game, train on the OTHER games and
// score this one (50% = coin flip).
// Usage: node tools/learning_curve.mjs game-1.jsonl game-2.jsonl …   (raw recordings from the phone)
import fs from "node:fs";
import { featureVector, leaveOneGameOut, reliability, trainModel, topSignals } from "../web/learner.js";
const unpack = (rows) => rows.map((r) => ({ t: r[0], b: r.slice(1, 52).map((v) => v / 1000), pose: r.slice(52, 58).map((v) => v / 100), rot: r[58] == null ? null : r[58] / 1000 }));
const examples = [];
for (const p of process.argv.slice(2)) {
  const game = p.split("/").pop();
  for (const r of fs.readFileSync(p, "utf8").trim().split("\n").map((l) => JSON.parse(l)))
    examples.push({ x: featureVector(unpack(r.pre), unpack(r.during), r.latencyMs), lie: r.lie, game });
}
const held = leaveOneGameOut(examples);
console.log(`${examples.length} labelled answers from ${held.length} games`);
held.forEach((h, i) => console.log(`  game ${i + 1}, read by a model trained only on the other game (${h.trainedOn} answers): ${Math.round(100 * h.auc)}%`));
console.log(`  trust earned so far: ${reliability(held).toFixed(2)} (the model needs 3 games scored before it gets any say)`);
console.log("  the model trained on both games leans on:", topSignals(trainModel(examples), 4).map((s) => `${s.name} ${s.up ? "↑" : "↓"} when lying`).join(", "));
