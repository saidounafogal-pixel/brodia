import { readFileSync, writeFileSync } from "node:fs";
import { decouper, fabriquerMorceaux, CADRES, tenue } from "../src/lib/broderie/decoupe";
import { writeDST } from "../src/lib/broderie/formats";
import { stats } from "../src/lib/broderie/design";
const plan = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const c = CADRES.find((x) => x.id === process.argv[4])!;
const m = fabriquerMorceaux(decouper(plan, Number(process.argv[3]), c), "t");
console.log(tenue(152, 365, c), m.length);
m.forEach((x, i) => { writeFileSync(`/home/claude/fin/part${i}.dst`, writeDST(x.pattern)); const s = stats(x.pattern); console.log(i, s.largeur_mm, s.hauteur_mm, s.points); });
