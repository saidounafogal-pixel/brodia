// Découpage d'un motif trop grand pour le cadre de la machine : plusieurs fichiers, même échelle,
// avec des repères identiques de part et d'autre de chaque coupe pour raccorder les morceaux au millimètre.
import type { Plan, El } from "./plan";
import { buildDesign, planBounds } from "./plan";
import { largeurAtelier } from "./atelier";

type Pt = [number, number];

export type Cadre = { id: string; nom: string; l: number; h: number }; // mm
export const CADRES: Cadre[] = [
  { id: "10x10", nom: "10 × 10 cm", l: 100, h: 100 },
  { id: "13x18", nom: "13 × 18 cm", l: 130, h: 180 },
  { id: "20x30", nom: "20 × 30 cm", l: 200, h: 300 },
  { id: "30x40", nom: "30 × 40 cm", l: 300, h: 400 },
  { id: "36x50", nom: "36 × 50 cm (multi-aiguilles)", l: 360, h: 500 },
];
export const COULEUR_REPERE = "#e5484d";
const MARGE = 8; // mm gardés libres dans le cadre (pied presseur)
const REPERE = 4; // mm : demi-longueur des croix de repère
const ECART = 6; // mm : distance des repères au motif

/** "ok" : le motif tient ; "pivoter" : il tient tourné de 90° ; sinon nombre de morceaux nécessaires. */
export function tenue(lMm: number, hMm: number, c: Cadre): { etat: "ok" | "pivoter" | "decouper"; morceaux: number } {
  const L = c.l - MARGE, H = c.h - MARGE;
  if (lMm <= L && hMm <= H) return { etat: "ok", morceaux: 1 };
  if (lMm <= H && hMm <= L) return { etat: "pivoter", morceaux: 1 };
  // on coupe dans le sens de la plus grande dimension, chaque morceau tenant dans le cadre (dans un sens ou l'autre)
  const long = Math.max(lMm, hMm), court = Math.min(lMm, hMm) + 2 * (ECART + REPERE);
  const pas = court <= L ? H : court <= H ? L : 0;
  if (!pas) return { etat: "decouper", morceaux: 0 }; // trop large même découpé
  return { etat: "decouper", morceaux: Math.ceil(long / (pas - 2 * (ECART + REPERE))) };
}

/** Coupe d'une polyligne par la bande a <= v <= b (v = coordonnée de découpe). */
function couperLigne(pts: Pt[], a: number, b: number, axe: 0 | 1): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  const dans = (p: Pt) => p[axe] >= a && p[axe] <= b;
  const inter = (p: Pt, q: Pt, v: number): Pt => { const t = (v - p[axe]) / (q[axe] - p[axe]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (i === 0) { if (dans(p)) cur.push(p); continue; }
    const q = pts[i - 1]!;
    const pi = dans(p), qi = dans(q);
    if (pi && qi) { cur.push(p); continue; }
    // traversée(s) de bord
    const bords = [a, b].filter((v) => (q[axe] - v) * (p[axe] - v) < 0).sort((u, w) => Math.abs(u - q[axe]) - Math.abs(w - q[axe]));
    for (const v of bords) {
      const x = inter(q, p, v);
      if (cur.length) { cur.push(x); out.push(cur); cur = []; } else cur = [x];
    }
    if (pi) cur.push(p);
  }
  if (cur.length >= 2) out.push(cur);
  return out.filter((c) => c.length >= 2);
}

