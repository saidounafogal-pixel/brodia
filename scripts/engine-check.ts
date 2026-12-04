// Vérification hors navigateur : plan JSON -> DST/EXP (relus ensuite par pyembroidery)
import { readFileSync, writeFileSync } from "node:fs";
import { sanitize, buildDesign, policesDuPlan } from "../src/lib/broderie/plan";
import { chargerPolices, setChargeurPolices } from "../src/lib/broderie/fonts";
import { stats } from "../src/lib/broderie/design";
import { writeDST, writeEXP } from "../src/lib/broderie/formats";
const [planPath, out, width] = process.argv.slice(2);
const t = Date.now();
const plan = sanitize(JSON.parse(readFileSync(planPath!, "utf8")));
setChargeurPolices(async (f) => { const b = readFileSync(new URL(`../public/fonts/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; });
await chargerPolices(policesDuPlan(plan));
const p = buildDesign(plan, Number(width ?? 150), "test").build();
writeFileSync(out + ".dst", writeDST(p));
writeFileSync(out + ".exp", writeEXP(p));
console.log(JSON.stringify({ ...stats(p), ms: Date.now() - t }));
