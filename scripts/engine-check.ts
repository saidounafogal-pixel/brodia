// Vérification hors navigateur : plan JSON -> DST/EXP (relus ensuite par pyembroidery)
import { readFileSync, writeFileSync } from "node:fs";
import { sanitize, buildDesign } from "../src/lib/broderie/plan";
import { stats } from "../src/lib/broderie/design";
import { writeDST, writeEXP } from "../src/lib/broderie/formats";
const [planPath, out, width] = process.argv.slice(2);
const t = Date.now();
const plan = sanitize(JSON.parse(readFileSync(planPath!, "utf8")));
const p = buildDesign(plan, Number(width ?? 150), "test").build();
writeFileSync(out + ".dst", writeDST(p));
writeFileSync(out + ".exp", writeEXP(p));
console.log(JSON.stringify({ ...stats(p), ms: Date.now() - t }));