/** Sutherland-Hodgman sur une bande (polygone fermé). */
function couperPoly(pts: Pt[], a: number, b: number, axe: 0 | 1): Pt[] {
  const plan = (poly: Pt[], v: number, garderSup: boolean) => {
    const res: Pt[] = [];
    const dedans = (p: Pt) => (garderSup ? p[axe] >= v : p[axe] <= v);
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!, q = poly[(i + 1) % poly.length]!;
      const dp = dedans(p), dq = dedans(q);
      if (dp) res.push(p);
      if (dp !== dq) { const t = (v - p[axe]) / (q[axe] - p[axe]); res.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return res;
  };
  return plan(plan(pts, a, true), b, false);
}

function centre(el: El): Pt | null {
  const pts: Pt[] = "points" in el && Array.isArray(el.points) ? (el.points as Pt[]) : [];
  if (pts.length) return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  if ("cx" in el) return [el.cx as number, el.cy as number];
  if (el.type === "text") return [(el.box[0] + el.box[2]) / 2, (el.box[1] + el.box[3]) / 2];
  return null;
}

/** Recadre aussi le profil variable du satin sur la longueur conservée. */
function couperAtelier(el: Extract<El,{type:"polyline"}>, a:number,b:number,axe:0|1):El[]{
  const pts=el.points, ds=[0];
  for(let i=1;i<pts.length;i++)ds.push(ds[i-1]!+Math.hypot(pts[i]![0]-pts[i-1]![0],pts[i]![1]-pts[i-1]![1]));
  const L=ds.at(-1)!;if(!L)return [];
  const morceaux:{points:Pt[];de:number;a:number}[]=[];
  let cur:{points:Pt[];de:number;a:number}|null=null;
  for(let i=1;i<pts.length;i++){
    const p=pts[i-1]!,q=pts[i]!,d=q[axe]-p[axe],long=ds[i]!-ds[i-1]!;
    if(!long)continue;
    let t0=0,t1=1;
    if(Math.abs(d)<1e-9){if(p[axe]<a||p[axe]>b){cur=null;continue;}}
    else {const u=(a-p[axe])/d,v=(b-p[axe])/d;t0=Math.max(0,Math.min(u,v));t1=Math.min(1,Math.max(u,v));}
    if(t1-t0<1e-9){cur=null;continue;}
    const P=(t:number):Pt=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
    const de=(ds[i-1]!+long*t0)/L,fin=(ds[i-1]!+long*t1)/L;
    if(!cur||Math.abs(cur.a-de)>1e-8){cur={points:[P(t0)],de,a:de};morceaux.push(cur);}
    cur.points.push(P(t1));cur.a=fin;
    if(t1<1)cur=null;
  }
  return morceaux.map(m=>{
    const at=el.atelier!;
    if(!at.largeurs)return {...el,points:m.points,ferme:false};
    // Le profil initial est défini sur la longueur totale. Échantillonnage conservateur de la sous-section.
    const largeurs=Array.from({length:32},(_,i)=>largeurAtelier(at.largeurs!,m.de+(m.a-m.de)*i/31));
    return {...el,points:m.points,ferme:false,atelier:{...at,largeurs}};
  });
}

function couperEl(el: El, a: number, b: number, axe: 0 | 1): El[] {
  if(el.type==="polyline" && el.atelier)return couperAtelier(el,a,b,axe);
  if (el.type === "polyline" && !el.smooth) {
    const pts = el.ferme ? [...el.points, el.points[0]!] : el.points;
    return couperLigne(pts as Pt[], a, b, axe).map((p) => ({ ...el, points: p, ferme: false }) as El);
  }
  if (el.type === "polygon" && !el.smooth) {
    const ext = couperPoly(el.points as Pt[], a, b, axe);
    if (ext.length < 3) return [];
    const holes = (el.holes ?? []).map((h) => couperPoly(h as Pt[], a, b, axe)).filter((h) => h.length >= 3);
    return [{ ...el, points: ext, ...(holes.length ? { holes } : { holes: undefined }) } as El];
  }
  // autres formes (cercles, textes, courbes lissées) : entières, dans le morceau qui contient leur centre
  const c = centre(el);
  return c && c[axe] >= a && c[axe] < b ? [el] : [];
}

export type Morceau = { plan: Plan; largeurMm: number; index: number };

/** Découpe le plan (dessiné à widthMm de large) en morceaux pour le cadre choisi. */
export function decouper(plan: Plan, widthMm: number, c: Cadre): Morceau[] {
  const [x0, y0, x1, y1] = planBounds(plan);
  const k = widthMm / Math.max(1e-6, x1 - x0); // mm par unité du plan
  const lMm = widthMm, hMm = (y1 - y0) * k;
  const t = tenue(lMm, hMm, c);
  if (t.etat !== "decouper" || t.morceaux < 2) return [];
  const axe: 0 | 1 = hMm >= lMm ? 1 : 0;
  const deb = axe ? y0 : x0, fin = axe ? y1 : x1;
  const pas = (fin - deb) / t.morceaux;
  const ec = (ECART + REPERE) / k, r = REPERE / k;
  // repères placés de part et d'autre du motif, sur chaque ligne de coupe (identiques dans les deux morceaux voisins)
  const croix = (v: number): El[] => {
    const pos: Pt[] = axe ? [[x0 - ec, v], [x1 + ec, v]] : [[v, y0 - ec], [v, y1 + ec]];
    return pos.flatMap(([px, py]) => [
      { type: "polyline", points: [[px - r, py], [px + r, py]], color: COULEUR_REPERE, width: 0.1 / k } as El,
      { type: "polyline", points: [[px, py - r], [px, py + r]], color: COULEUR_REPERE, width: 0.1 / k } as El,
    ]);
  };
  const out: Morceau[] = [];
  for (let i = 0; i < t.morceaux; i++) {
    const a = deb + i * pas, b = i === t.morceaux - 1 ? fin + 1e-6 : deb + (i + 1) * pas;
    const els = plan.elements.flatMap((el) => couperEl(el, a, b, axe));
    if (!els.length) continue;
    const reperes = [...(i > 0 ? croix(a) : []), ...(i < t.morceaux - 1 ? croix(b) : [])];
    const p: Plan = { ...plan, elements: [...reperes, ...els] };
    // largeur du morceau à la même échelle que le motif entier
    const [px0, , px1] = planBounds(p);
    out.push({ plan: p, largeurMm: (px1 - px0) * k, index: i });
  }
  return out;
}

/** Fabrique les fichiers des morceaux (même échelle, repères brodés en premier avec un fil à retirer). */
export function fabriquerMorceaux(morceaux: Morceau[], titre: string, tissu?: string) {
  return morceaux.map((m) => ({ ...m, pattern: buildDesign(m.plan, m.largeurMm, `${titre} ${m.index + 1}`, tissu).build() }));
}
