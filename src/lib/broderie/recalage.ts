/**
 * Recalage : l'IA dessine (elle comprend la structure : nombre de pétales, feuilles, cadres doubles),
 * puis le dessin est recalé sur la photo. Aucune forme n'est ajoutée ni retirée.
 * Règles de numériseur :
 *  - les copies d'un même motif (mêmes fil, groupe, longueur et profil) reçoivent TOUTES la même correction,
 *    la médiane mesurée sur l'ensemble des copies : la symétrie et la régularité sont conservées ;
 *  - une forme garde sa géométrie (une droite reste droite, une courbe garde sa courbure) : elle est
 *    seulement décalée d'un bloc, épaissie ou amincie selon son profil, allongée ou raccourcie à ses pointes ;
 *  - l'épaisseur d'un trait se mesure sans déborder sur le trait voisin de même fil.
 */
import type { Plan } from "./plan";
import type { Pt } from "./geom";
import { segmenter } from "./calque-universel";

export type BilanRecalage = { familles: number; satins: number; remplissages: number; deplacementMoyen: number; facteurLargeur: number };

function versLab(h: string): [number, number, number] {
  const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047, Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const ecart = (a: string, b: string) => { const x = versLab(a), y = versLab(b); return Math.hypot(0.4 * (x[0] - y[0]), x[1] - y[1], x[2] - y[2]); };
const mediane = (v: number[]) => { if (!v.length) return NaN; const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]!; };

type Trait = { type: "polyline"; points: Pt[]; color: string; width?: number; atelier: { mode?: string; groupe?: string; largeurs?: number[]; analytique?: boolean } };
type Poly = { type: "polygon"; points: Pt[]; holes?: Pt[][]; color: string };

const K = 9; // positions de mesure le long d'un trait (0 = départ, 1 = arrivée)

function point(pts: Pt[], L: number[], s: number): { p: Pt; t: Pt } {
  const tot = L[L.length - 1]!, x = s * tot;
  let j = 0; while (j < L.length - 2 && L[j + 1]! < x) j++;
  const a = pts[j]!, b = pts[j + 1]!, u = (x - L[j]!) / Math.max(1e-9, L[j + 1]! - L[j]!);
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  return { p: [a[0] + dx * u, a[1] + dy * u], t: [dx / l, dy / l] };
}
const longueurs = (pts: Pt[]) => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1])); return L; };
const profilEn = (prof: number[], s: number) => { const u = s * (prof.length - 1), a = Math.floor(u), f = u - a; return prof[Math.min(a, prof.length - 1)]! * (1 - f) + prof[Math.min(a + 1, prof.length - 1)]! * f; };

