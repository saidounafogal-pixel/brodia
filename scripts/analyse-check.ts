import { readFileSync } from "node:fs";
import { lireDST, diagnostiquer } from "../src/lib/broderie/analyse";
for (const f of process.argv.slice(2)) {
  const b = readFileSync(f);
  const p = lireDST(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), f);
  const d = diagnostiquer(p);
  console.log(f.split("/").pop(), JSON.stringify({ ...d, couleurs: d.couleurs.length }));
}
