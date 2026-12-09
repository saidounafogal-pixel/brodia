// Fiche de numérisation : consignes de l'IA (quel point pour quelle zone) appliquées au plan tracé.
// L'IA choisit le style ; les positions d'aiguille restent calculées par le logiciel.
import type { Pt } from "./geom";
import type { Plan, El } from "./plan";

export type Point = "croix" | "satin" | "contour" | "remplissage" | "point_droit" | "chainette";
export type FicheEl = { nom: string; box: [number, number, number, number]; point: Point; largeur_mm: number };

const POINTS: Point[] = ["croix", "satin", "contour", "remplissage", "point_droit", "chainette"];

export function lireFiche(x: unknown): FicheEl[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((e) => {
    const o = e as Partial<FicheEl>;
    const b = o.box;
    if (!Array.isArray(b) || b.length !== 4 || !b.every((v) => Number.isFinite(v))) return [];
    const p = POINTS.includes(o.point as Point) ? (o.point as Point) : "remplissage";
    const l = Math.max(0.4, Math.min(8, Number(o.largeur_mm) || 1.5));
    const [a, c, d, f] = b.map(Number) as [number, number, number, number];
    return [{ nom: String(o.nom ?? "").slice(0, 60), box: [Math.min(a, d), Math.min(c, f), Math.max(a, d), Math.max(c, f)], point: p, largeur_mm: l }];
  });
}

function centre(e: El): Pt | null {
  if ("points" in e && Array.isArray(e.points) && e.points.length) {
    let x = 0, y = 0; for (const p of e.points) { x += p[0]; y += p[1]; } return [x / e.points.length, y / e.points.length];
  }
  if ("cx" in e) return [e.cx, e.cy];
  return null;
}

/** Croix en rangées à l'intérieur d'un polygone (pas = taille d'une croix). */
function croixDansPolygone(pts: Pt[], holes: Pt[][], cell: number, color: string): El[] {
  const anneaux = [pts, ...holes];
  let y0 = Infinity, y1 = -Infinity;
  for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const out: El[] = [];
  for (let y = y0 + cell / 2; y < y1; y += cell) {
    const xs: number[] = [];
    for (const r of anneaux) for (let k = 0; k < r.length; k++) {
      const a = r[k]!, b = r[(k + 1) % r.length]!;
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1]! - xs[k]! >= cell * 0.9) out.push({ type: "cross", points: [[xs[k]! + cell / 2, y], [xs[k + 1]! - cell / 2, y]], color, cell });
  }
  return out;
}

/** Applique la fiche au plan (coordonnées en pixels d'une image W×H, mm = mm par pixel). */
export function appliquerFiche(plan: Plan, fiche: FicheEl[], W: number, H: number, mm: number): Plan {
  if (!fiche.length) return plan;
  const zone = (p: Pt) => {
    const fx = p[0] / W, fy = p[1] / H;
    let best: FicheEl | null = null, ba = Infinity;
    for (const z of fiche) {
      const [a, b, c, d] = z.box, m = 0.01;
      if (fx < a - m || fx > c + m || fy < b - m || fy > d + m) continue;
      const ar = (c - a) * (d - b);
      if (ar < ba) { ba = ar; best = z; }
    }
    return best;
  };
  const elements: El[] = [];
  for (const e of plan.elements) {
    const c = centre(e), z = c ? zone(c) : null;
    if (!z) { elements.push(e); continue; }
    const lpx = z.largeur_mm / mm;
    if (e.type === "polygon") {
      if (z.point === "croix") { elements.push(...croixDansPolygone(e.points, e.holes ?? [], Math.max(lpx, 1.8 / mm), e.color)); continue; }
      if (z.point === "contour" || z.point === "satin") { elements.push({ ...e, style: "line", width: Math.max(lpx, 0.8 / mm) }); continue; }
      if (z.point === "point_droit" || z.point === "chainette") { elements.push({ ...e, style: "line", width: 0.6 / mm }); continue; }
      elements.push(e);
    } else if (e.type === "polyline" && e.style !== "perles") {
      if (z.point === "croix") { elements.push({ type: "cross", points: e.points, color: e.color, cell: Math.max(lpx, 1.8 / mm) }); continue; }
      if (z.point === "point_droit" || z.point === "chainette") { elements.push({ ...e, width: 0.6 / mm }); continue; }
      if (z.point === "satin" || z.point === "contour") { elements.push({ ...e, width: Math.max(lpx, 0.9 / mm) }); continue; }
      elements.push(e);
    } else elements.push(e);
  }
  return { ...plan, elements };
}