export function recalerPlan(plan: Plan, px: ArrayLike<number>, w: number, h: number): { plan: Plan; bilan: BilanRecalage } | null {
  const seg = segmenter(px, w, h);
  if (!seg) return null;
  const { etiq, palette } = seg;
  const bobine = (c: string) => { let best = 0, bd = 30; palette.forEach((p, k) => { const d = ecart(p, c); if (d < bd) { bd = d; best = k + 1; } }); return best; };
  const dedans = (lab: number, x: number, y: number) => { const xi = Math.floor(x), yi = Math.floor(y); if (xi < 0 || yi < 0 || xi >= w || yi >= h) return false; const e = etiq[yi * w + xi]!; return lab ? e === lab : e > 0; };

  const els = plan.elements as unknown as (Trait | Poly | { type: string })[];
  // axes des traits par fil, pour borner les mesures au trait voisin
  const traits = els.map((e, i) => ({ e, i })).filter((x): x is { e: Trait; i: number } => x.e.type === "polyline" && !!(x.e as Trait).atelier && (x.e as Trait).points.length >= 2);
  const echantillons = new Map<string, { p: Pt; i: number }[]>();
  for (const { e, i } of traits) {
    const L = longueurs(e.points), tot = L[L.length - 1]!; if (tot < 0.5) continue;
    const n = Math.max(2, Math.ceil(tot / 1.5)), liste = echantillons.get(e.color) ?? [];
    for (let k = 0; k <= n; k++) liste.push({ p: point(e.points, L, k / n).p, i });
    echantillons.set(e.color, liste);
  }
  const cacheVoisins = new Map<string, { p: Pt; i: number }[]>();
  const voisinsDe = (c: string) => { let v = cacheVoisins.get(c); if (!v) { v = []; for (const [c2, l] of echantillons) if (c2 === c || ecart(c2, c) < 30) v.push(...l); cacheVoisins.set(c, v); } return v; };
  const voisin = (c: string, p: Pt, i: number, nx: number, ny: number, sens: number) => {
    // distance, dans la direction (nx,ny)*sens, au plus proche axe d'un AUTRE trait de même fil
    let best = Infinity;
    for (const q of voisinsDe(c)) {
      if (q.i === i) continue;
      const dx = q.p[0] - p[0], dy = q.p[1] - p[1], along = (dx * nx + dy * ny) * sens;
      if (along <= 0.3) continue;
      const lat = Math.abs(dx * -ny + dy * nx);
      if (lat > Math.max(1.5, along * 0.6)) continue;
      if (along < best) best = along;
    }
    return best;
  };

  // mesure de chaque trait : demi-largeurs réelles de part et d'autre, aux K positions ; pointes
  type Mesure = { ratio: (number | null)[]; larg: (number | null)[]; decal: number[]; extA: number | null; extB: number | null };
  const mesures = new Map<number, Mesure>();
  for (const { e, i } of traits) {
    const lab = bobine(e.color), L = longueurs(e.points), tot = L[L.length - 1]!;
    if (tot < 1) continue;
    const prof = e.atelier.largeurs?.length ? e.atelier.largeurs : [e.width ?? 2];
    const ratio: (number | null)[] = [], larg: (number | null)[] = [], decal: number[] = [];
    for (let k = 0; k < K; k++) {
      const s = 0.06 + (0.88 * k) / (K - 1), { p, t } = point(e.points, L, s), nx = -t[1], ny = t[0];
      const wAI = profilEn(prof, s), R = Math.max(3, wAI * 1.5);
      const bord = (sens: number) => {
        const lim = Math.min(R, voisin(e.color, p, i, nx, ny, sens) / 2);
        if (!dedans(lab, p[0], p[1])) return null;
        let d = 0; while (d < lim && dedans(lab, p[0] + nx * sens * (d + 0.5), p[1] + ny * sens * (d + 0.5))) d += 0.5;
        return d + 0.25;
      };
      const g = bord(1), dr = bord(-1);
      if (g === null || dr === null || e.atelier.mode !== "satin" || Math.max(...prof) < 1.6) { ratio.push(null); larg.push(null); decal.push(g !== null && dr !== null ? (g - dr) / 2 : 0); continue; }
      ratio.push((g + dr) / Math.max(0.5, wAI)); larg.push(g + dr);
      decal.push((g - dr) / 2);
    }
    // pointes : distance du bout dessiné au vrai bout du fil, le long de l'axe (+ = prolonger)
    const pointe = (s: number, sens: number) => {
      const { p, t } = point(e.points, L, s), ux = t[0] * sens, uy = t[1] * sens;
      if (dedans(lab, p[0], p[1])) { const lim = Math.min(4, voisin(e.color, p, i, ux, uy, 1) / 2); let d = 0; while (d < lim && dedans(lab, p[0] + ux * (d + 0.5), p[1] + uy * (d + 0.5))) d += 0.5; return d; }
      let d = 0; while (d < Math.min(4, tot * 0.4) && !dedans(lab, p[0] - ux * (d + 0.5), p[1] - uy * (d + 0.5))) d += 0.5;
      return d < Math.min(4, tot * 0.4) ? -d : null;
    };
    const effile = (k: number) => prof.length >= 3 && prof[k]! < 0.6 * Math.max(...prof);
    const satinE = e.atelier.mode === "satin";
    mesures.set(i, { ratio, larg, decal, extA: satinE && effile(0) ? pointe(0, -1) : null, extB: satinE && effile(prof.length - 1) ? pointe(1, 1) : null });
  }

  // familles : copies d'un même motif (fil, groupe, longueur à 15 % près, même nombre de largeurs)
  const familles: number[][] = [];
  const sig = (e: Trait) => ({ c: e.color, g: e.atelier.groupe ?? "", L: longueurs(e.points).at(-1)!, n: (e.atelier.largeurs ?? []).length });
  for (const { e, i } of traits) {
    const s = sig(e);
    const f = familles.find((fa) => { const t = sig(els[fa[0]!] as Trait); return t.c === s.c && t.g === s.g && t.n === s.n && Math.abs(t.L - s.L) <= 0.15 * Math.max(t.L, s.L) + 0.5; });
    if (f) f.push(i); else familles.push([i]);
  }

  const sortie = [...els] as unknown[];
  let nbS = 0, depl = 0, nDepl = 0; const facteurs: number[] = [];
  for (const fa of familles) {
    // correction commune : médianes sur toutes les copies (une copie seule se corrige seule)
    const ratioK: number[] = [];
    for (let k = 0; k < K; k++) { const v = fa.map((i) => mesures.get(i)?.ratio[k]).filter((x): x is number => typeof x === "number"); ratioK.push(v.length >= Math.max(1, fa.length * 0.4) ? mediane(v) : 1); }
    const r = ratioK.map((v) => Math.max(0.6, Math.min(1.8, v)));
    // largeur absolue mesurée (médiane des copies) : utilisée si la famille compte au moins 4 copies mesurées
    const largK: (number | null)[] = [];
    for (let k = 0; k < K; k++) { const v = fa.map((i) => mesures.get(i)?.larg[k]).filter((x): x is number => typeof x === "number"); largK.push(v.length >= 4 && v.length >= fa.length * 0.5 ? mediane(v) : null); }
    const extA = mediane(fa.map((i) => mesures.get(i)?.extA).filter((x): x is number => typeof x === "number"));
    const extB = mediane(fa.map((i) => mesures.get(i)?.extB).filter((x): x is number => typeof x === "number"));
    facteurs.push(mediane(r));
    for (const i of fa) {
      const e = els[i] as Trait, m = mesures.get(i);
      if (!m) continue;
      const L = longueurs(e.points), tot = L[L.length - 1]!;
      // décalage d'un bloc (médiane sur le trait), borné ; la forme n'est pas tordue
      const dc = mediane(m.decal), lim = Math.max(1, Math.min(3, (e.width ?? 2) * 0.5)), d = Math.max(-lim, Math.min(lim, dc));
      const mil = point(e.points, L, 0.5), nx = -mil.t[1], ny = mil.t[0];
      let pts: Pt[] = e.points.map((p) => [p[0] + nx * d, p[1] + ny * d]);
      depl += Math.abs(d); nDepl++;
      // pointes prolongées ou raccourcies selon la médiane de la famille (au plus 2 px et 15 % de la longueur)
      const allonge = (pp: Pt[], debut: boolean, ext: number) => {
        if (!Number.isFinite(ext) || Math.abs(ext) < 0.25) return pp;
        const e2 = Math.max(-Math.min(2, tot * 0.15), Math.min(Math.min(2, tot * 0.15), ext));
        const a = debut ? pp[0]! : pp[pp.length - 1]!, b = debut ? pp[1]! : pp[pp.length - 2]!;
        const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1, n: Pt = [a[0] + (dx / l) * e2, a[1] + (dy / l) * e2];
        const q = [...pp]; if (debut) q[0] = n; else q[q.length - 1] = n; return q;
      };
      if (e.atelier.mode === "satin") { pts = allonge(pts, true, extA); pts = allonge(pts, false, extB); }
      // profil de largeur : celui de l'IA multiplié par la correction de la famille (forme du profil conservée)
      let atelier = e.atelier;
      if (e.atelier.mode === "satin") {
        const prof = e.atelier.largeurs?.length ? e.atelier.largeurs : [e.width ?? 2];
        const n = Math.max(prof.length, 5);
        const nouveau = Array.from({ length: n }, (_, k) => {
          const s = k / (n - 1), u = Math.min(K - 1, Math.max(0, ((s - 0.06) / 0.88) * (K - 1))), a = Math.floor(u), f = u - a, b = Math.min(K - 1, a + 1);
          const ia = profilEn(prof, s);
          const la = largK[a], lb = largK[b];
          // famille nombreuse : largeur réellement mesurée (bornée), sinon profil IA corrigé par le rapport médian
          if (la !== null && la !== undefined && lb !== null && lb !== undefined) return Math.max(0.5 * ia, Math.min(Math.max(2.5 * ia, ia + 2), la * (1 - f) + lb * f));
          return ia * (r[a]! * (1 - f) + r[b]! * f);
        });
        // bouts effilés : la pointe reste fine (au plus 45 % du plus large)
        const mx = Math.max(...nouveau);
        if (prof[0]! < 0.6 * Math.max(...prof)) nouveau[0] = Math.min(nouveau[0]!, 0.45 * mx);
        if (prof[prof.length - 1]! < 0.6 * Math.max(...prof)) nouveau[n - 1] = Math.min(nouveau[n - 1]!, 0.45 * mx);
        atelier = { ...e.atelier, largeurs: nouveau };
      }
      sortie[i] = { ...e, points: pts, width: Math.max(...(atelier.largeurs ?? [e.width ?? 2])), atelier };
      nbS++;
    }
  }

  // remplissages : recalage rigide (translation ± 3 px, échelle ± 8 %) qui maximise l'accord avec la photo
  let nbR = 0;
  els.forEach((e0, i) => {
    if (e0.type !== "polygon") return;
    const e = e0 as Poly, lab = bobine(e.color);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of e.points) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const dansPoly = (x: number, y: number, r: Pt[]) => { let c = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const p = r[a]!, q = r[b]!; if ((p[1] > y) !== (q[1] > y) && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1] || 1e-9) + p[0]) c = !c; } return c; };
    const score = (dx: number, dy: number, k: number) => {
      let acc = 0;
      for (let y = Math.floor(y0 - 4); y <= y1 + 4; y++) for (let x = Math.floor(x0 - 4); x <= x1 + 4; x++) {
        const ux = (x + 0.5 - dx - cx) / k + cx, uy = (y + 0.5 - dy - cy) / k + cy;
        const inP = dansPoly(ux, uy, e.points) && !(e.holes ?? []).some((hh) => dansPoly(ux, uy, hh));
        const inM = dedans(lab, x + 0.5, y + 0.5);
        if (inP && inM) acc += 1; else if (inP !== inM) acc -= 1;
      }
      return acc;
    };
    if ((x1 - x0) * (y1 - y0) > 40000) return; // grande surface : garder le dessin (calcul trop long, écart négligeable)
    let best = { dx: 0, dy: 0, k: 1, s: score(0, 0, 1) };
    for (const k of [0.92, 0.96, 1, 1.04, 1.08]) for (let dx = -3; dx <= 3; dx += 1) for (let dy = -3; dy <= 3; dy += 1) { const s = score(dx, dy, k); if (s > best.s) best = { dx, dy, k, s }; }
    const T = (p: Pt): Pt => [(p[0] - cx) * best.k + cx + best.dx, (p[1] - cy) * best.k + cy + best.dy];
    sortie[i] = { ...e, points: e.points.map(T), ...(e.holes ? { holes: e.holes.map((hh) => hh.map(T)) } : {}) };
    depl += Math.hypot(best.dx, best.dy); nDepl++; nbR++;
  });

  return { plan: { ...plan, elements: sortie as Plan["elements"] }, bilan: { familles: familles.length, satins: nbS, remplissages: nbR, deplacementMoyen: nDepl ? depl / nDepl : 0, facteurLargeur: mediane(facteurs) } };
}
