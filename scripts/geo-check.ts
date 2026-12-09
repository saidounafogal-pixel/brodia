// Numérisation géométrique hors navigateur : formes (Claude) -> ajustement sur la photo -> dessin parfait -> tracé -> DST
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { lireFormes, ajuster, dessiner, surfaces, traitsEnVecteurs, deplier } from "../src/lib/broderie/geometrie";
import { regrouper, choixDepuisFils, tracer } from "../src/lib/broderie/tracer";
import { buildDesign } from "../src/lib/broderie/plan";
import { stats } from "../src/lib/broderie/design";
import { writeDST } from "../src/lib/broderie/formats";
const [src, formesJson, out, largeur] = process.argv.slice(2);
const { data, info } = await sharp(src!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const img = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
const f0 = lireFormes(JSON.parse(readFileSync(formesJson!, "utf8")));
const f1 = deplier(process.env.BRUT ? f0 : ajuster(img, f0));
writeFileSync(out + ".formes.json", JSON.stringify(f1, null, 0));
const mmPx = Number(largeur) / img.width;
const k = Math.min(8, mmPx / 0.12);
const minPx = 0.9 / mmPx; // traits brodables : 0,9 mm au moins
const d = dessiner(f1, img.width, img.height, k, "#efece6", minPx);
await sharp(Buffer.from(d.data), { raw: { width: d.width, height: d.height, channels: 4 } }).png().toFile(out + ".dessin.png");
const ds = dessiner(surfaces(f1), img.width, img.height, k, "#efece6");
const rg = regrouper(ds);
const fils = [...new Set(f1.flatMap((f) => ("couleur" in f ? [f.couleur] : [])))];
const choix = choixDepuisFils(rg.groupes, fils);
const plan0 = tracer(ds, rg.carte, choix, Number(largeur), rg.groupes, rg.lab, { symetrie: false, biais: 1, net: true, large: 1.5 });
const plan = { ...plan0, elements: [...plan0.elements, ...traitsEnVecteurs(f1, k, Number(largeur) / ds.width)] };
writeFileSync(out + ".json", JSON.stringify(plan));
const p = buildDesign(plan, Number(largeur)).build();
writeFileSync(out + ".dst", writeDST(p));
console.log(f0.length, "formes", plan.elements.length, "éléments", JSON.stringify(stats(p)));
