/** Plan de broderie (JSON produit par l'IA, coordonnées en pixels de la photo) -> Design en mm. */
import { tissuPar } from "./tissus";
import { type Pt, type Poly, circle, ellipse, arcPts, bbox, polyArea, pathLen } from "./geom";
import { Design } from "./design";
import type { AtelierTrait } from "./atelier";
import { texteEnPolygones, policeValide, type Police } from "./fonts";

export type El =
  | { type: "circle"; cx: number; cy: number; r: number; color: string; style?: "fill" | "line"; width?: number; outline?: string; outline_width?: number }
  | { type: "ellipse"; cx: number; cy: number; rx: number; ry: number; angle?: number; color: string; style?: "fill" | "line"; width?: number; outline?: string; outline_width?: number }
  | { type: "polygon"; points: Pt[]; holes?: Pt[][]; smooth?: boolean; color: string; style?: "fill" | "line"; width?: number; outline?: string; outline_width?: number; angle?: number; analytique?: boolean; repetition?: boolean; piece?: number }
  | { type: "polyline"; points: Pt[]; smooth?: boolean; color: string; width?: number; style?: "perles"; ferme?: boolean; atelier?: AtelierTrait; piece?: number;
      /** rang de perles relevé sur grille : chaque point est le centre d'une perle ; deja[i] = perle déjà
       *  brodée par une ligne croisée (on passe dessus d'un point droit) ; pas = taille d'une case */
      grille?: { deja: boolean[]; pas: [number, number] } }
  | { type: "text"; text: string; box: [number, number, number, number]; font?: Police; color: string; outline?: string; outline_width?: number }
  | { type: "arc"; cx: number; cy: number; r: number; start: number; end: number; color: string; width?: number }
  | { type: "cross"; points: Pt[]; color: string; cell?: number };

export type Plan = { fabric?: string; elements: El[]; moteur?: "atelier"; /** trajets hors cadre écartés à la lecture */ ecartes?: number;
  /** Retouche « Alléger » : 1 = densité normale, 0,6 = points espacés (environ 40 % de points en moins sur les surfaces) */
  densite?: number;
  /** Formes déjà sans chevauchement (pièces de bibliothèque) : les couleurs peuvent être regroupées librement */
  sansChevauchement?: boolean };

const FILL_ANGLES = [45, 135, 0, 90, 30, 120];
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Lissage de Chaikin : quelques points de contrôle -> courbe souple (volutes, virgules, ailes). */
export function lisser(pts: Pt[], ferme: boolean, iterations = 3): Pt[] {
  let p = pts.slice();
  if (ferme && p.length > 2) { const a = p[0]!, b = p[p.length - 1]!; if (a[0] === b[0] && a[1] === b[1]) p.pop(); }
  for (let k = 0; k < iterations; k++) {
    const q: Pt[] = [];
    const P = ferme ? [...p, p[0]!] : p;
    if (!ferme) q.push(P[0]!);
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i]!, b = P[i + 1]!;
      q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    if (!ferme) q.push(P[P.length - 1]!);
    p = q;
  }
  return p;
}

function ring(el: El): Pt[] | null {
  switch (el.type) {
    case "circle": return circle(el.cx, el.cy, el.r, 180);
    case "ellipse": return ellipse(el.cx, el.cy, el.rx, el.ry, el.angle ?? 0);
    case "polygon": return el.smooth ? lisser(el.points, true) : el.points;
    default: return null;
  }
}

