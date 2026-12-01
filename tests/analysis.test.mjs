// Run with:  node tests/analysis.test.mjs
// Checks the statistics: finds tells that exist, and doesn't invent tells that don't.
import assert from "node:assert/strict";
import { demoSession, analyse } from "../web/analysis.js";

const real = analyse(demoSession(20).rounds);
assert.equal(real.verdict, "readable", "should detect the planted lip-press tell");
assert.ok(real.ranked.slice(0, 5).some((t) => t.blend?.startsWith("mouthPress")), "lip press should rank near the top");

let falseAlarms = 0;
for (let s = 20; s < 30; s++) {
  const a = demoSession(20, s).rounds.filter((r) => !r.label);
  const b = demoSession(20, s + 100).rounds.filter((r) => !r.label);
  const rounds = a.concat(b).map((r, i) => ({ ...r, label: i % 2 }));
  if (analyse(rounds, { perms: 100 }).verdict !== "clean") falseAlarms++;
}
assert.ok(falseAlarms <= 2, `too many false alarms on tell-free data: ${falseAlarms}/10`);
console.log(`ok · detected planted tell (accuracy ${real.acc}, p ${real.pValue.toFixed(3)}) · false alarms ${falseAlarms}/10`);
