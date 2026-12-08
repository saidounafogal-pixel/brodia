import { SEED_PLANS } from "../src/lib/catalogue-seed.server";
import { buildDesign, policesDuPlan } from "../src/lib/broderie/plan";
import { chargerPolices, setChargeurPolices } from "../src/lib/broderie/fonts";
import { diagnostiquer } from "../src/lib/broderie/analyse";
import { readFileSync } from "node:fs";
setChargeurPolices(async (f: string) => { const b = readFileSync(`public/fonts/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); });
for (const [slug, m] of Object.entries(SEED_PLANS)) {
  const plan = m.plan;
  await chargerPolices(policesDuPlan(plan));
  const p = buildDesign(plan, m.width).build();
  const d = diagnostiquer(p);
  console.log(slug, { points: d.points, courts: d.pointsTropCourts, empil: d.empilements, longs: d.pointsTropLongs, note: d.note });
}
