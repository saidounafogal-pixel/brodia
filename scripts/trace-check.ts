// Tracé direct hors navigateur : photo -> plan -> DST (relu ensuite par pyembroidery)
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { regrouper, choixAuto, tracer } from "../src/lib/broderie/tracer";
import { buildDesign } from "../src/lib/broderie/plan";
import { stats } from "../src/lib/broderie/design";
import { writeDST } from "../src/lib/broderie/formats";
const [src, out, w] = process.argv.slice(2);
const t = Date.now();
const { data, info } = await sharp(src!).resize(1000, 1000, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const img = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
const { carte, groupes } = regrouper(img);
const choix = choixAuto(groupes);
console.log(groupes.map((g) => `${g.hex} ${(g.part * 100).toFixed(1)}% -> ${choix[g.index]}`).join("\n"));
const plan = tracer(img, carte, choix, Number(w ?? 200));
writeFileSync(out + ".json", JSON.stringify(plan));
const p = buildDesign(plan, Number(w ?? 200)).build();
writeFileSync(out + ".dst", writeDST(p));
console.log(plan.elements.length, "zones", JSON.stringify({ ...stats(p), ms: Date.now() - t }));
