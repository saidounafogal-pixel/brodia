/** Retouches simples après numérisation, sans IA ni crédit : supprimer des pièces, alléger, changer la taille.
 *  Les coordonnées sont celles du plan (pixels de la photo recadrée). */
import type { Pt } from "./geom";
import type { El, Plan } from "./plan";

/** Pièce d'un élément : celle donnée à la lecture du dessin, sinon l'élément seul (anciens dessins). */
export const pieceDe = (e: El, i: number): string => ("piece" in e && typeof e.piece === "number" ? `p${e.piece}` : `e${i}`);

function distSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function dansPolygone(p: Pt, ring: Pt[]): boolean {
  let dedans = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!, b = ring[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) dedans = !dedans;
  }
  return dedans;
}

/** Distance entre un point et un élément (0 à l'intérieur d'un remplissage). */
export function distanceElement(p: Pt, e: El): number {
  if (e.type === "polygon") {
    if (dansPolygone(p, e.points) && !(e.holes ?? []).some((h) => dansPolygone(p, h))) return 0;
    let d = Infinity;
    for (const ring of [e.points, ...(e.holes ?? [])]) for (let i = 0; i < ring.length; i++) d = Math.min(d, distSegment(p, ring[i]!, ring[(i + 1) % ring.length]!));
    return d;
  }
  if (e.type === "polyline" || e.type === "cross") {
    const w = e.type === "polyline" ? (e.width ?? 1) / 2 : 0;
    let d = Infinity;
    for (let i = 1; i < e.points.length; i++) d = Math.min(d, distSegment(p, e.points[i - 1]!, e.points[i]!));
    if (e.points.length === 1) d = Math.hypot(p[0] - e.points[0]![0], p[1] - e.points[0]![1]);
    return Math.max(0, d - w);
  }
  if (e.type === "circle") return Math.max(0, Math.hypot(p[0] - e.cx, p[1] - e.cy) - e.r);
  if (e.type === "ellipse") return Math.max(0, Math.hypot(p[0] - e.cx, p[1] - e.cy) - Math.max(e.rx, e.ry));
  if (e.type === "arc") return Math.abs(Math.hypot(p[0] - e.cx, p[1] - e.cy) - e.r);
  if (e.type === "text") { const [x, y, w, h] = e.box; return Math.max(0, x - p[0], p[0] - x - w, y - p[1], p[1] - y - h); }
  return Infinity;
}

/** Pièce touchée : la plus proche du doigt, dans la tolérance donnée (en unités du plan). Les éléments dessus gagnent à égalité. */
export function pieceAuPoint(plan: Plan, p: Pt, tolerance: number, ignorees: ReadonlySet<string> = new Set()): string | null {
  let best: string | null = null, bd = tolerance;
  plan.elements.forEach((e, i) => {
    if (ignorees.has(pieceDe(e, i))) return;
    const d = distanceElement(p, e);
    if (d <= bd) { bd = d; best = pieceDe(e, i); }
  });
  return best;
}

/** Plan retouché : pièces supprimées retirées, densité appliquée. Le plan d'origine n'est jamais modifié. */
export function appliquerRetouches(plan: Plan, r: { supprimees: ReadonlySet<string>; densite: number }): Plan {
  const elements = plan.elements.filter((e, i) => !r.supprimees.has(pieceDe(e, i)));
  if (!elements.length) throw Error("Il ne reste plus aucun élément à broder.");
  const { densite: _ancienne, ...reste } = plan;
  return { ...reste, elements, ...(r.densite < 1 ? { densite: Math.max(0.5, r.densite) } : {}) };
}

/** Cadre du plan (pour le dessin à l'écran et la conversion doigt → plan). */
export function cadrePlan(plan: Plan): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const v = (q: Pt) => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); };
  for (const e of plan.elements) {
    if ("points" in e) e.points.forEach(v);
    else if (e.type === "circle" || e.type === "arc") { v([e.cx - e.r, e.cy - e.r]); v([e.cx + e.r, e.cy + e.r]); }
    else if (e.type === "ellipse") { const m = Math.max(e.rx, e.ry); v([e.cx - m, e.cy - m]); v([e.cx + m, e.cy + m]); }
    else if (e.type === "text") { v([e.box[0], e.box[1]]); v([e.box[0] + e.box[2], e.box[1] + e.box[3]]); }
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, 1, 1];
}
