// Tracé direct hors navigateur : photo -> plan -> DST (relu ensuite par pyembroidery)
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { regrouper, choixAuto, tracer, setBiaisFil, derniereRosaces } from "../src/lib/broderie/tracer";
if (process.env.BIAIS) setBiaisFil(Number(process.env.BIAIS));
if (process.env.DBG) (globalThis as { __DBG?: boolean }).__DBG = true;
if (process.env.LARGE) (globalThis as { __LARGE?: number }).__LARGE = Number(process.env.LARGE);
import { buildDesign } from "../src/lib/broderie/plan";
import { stats } from "../src/lib/broderie/design";
import { writeDST } from "../src/lib/broderie/formats";
const [src, out, w] = process.argv.slice(2);
const t = Date.now();
const meta = await sharp(src!).metadata();
const voulu = Math.min(1600, Math.round(Number(w ?? 200) / 0.12));
const kk = Math.min(Math.max(1, voulu / meta.width!), 1800 / Math.max(meta.width!, meta.height!));
const { data, info } = await sharp(src!).resize(Math.round(meta.width! * Math.max(kk, Math.min(1, 1000 / Math.max(meta.width!, meta.height!))))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const img = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
const { carte, groupes, lab } = regrouper(img);
const choix = choixAuto(groupes);
if (process.env.MONO) { const h = Object.values(choix).find((c) => c !== "fond"); for (const k of Object.keys(choix)) if (choix[k as unknown as number] !== "fond") (choix as Record<string, string>)[k] = h as string; }
console.log(groupes.map((g) => `${g.hex} ${(g.part * 100).toFixed(1)}% -> ${choix[g.index]}`).join("\n"));
const plan = tracer(img, carte, choix, Number(w ?? 200), groupes, lab, { symetrie: process.env.SYM !== "0", perles: process.env.PERLES === "1", net: process.env.NET === "1", ...(process.env.ZONES ? { zones: JSON.parse(process.env.ZONES) } : {}) });
console.log("rosaces", JSON.stringify(derniereRosaces.map((r) => ({ c: [Math.round(r.cx), Math.round(r.cy)], n: r.couronnes.map((c) => c.n + "@" + c.accord.toFixed(2)) }))));
writeFileSync(out + ".json", JSON.stringify(plan));
const p = buildDesign(plan, Number(w ?? 200)).build();
writeFileSync(out + ".dst", writeDST(p));
console.log(plan.elements.length, "zones", JSON.stringify({ ...stats(p), ms: Date.now() - t }));
