/**
 * Modèles ORIGINAUX du catalogue de lancement (dessinés pour BrodIA, d'inspiration sahélienne).
 * Unités : mm (largeur réelle par défaut). Sortie : scripts/out/catalogue.json + DST de contrôle.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import type { Plan, El } from "../src/lib/broderie/plan";
import { sanitize, buildDesign } from "../src/lib/broderie/plan";
import { stats } from "../src/lib/broderie/design";
import { writeDST } from "../src/lib/broderie/formats";

type P = [number, number];
const rot = (p: P, c: P, deg: number): P => {
  const t = (deg * Math.PI) / 180, x = p[0] - c[0], y = p[1] - c[1];
  return [c[0] + x * Math.cos(t) - y * Math.sin(t), c[1] + x * Math.sin(t) + y * Math.cos(t)];
};
const diamond = (cx: number, cy: number, hx: number, hy: number): P[] => [[cx, cy - hy], [cx + hx, cy], [cx, cy + hy], [cx - hx, cy]];
const closed = (pts: P[]): P[] => [...pts, pts[0]!];
const poly = (points: P[], color: string, extra: Partial<Extract<El, { type: "polygon" }>> = {}): El => ({ type: "polygon", points, color, style: "fill", ...extra });
const line = (points: P[], color: string, width: number): El => ({ type: "polyline", points, color, width });
const circ = (cx: number, cy: number, r: number, color: string, outline?: string): El => ({ type: "circle", cx, cy, r, color, style: "fill", ...(outline ? { outline } : {}) });
const arc = (cx: number, cy: number, r: number, start: number, end: number, color: string, width: number): El => ({ type: "arc", cx, cy, r, start, end, color, width });
const cross = (points: P[], color: string, cell = 3.2): El => ({ type: "cross", points, color, cell });

const C = {
  or: "#d6a13a", orClair: "#ecc77a", indigo: "#1f2a5c", nuit: "#141a33", bordeaux: "#7a1f2b", terre: "#b5552b",
  sable: "#e3c99a", vert: "#1f5c4a", turquoise: "#1d6f7a", noir: "#151515", blanc: "#f4f1ea", brun: "#5a3418", ocre: "#c98b2c",
};

type Item = { slug: string; title: string; description: string; category: string; tags: string[]; price: number; width: number; fabric: string; featured?: boolean; plan: Plan };
const items: Item[] = [];

// 1. Croix du Sahel : anneau, losange central, quatre branches évasées, fines piqûres
(() => {
  const cx = 60, cy = 75, els: El[] = [];
  els.push(circ(cx, cy, 34, C.indigo));
  els.push(circ(cx, cy, 27, C.blanc));
  for (let k = 0; k < 4; k++) {
    const a = k * 90;
    const arm: P[] = [[cx - 6, cy - 22], [cx + 6, cy - 22], [cx + 11, cy - 58], [cx, cy - 66], [cx - 11, cy - 58]].map((p) => rot(p as P, [cx, cy], a));
    els.push(poly(arm, C.or, { outline: C.brun }));
  }
  els.push(poly(diamond(cx, cy, 15, 15), C.bordeaux, { outline: C.or }));
  els.push(poly(diamond(cx, cy, 6, 6), C.or));
  for (let k = 0; k < 4; k++) {
    const a = 45 + k * 90;
    els.push(line([rot([cx, cy - 30], [cx, cy], a), rot([cx, cy - 44], [cx, cy], a)], C.or, 1.2));
    els.push(circ(...rot([cx, cy - 48], [cx, cy], a), 2.6, C.bordeaux));
  }
  items.push({ slug: "croix-du-sahel", title: "Croix du Sahel", description: "Médaillon central or et indigo, quatre branches évasées et cœur bordeaux. Idéal au centre d'un boubou ou d'une tunique.", category: "motif", tags: ["médaillon", "or", "indigo"], price: 2, width: 120, fabric: C.blanc, featured: true, plan: { fabric: C.blanc, elements: els } });
})();

// 2. Losange de Tillabéri : losanges emboîtés + franges verticales
(() => {
  const cx = 45, cy = 160, els: El[] = [];
  for (let i = 0; i < 9; i++) {
    const x = 21 + i * 6;
    const top = 30 + Math.abs(4 - i) * 9;
    els.push(line([[x, top], [x, cy - 40 + Math.abs(x - cx) * 1.3]], C.noir, 2.2));
    const bot = 290 - Math.abs(4 - i) * 11;
    els.push(line([[x, cy + 40 - Math.abs(x - cx) * 1.3], [x, bot]], C.noir, 2.2));
  }
  els.push(poly(diamond(cx, cy, 40, 52), C.orClair, { outline: C.noir }));
  els.push(poly(diamond(cx, cy, 31, 40), C.noir));
  els.push(poly(diamond(cx, cy, 25, 32), C.orClair));
  els.push(poly(diamond(cx, cy, 17, 22), C.noir));
  for (let i = 0; i < 9; i++) {
    const x = 21 + i * 6;
    els.push(line([[x, 30 + Math.abs(4 - i) * 9 + 2], [x, cy - 42 + Math.abs(x - cx) * 1.3]], C.orClair, 0.7));
  }
  items.push({ slug: "losange-tillaberi", title: "Losange de Tillabéri", description: "Losanges emboîtés noir et or avec franges verticales. Très élégant sur un ensemble moutarde, kaki ou blanc cassé.", category: "plastron", tags: ["losange", "franges", "moderne"], price: 2, width: 90, fabric: "#e3a72f", featured: true, plan: { fabric: "#e3a72f", elements: els } });
})();

// 3. Soleil de Zinder : soleil concentrique et rayons alternés
(() => {
  const cx = 60, cy = 60, els: El[] = [];
  for (let k = 0; k < 16; k++) {
    const a = k * 22.5, L = k % 2 ? 50 : 56;
    const ray: P[] = [rot([cx - 3.2, cy - 30], [cx, cy], a), rot([cx + 3.2, cy - 30], [cx, cy], a), rot([cx, cy - L], [cx, cy], a)];
    els.push(poly(ray, k % 2 ? C.terre : C.or));
  }
  els.push(circ(cx, cy, 30, C.or, C.brun));
  els.push(circ(cx, cy, 22, C.terre));
  els.push(circ(cx, cy, 14, C.or));
  els.push(circ(cx, cy, 6, C.brun));
  els.push(arc(cx, cy, 18, 0, 359, C.sable, 1.0));
  items.push({ slug: "soleil-de-zinder", title: "Soleil de Zinder", description: "Soleil rayonnant en or et terre cuite. Parfait en poitrine, au dos d'une tunique ou sur une casquette agrandi.", category: "motif", tags: ["soleil", "rond", "chaud"], price: 1, width: 110, fabric: C.blanc, plan: { fabric: C.blanc, elements: els } });
})();

// 4. Frise peule : bande de triangles et losanges (bordure de manche ou de bas)
(() => {
  const els: El[] = [], H = 26, L = 220;
  els.push(line([[0, 2], [L, 2]], C.indigo, 2.2));
  els.push(line([[0, H - 2], [L, H - 2]], C.indigo, 2.2));
  for (let x = 6; x + 16 <= L; x += 20) {
    els.push(poly([[x, 5], [x + 16, 5], [x + 8, H / 2]], C.bordeaux));
    els.push(poly([[x + 10, H - 5], [x + 26 > L ? L - 1 : x + 26, H - 5], [x + 18, H / 2]], C.or));
  }
  for (let x = 16; x < L - 8; x += 20) els.push(poly(diamond(x, H / 2, 2.4, 2.4), C.indigo));
  items.push({ slug: "frise-peule", title: "Frise peule", description: "Bordure de triangles bordeaux et or entre deux filets indigo. Pour bas de manches, ourlets et cols droits. Se répète bout à bout.", category: "bordure", tags: ["frise", "bordure", "répétable"], price: 1, width: 220, fabric: C.blanc, plan: { fabric: C.blanc, elements: els } });
})();

// 5. Plastron du Kanem : colonne de trois étoiles à huit branches dans un cadre
(() => {
  const els: El[] = [], W = 70, Hh = 250, cx = W / 2;
  els.push(poly([[0, 0], [W, 0], [W, Hh], [0, Hh]], C.sable, { holes: [[[6, 6], [W - 6, 6], [W - 6, Hh - 6], [6, Hh - 6]]] }));
  els.push(line(closed([[3, 3], [W - 3, 3], [W - 3, Hh - 3], [3, Hh - 3]]), C.brun, 0.7));
  for (const cy of [50, 125, 200]) {
    for (let k = 0; k < 8; k++) {
      const a = k * 45, tip = k % 2 ? 20 : 27;
      const pts: P[] = [[cx, cy - 4], [cx + 6, cy - tip * 0.5], [cx, cy - tip], [cx - 6, cy - tip * 0.5]];
      els.push(poly(pts.map((p) => rot(p, [cx, cy], a)), k % 2 ? C.indigo : C.or));
    }
    els.push(poly(diamond(cx, cy, 7, 7), C.bordeaux));
    els.push(poly(diamond(cx, cy, 2.8, 2.8), C.or));
  }
  for (const cy of [87.5, 162.5]) els.push(poly(diamond(cx, cy, 10, 5), C.indigo));
  items.push({ slug: "plastron-du-kanem", title: "Plastron du Kanem", description: "Bande verticale encadrée, trois étoiles à huit branches or et indigo. Pour plastron de grand boubou ou de kaftan.", category: "plastron", tags: ["étoile", "cadre", "cérémonie"], price: 3, width: 70, fabric: C.blanc, featured: true, plan: { fabric: C.blanc, elements: els } });
})();

// 6. Bauhaus Niamey : composition moderne de cercles et de lignes
(() => {
  const els: El[] = [];
  els.push(line([[20, 10], [20, 200]], C.nuit, 1.2));
  els.push(line([[70, 30], [70, 230]], C.or, 1.2));
  els.push(line([[5, 120], [110, 120]], C.nuit, 1.2));
  els.push(circ(70, 55, 24, C.turquoise));
  els.push(poly([[70, 31], [94, 55], [70, 79]], C.nuit));
  els.push(circ(38, 100, 14, C.or));
  els.push(circ(82, 150, 30, C.terre));
  els.push(circ(82, 150, 18, C.nuit));
  els.push(circ(30, 175, 9, C.bordeaux));
  els.push(arc(82, 150, 38, 200, 340, C.or, 1.4));
  els.push(arc(38, 100, 22, 90, 250, C.nuit, 1.2));
  els.push(circ(60, 215, 6, C.turquoise));
  items.push({ slug: "bauhaus-niamey", title: "Bauhaus Niamey", description: "Composition contemporaine de cercles, demi-lunes et filets. Pour une chemise ou un boubou moderne et minimaliste.", category: "plastron", tags: ["moderne", "cercles", "minimal"], price: 2, width: 115, fabric: C.blanc, plan: { fabric: C.blanc, elements: els } });
})();

// 7. Médaillon de Dosso : point de croix, double bordure et flèches
(() => {
  const els: El[] = [], cx = 55, cy = 55, hx = 30, hy = 34;
  const rh = (h: number, v: number): P[] => closed(diamond(cx, cy, h, v));
  els.push(cross(rh(hx, hy), C.bordeaux, 3.4));
  els.push(cross(rh(hx - 4.5, hy - 5.2), C.bordeaux, 3.4));
  els.push(cross(rh(hx - 11, hy - 12.6), C.bordeaux, 2.8));
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as P[]) els.push(cross(closed(diamond(cx + dx * 11, cy + dy * 12.5, 2.8, 3.2)), C.bordeaux, 2.2));
  els.push(cross([[cx - 3.6, cy - 3.6], [cx + 3.6, cy + 3.6]], C.bordeaux, 2.2));
  els.push(cross([[cx + 3.6, cy - 3.6], [cx - 3.6, cy + 3.6]], C.bordeaux, 2.2));
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as P[]) {
    const n: P = [sx * hy, sy * hx]; const L = Math.hypot(...n); const u: P = [n[0] / L, n[1] / L];
    const p0: P = [cx + (sx * hx) / 2 + u[0] * 5, cy + (sy * hy) / 2 + u[1] * 5];
    const p1: P = [p0[0] + u[0] * 13, p0[1] + u[1] * 13];
    els.push(cross([p0, p1], C.bordeaux, 2.4));
    els.push(cross([[p1[0] - sx * 5.5, p1[1]], p1, [p1[0], p1[1] - sy * 5.5]], C.bordeaux, 2.4));
  }
  items.push({ slug: "medaillon-de-dosso", title: "Médaillon de Dosso", description: "Médaillon au point de croix bordeaux, double bordure et flèches aux quatre coins. Un seul fil : rapide à broder.", category: "motif", tags: ["point de croix", "un fil", "traditionnel"], price: 1, width: 110, fabric: "#ece3d3", plan: { fabric: "#ece3d3", elements: els } });
})();

// 8. Chevrons du fleuve : zigzags parallèles évoquant le fleuve Niger
(() => {
  const els: El[] = [];
  const cols = [C.turquoise, C.indigo, C.or];
  for (let j = 0; j < 3; j++) {
    const pts: P[] = [];
    for (let i = 0; i <= 12; i++) pts.push([15 + j * 12 + (i % 2 ? 14 : 0), i * 18]);
    els.push(line(pts, cols[j]!, 3.2));
  }
  for (let i = 0; i < 6; i++) els.push(poly(diamond(70, 18 + i * 36, 5, 7), C.or));
  items.push({ slug: "chevrons-du-fleuve", title: "Chevrons du fleuve", description: "Trois zigzags turquoise, indigo et or en hommage au fleuve Niger, ponctués de losanges. Pour plastron latéral ou manche.", category: "plastron", tags: ["zigzag", "fleuve", "latéral"], price: 1, width: 80, fabric: C.blanc, plan: { fabric: C.blanc, elements: els } });
})();

// 9. Col royal : demi-col rond orné de losanges (encolure)
(() => {
  const els: El[] = [], cx = 100, cy = 20, R1 = 70, R2 = 92;
  const ring: P[] = [];
  for (let a = 10; a <= 170; a += 2) ring.push([cx + R2 * Math.cos((a * Math.PI) / 180), cy + R2 * Math.sin((a * Math.PI) / 180)]);
  for (let a = 170; a >= 10; a -= 2) ring.push([cx + R1 * Math.cos((a * Math.PI) / 180), cy + R1 * Math.sin((a * Math.PI) / 180)]);
  els.push(poly(ring, C.indigo));
  els.push(arc(cx, cy, R2 + 3, 10, 170, C.or, 1.6));
  els.push(arc(cx, cy, R1 - 3, 10, 170, C.or, 1.6));
  for (let a = 18; a <= 162; a += 12) {
    const t = (a * Math.PI) / 180, R = (R1 + R2) / 2;
    const c: P = [cx + R * Math.cos(t), cy + R * Math.sin(t)];
    els.push(poly(diamond(c[0], c[1], 5, 5).map((p) => rot(p, c, a)), (a / 12) % 2 ? C.or : C.orClair));
  }
  items.push({ slug: "col-royal", title: "Col royal", description: "Encolure ronde indigo bordée de filets or et rythmée de losanges. Se brode avant l'assemblage du col.", category: "col", tags: ["col", "encolure", "indigo"], price: 2, width: 190, fabric: C.blanc, plan: { fabric: C.blanc, elements: els } });
})();

// 10. Calebasse gravée : cercle aux motifs gravés
(() => {
  const els: El[] = [], cx = 50, cy = 50;
  els.push(circ(cx, cy, 44, C.ocre, C.brun));
  for (let k = 0; k < 12; k++) {
    const a = k * 30;
    els.push(line([rot([cx, cy - 12], [cx, cy], a), rot([cx, cy - 40], [cx, cy], a)], C.brun, 1.0));
  }
  for (let k = 0; k < 12; k++) {
    const a = 15 + k * 30;
    const c = rot([cx, cy - 30], [cx, cy], a);
    els.push(poly(diamond(c[0], c[1], 3.5, 5).map((p) => rot(p, c, a)), C.brun));
  }
  els.push(circ(cx, cy, 11, C.brun));
  els.push(circ(cx, cy, 5, C.sable));
  items.push({ slug: "calebasse-gravee", title: "Calebasse gravée", description: "Rond ocre aux gravures brunes, inspiré des calebasses décorées. Chaleureux sur un tissu clair ou un wax uni.", category: "motif", tags: ["rond", "artisanal", "ocre"], price: 1, width: 95, fabric: C.blanc, plan: { fabric: C.blanc, elements: els } });
})();

mkdirSync("scripts/out", { recursive: true });
const out = items.map((it) => {
  const plan = sanitize(it.plan);
  const p = buildDesign(plan, it.width, it.slug).build();
  writeFileSync(`scripts/out/${it.slug}.dst`, writeDST(p));
  const s = stats(p);
  console.log(it.slug.padEnd(22), `${s.largeur_mm}×${s.hauteur_mm} mm`, `${s.points} pts`, `${s.fils.length} fils`, `${s.changements_couleur} chgts`);
  return { ...it, plan, stats: s };
});
writeFileSync("scripts/out/catalogue.json", JSON.stringify(out));