function path(el: El): Pt[] {
  if (el.type === "text") return [[el.box[0], el.box[1]], [el.box[2], el.box[3]]];
  if (el.type === "polyline") return el.smooth ? lisser(el.points, false) : el.points;
  if (el.type === "cross") return el.points;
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
      case "text": {
        const b = e.box;
        if (typeof e.text !== "string" || !e.text.trim() || e.text.length > 60) return false;
        if (!Array.isArray(b) || b.length !== 4 || !b.every(ok) || b[2] <= b[0] || b[3] <= b[1]) return false;
        if (!policeValide(e.font)) e.font = "romaine";
        return true;
      }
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
export function buildDesign(plan: Plan, widthMm: number, name = "BrodIA", tissu?: string): Design {
  const [x0, y0, x1] = planBounds(plan);
  const k = widthMm / Math.max(1e-6, x1 - x0);
  const T = (q: Pt): Pt => [(q[0] - x0) * k, (q[1] - y0) * k];
  const t0 = tissuPar(tissu), dens = Math.min(1, Math.max(0.5, plan.densite ?? 1));
  // Alléger (Wilcom « Process Stitches ») : rangs et passages plus espacés, sans toucher au dessin
  const t = dens === 1 ? t0 : { ...t0, espacement: Math.min(0.9, t0.espacement / dens), densiteSatin: Math.min(0.9, t0.densiteSatin / dens) };
  const d = new Design(name, plan.fabric ?? "#eeeeee", t);
  d.allege = dens;
  d.sansChevauchement = !!plan.sansChevauchement;
  d.ordreAtelier = plan.moteur === "atelier";
  const fil = fusionnerFils(plan.elements.map((e) => e.color.toLowerCase()));
  let fi = 0;
  for (const el of plan.elements) {
    const color = fil(el.color.toLowerCase());
    const style = "style" in el && el.style ? el.style : (el.type === "circle" || el.type === "ellipse" || el.type === "polygon") ? "fill" : "line";
    const wMm = Math.max(0.7, Math.min(7, ("width" in el && el.width ? el.width : 1.5) * k));
    if (el.type === "text") {
      const polys = texteEnPolygones(el.text.trim(), el.font ?? "romaine", el.box).map((p) => ({ outer: p.outer.map(T), holes: p.holes.map((h) => h.map(T)) }));
      const angle = FILL_ANGLES[fi++ % FILL_ANGLES.length];
      const ow = (el.outline_width ?? 0) * k;
      for (const poly of polys) if (polyArea(poly) >= 0.5) d.fill(color, poly, angle, el.outline?.toLowerCase(), "texte", ow);
    } else if (el.type === "cross") {
      d.cross(color, path(el).map(T), Math.max(2.2, Math.min(4, (el.cell ?? 3 / k) * k)));
    } else if (style === "fill" && (el.type === "circle" || el.type === "ellipse" || el.type === "polygon")) {
      const poly: Poly = { outer: ring(el)!.map(T), holes: el.type === "polygon" ? (el.holes ?? []).filter((h) => h.length >= 3).map((h) => (el.smooth ? lisser(h, true) : h).map(T)) : [] };
      if (polyArea(poly) < 1) continue;
      const ang = el.type === "polygon" && typeof el.angle === "number" && Number.isFinite(el.angle) ? el.angle : FILL_ANGLES[fi++ % FILL_ANGLES.length];
      d.fill(color, poly, ang, "outline" in el ? el.outline?.toLowerCase() : undefined, el.type, ((el as { outline_width?: number }).outline_width ?? 0) * k);
    } else if (el.type === "polyline" && plan.moteur === "atelier" && el.atelier) {
      const p = path(el).map(T);
      const profil = (el.atelier.largeurs ?? [el.width ?? 1]).map(v => v * k);
      if (pathLen(p) >= 0.4) d.ligneAtelier(color, p, profil, el.atelier.mode, el.atelier.groupe);
    } else if (el.type === "polyline" && el.style === "perles" && el.grille) {
      d.perlesGrille(color, el.points.map(T), el.grille.deja, (el.width ?? 1) * k, Math.min(el.grille.pas[0], el.grille.pas[1]) * k);
    } else if (el.type === "polyline" && el.style === "perles") {
      d.perles(color, path(el).map(T), (el.width ?? 1.1 / k) * k, !!el.ferme);
    } else {
      const p = path(el).map(T);
      if (pathLen(p) >= 0.8) d.line(color, p, wMm);
    }
  }
  return d;
}

/** Écart perçu approximatif entre deux couleurs (RGB pondéré, 0 à ~765). */
export function ecartCouleur(a: string, b: string): number {
  const c = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = c(a), [r2, g2, b2] = c(b);
  const rm = (r1! + r2!) / 2;
  return Math.sqrt((2 + rm / 256) * (r1! - r2!) ** 2 + 4 * (g1! - g2!) ** 2 + (2 + (255 - rm) / 256) * (b1! - b2!) ** 2);
}
/** Fusionne les fils presque identiques (même bobine en atelier) : la couleur la plus utilisée représente le groupe.
 *  Seuil prudent : deux bruns à peine différents fusionnent, un brun et un or restent séparés. */
export function fusionnerFils(couleurs: string[], seuil = 40): (c: string) => string {
  const compte = new Map<string, number>();
  for (const c of couleurs) if (/^#[0-9a-f]{6}$/.test(c)) compte.set(c, (compte.get(c) ?? 0) + 1);
  const tri = [...compte.keys()].sort((a, b) => compte.get(b)! - compte.get(a)!);
  const rep = new Map<string, string>(), refs: string[] = [];
  for (const c of tri) { const r = refs.find((x) => ecartCouleur(x, c) < seuil); if (r) rep.set(c, r); else { refs.push(c); rep.set(c, c); } }
  return (c: string) => rep.get(c) ?? c;
}

/** Polices à charger avant de construire le plan. */
export function policesDuPlan(plan: Plan): Police[] {
  return [...new Set(plan.elements.flatMap((e) => (e.type === "text" ? [e.font ?? "romaine"] : [])))] as Police[];
}

/** Retire du plan tout ce qui a la couleur du tissu (l'IA ne doit jamais broder le tissu lui-même)
 *  et les surfaces géantes qui couvrent presque tout le cadre (fond du vêtement pris pour un motif). */
export function retirerTissu(plan: Plan, tissus: string[]): Plan {
  const lab = (h: string) => {
    const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047, Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  };
  const refs = [plan.fabric, ...tissus].filter((h): h is string => !!h && HEX.test(h)).map(lab);
  const proche = (h: string) => { const a = lab(h); return refs.some((b) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) < 14); };
  const [x0, y0, x1, y1] = planBounds(plan);
  const cadre = Math.max(1, (x1 - x0) * (y1 - y0));
  const elements = plan.elements.filter((e) => {
    if (proche(e.color)) return false;
    const r = ring(e);
    if (r && polyArea({ outer: r, holes: [] }) > 0.6 * cadre) return false;
    return true;
  });
  return { ...plan, elements: elements.length ? elements : plan.elements };
}
