/** Plan de broderie (JSON produit par l'IA, coordonnées en pixels de la photo) -> Design en mm. */
import { type Pt, type Poly, circle, ellipse, arcPts, bbox, polyArea, pathLen } from "./geom";
import { Design } from "./design";

export type El =
  | { type: "circle"; cx: number; cy: number; r: number; color: string; style?: "fill" | "line"; width?: number; outline?: string }
  | { type: "ellipse"; cx: number; cy: number; rx: number; ry: number; angle?: number; color: string; style?: "fill" | "line"; width?: number; outline?: string }
  | { type: "polygon"; points: Pt[]; holes?: Pt[][]; color: string; style?: "fill" | "line"; width?: number; outline?: string }
  | { type: "polyline"; points: Pt[]; color: string; width?: number }
  | { type: "arc"; cx: number; cy: number; r: number; start: number; end: number; color: string; width?: number }
  | { type: "cross"; points: Pt[]; color: string; cell?: number };

export type Plan = { fabric?: string; elements: El[] };

const FILL_ANGLES = [45, 135, 0, 90, 30, 120];
const HEX = /^#[0-9a-fA-F]{6}$/;

function ring(el: El): Pt[] | null {
  switch (el.type) {
    case "circle": return circle(el.cx, el.cy, el.r, 180);
    case "ellipse": return ellipse(el.cx, el.cy, el.rx, el.ry, el.angle ?? 0);
    case "polygon": return el.points;
    default: return null;
  }
}

function path(el: El): Pt[] {
  if (el.type === "polyline" || el.type === "cross") return el.points;
  if (el.type === "arc") return arcPts(el.cx, el.cy, el.r, el.start, el.end, Math.max(0.5, el.r / 200));
  const r = ring(el);
  return r ? [...r, r[0]!] : [];
}

/** Nettoie et valide le plan renvoyé par l'IA (rejette ce qui est inutilisable). */
export function sanitize(raw: unknown): Plan {
  const p = raw as Plan;
  if (!p || !Array.isArray(p.elements)) throw new Error("Plan invalide");
  const ok = (n: unknown) => typeof n === "number" && Number.isFinite(n);
  const okPts = (a: unknown) => Array.isArray(a) && a.length >= 2 && a.every((q) => Array.isArray(q) && ok(q[0]) && ok(q[1]));
  const elements = p.elements.filter((e) => {
    if (!e || typeof e !== "object" || !HEX.test((e as El).color ?? "")) return false;
    switch (e.type) {
      case "circle": return ok(e.cx) && ok(e.cy) && ok(e.r) && e.r > 0;
      case "ellipse": return ok(e.cx) && ok(e.cy) && ok(e.rx) && ok(e.ry) && e.rx > 0 && e.ry > 0;
      case "polygon": return okPts(e.points) && e.points.length >= 3;
      case "polyline": case "cross": return okPts(e.points);
      case "arc": return ok(e.cx) && ok(e.cy) && ok(e.r) && ok(e.start) && ok(e.end);
      default: return false;
    }
  });
  if (!elements.length) throw new Error("Aucune forme exploitable");
  return { fabric: HEX.test(p.fabric ?? "") ? p.fabric! : "#eeeeee", elements };
}

export function planBounds(plan: Plan): [number, number, number, number] {
  const pts: Pt[] = [];
  for (const el of plan.elements) pts.push(...(ring(el) ?? path(el)));
  return bbox(pts);
}

/** Construit le Design à la largeur voulue (mm). */
export function buildDesign(plan: Plan, widthMm: number, name = "BrodIA"): Design {
  const [x0, y0, x1] = planBounds(plan);
  const k = widthMm / Math.max(1e-6, x1 - x0);
  const T = (q: Pt): Pt => [(q[0] - x0) * k, (q[1] - y0) * k];
  const d = new Design(name, plan.fabric ?? "#eeeeee");
  let fi = 0;
  for (const el of plan.elements) {
    const color = el.color.toLowerCase();
    const style = "style" in el && el.style ? el.style : (el.type === "circle" || el.type === "ellipse" || el.type === "polygon") ? "fill" : "line";
    const wMm = Math.max(0.7, Math.min(7, ("width" in el && el.width ? el.width : 1.5) * k));
    if (el.type === "cross") {
      d.cross(color, path(el).map(T), Math.max(2.2, Math.min(4, (el.cell ?? 3 / k) * k)));
    } else if (style === "fill" && (el.type === "circle" || el.type === "ellipse" || el.type === "polygon")) {
      const poly: Poly = { outer: ring(el)!.map(T), holes: el.type === "polygon" ? (el.holes ?? []).filter((h) => h.length >= 3).map((h) => h.map(T)) : [] };
      if (polyArea(poly) < 1) continue;
      d.fill(color, poly, FILL_ANGLES[fi++ % FILL_ANGLES.length], "outline" in el ? el.outline?.toLowerCase() : undefined);
    } else {
      const p = path(el).map(T);
      if (pathLen(p) >= 0.8) d.line(color, p, wMm);
    }
  }
  return d;
}
