/** Polices de broderie : texte -> contours (polygones avec trous) pour le remplissage.
 *  Les polices sont chargées une fois (navigateur : /fonts/*.woff ; tests : fichier local). */
import * as opentype from "opentype.js";
import type { Poly, Pt } from "./geom";
import { ringArea } from "./geom";

export const POLICES = {
  romaine: { fichier: "cinzel.woff", label: "Romaine (capitales classiques)" },
  serif: { fichier: "playfair.woff", label: "Serif élégante" },
  baton: { fichier: "montserrat.woff", label: "Bâton moderne (sans serif)" },
  script: { fichier: "greatvibes.woff", label: "Script / calligraphie" },
} as const;
export type Police = keyof typeof POLICES;

const cache = new Map<Police, opentype.Font>();
let chargeur: (fichier: string) => Promise<ArrayBuffer> = async (f) => (await fetch(`/fonts/${f}`)).arrayBuffer();

/** Pour les tests hors navigateur. */
export function setChargeurPolices(fn: (fichier: string) => Promise<ArrayBuffer>) { chargeur = fn; }

export async function chargerPolices(noms: Iterable<Police>) {
  for (const n of new Set(noms)) {
    if (cache.has(n) || !POLICES[n]) continue;
    cache.set(n, opentype.parse(await chargeur(POLICES[n].fichier)));
  }
}

const inRing = (p: Pt, r: Pt[]) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};

/** Contours d'un texte, mis à l'échelle dans la boîte [x0,y0,x1,y1] (déformation légère permise). */
export function texteEnPolygones(texte: string, police: Police, boite: [number, number, number, number], espacement = 0): Poly[] {
  const font = cache.get(police);
  if (!font) throw new Error(`Police non chargée : ${police}`);
  const size = 1000;
  const path = font.getPath(texte, 0, 0, size, { kerning: true, letterSpacing: espacement / 100 } as opentype.RenderOptions);
  const contours: Pt[][] = [];
  let cur: Pt[] = [];
  let last: Pt = [0, 0];
  const push = () => { if (cur.length > 2) contours.push(cur); cur = []; };
  for (const c of path.commands) {
    if (c.type === "M") { push(); last = [c.x, c.y]; cur.push(last); }
    else if (c.type === "L") { last = [c.x, c.y]; cur.push(last); }
    else if (c.type === "Q") {
      for (let i = 1; i <= 8; i++) { const t = i / 8; cur.push([(1 - t) ** 2 * last[0] + 2 * (1 - t) * t * c.x1 + t * t * c.x, (1 - t) ** 2 * last[1] + 2 * (1 - t) * t * c.y1 + t * t * c.y]); }
      last = [c.x, c.y];
    } else if (c.type === "C") {
      for (let i = 1; i <= 10; i++) {
        const t = i / 10, u = 1 - t;
        cur.push([u ** 3 * last[0] + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * last[1] + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y]);
      }
      last = [c.x, c.y];
    } else if (c.type === "Z") push();
  }
  push();
  if (!contours.length) return [];
  // mise à l'échelle dans la boîte
  let a = Infinity, b = Infinity, cx = -Infinity, d = -Infinity;
  for (const r of contours) for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); cx = Math.max(cx, x); d = Math.max(d, y); }
  const [X0, Y0, X1, Y1] = boite;
  const sx = (X1 - X0) / Math.max(1e-6, cx - a), sy = (Y1 - Y0) / Math.max(1e-6, d - b);
  const T = (p: Pt): Pt => [X0 + (p[0] - a) * sx, Y0 + (p[1] - b) * sy];
  const rings = contours.map((r) => r.map(T)).sort((p, q) => Math.abs(ringArea(q)) - Math.abs(ringArea(p)));
  // un contour à l'intérieur d'un nombre impair d'autres = trou
  const polys: Poly[] = [];
  const depth = rings.map((r, i) => rings.filter((o, j) => j !== i && Math.abs(ringArea(o)) > Math.abs(ringArea(r)) && inRing(r[0]!, o)).length);
  rings.forEach((r, i) => {
    if (depth[i]! % 2 === 0) polys.push({ outer: r, holes: [] });
  });
  rings.forEach((r, i) => {
    if (depth[i]! % 2 === 1) {
      const parent = polys.filter((p) => inRing(r[0]!, p.outer)).sort((p, q) => Math.abs(ringArea(p.outer)) - Math.abs(ringArea(q.outer)))[0];
      parent?.holes.push(r);
    }
  });
  return polys;
}

export const policeValide = (p: unknown): p is Police => typeof p === "string" && p in POLICES;
