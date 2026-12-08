/** Assemblage : éléments -> ordre de couture (regroupement des couleurs) -> points machine (0,1 mm). */
import { tissuPar, TISSU_DEFAUT, type Tissu } from "./tissus";
import { type Pt, type Poly, inPoly, resample, pathLen, dist } from "./geom";
import { tatami, satin, running, crossChain } from "./stitches";

export const STITCH = 0, JUMP = 1, TRIM = 2, COLOR_CHANGE = 3, END = 4;
export type Cmd = typeof STITCH | typeof JUMP | typeof TRIM | typeof COLOR_CHANGE | typeof END;
export type Stitch = [number, number, Cmd]; // x, y en 0,1 mm
export type Pattern = { stitches: Stitch[]; threads: string[]; name: string; fabric: string };

type Op = { color: string; label: string; blocks: Pt[][]; poly?: Poly; ulCount: number };

export class Design {
  ops: Op[] = [];
  constructor(public name: string, public fabric: string, public tissu: Tissu = tissuPar(TISSU_DEFAUT)) {}

  private add(op: Op) {
    op.blocks = op.blocks.filter((b) => b.length > 1);
    if (op.blocks.length) this.ops.push(op);
  }

  fill(color: string, poly: Poly, angle = 45, outline?: string, label = "remplissage", outlineWidth = 0) {
    const t = this.tissu;
    const { ul, blocks } = tatami(poly, angle, t.espacement, t.longueur, true, t.compensation, t.sousCouche, t.doubleSousCouche);
    this.add({ color, label, blocks: [...ul, ...blocks], poly, ulCount: ul.length });
    if (!outline) return;
    const rings = [poly.outer, ...poly.holes].map((r) => [...r, r[0]!]);
    // liseré : satin si une épaisseur est donnée (bordure brodée en relief), sinon point triple
    const b = outlineWidth > 0.8 ? rings.map((r) => satin(r, Math.min(7, outlineWidth), this.tissu.densiteSatin, true, this.tissu.compensation)) : rings.map((r) => running(r, 1.6, true));
    this.add({ color: outline, label: label + "-contour", blocks: b, ulCount: 0 });
  }

  line(color: string, path: Pt[], width = 1.2, label = "ligne") {
    if (path.length < 2) return;
    const b = width <= 0.8 ? running(path, 2.0, true) : satin(path, Math.min(7, width), this.tissu.densiteSatin, true, this.tissu.compensation);
    this.add({ color, label, blocks: [b], ulCount: 0 });
  }

  cross(color: string, path: Pt[], cell = 3.2, label = "croix") {
    if (path.length < 2) return;
    this.add({ color, label, blocks: [crossChain(path, cell)], ulCount: 0 });
  }

  /** Regroupe les couleurs sans casser la superposition : un élément ne peut passer avant
   *  un élément d'une autre couleur qu'il chevauche (grille d'occupation de 1 mm). */
  order() {
    const cells = this.ops.map((op) => {
      const s = new Set<string>();
      for (const b of op.blocks) for (const p of resample(b, 0.8)) s.add(`${Math.floor(p[0])},${Math.floor(p[1])}`);
      return s;
    });
    const n = this.ops.length;
    const preds: Set<number>[] = this.ops.map(() => new Set());
    for (let j = 0; j < n; j++)
      for (let i = 0; i < j; i++) {
        if (this.ops[i]!.color === this.ops[j]!.color) continue;
        const [a, b] = cells[i]!.size < cells[j]!.size ? [cells[i]!, cells[j]!] : [cells[j]!, cells[i]!];
        for (const c of a) if (b.has(c)) { preds[j]!.add(i); break; }
      }
    const done = new Set<number>();
    const seq: number[] = [];
    let cur: string | null = null;
    while (seq.length < n) {
      const avail: number[] = [];
      for (let k = 0; k < n; k++) if (!done.has(k) && [...preds[k]!].every((p) => done.has(p))) avail.push(k);
      let k = avail.find((a) => this.ops[a]!.color === cur);
      if (k === undefined) {
        const cnt = new Map<string, number>();
        for (const a of avail) cnt.set(this.ops[a]!.color, (cnt.get(this.ops[a]!.color) ?? 0) + 1);
        const best = Math.max(...cnt.values());
        k = avail.find((a) => cnt.get(this.ops[a]!.color) === best)!;
      }
      seq.push(k); done.add(k); cur = this.ops[k]!.color;
    }
    this.ops = seq.map((k) => this.ops[k]!);
  }

  build(): Pattern {
    this.order();
    const st: Stitch[] = [];
    const threads: string[] = [];
    let last: Pt | null = null, prev: Pt | null = null, cur: string | null = null;
    const S = (p: Pt, c: Cmd = STITCH) => st.push([p[0] * 10, p[1] * 10, c]);
    const lock = (p: Pt, q: Pt) => {
      const L = dist(p, q) || 1;
      // point d'arrêt : aller-retour de 0,8 mm sans repiquer plusieurs fois le même trou
      const u: Pt = [((q[0] - p[0]) / L) * 0.8, ((q[1] - p[1]) / L) * 0.8];
      for (const f of [1, 0.4, 1, 0]) S([p[0] + u[0] * f, p[1] + u[1] * f]);
    };
    let piqures: Piqures = new Map();
    for (const op of this.ops) {
      if (op.color !== cur) {
        piqures = new Map();
        if (cur !== null && last && prev) { lock(last, prev); st.push([last[0] * 10, last[1] * 10, TRIM]); st.push([last[0] * 10, last[1] * 10, COLOR_CHANGE]); last = null; }
        threads.push(op.color); cur = op.color;
      }
      op.blocks.forEach((b0, bi) => {
        // point de croix : jamais redécoupé (sinon chaque branche repasse par le centre de la croix)
        const croix = op.label.startsWith("croix");
        const r = !croix && pathLen(b0) ? resample(b0, 4.5) : b0;
        const b = croix ? r : nettoyerBloc(r, piqures);
        if (b.length < 2) return;
        const p0 = b[0]!;
        let tie = true;
        if (last) {
          const d = dist(last, p0);
          const hidden = d > 0.2 && d < 12 && op.poly && bi === op.ulCount && bi > 0 &&
            resample([last, p0], 0.5).every((p) => inPoly(p, op.poly!));
          if (d <= 2) tie = false;
          else if (hidden) { for (const p of resample([last, p0], 3).slice(1, -1)) S(p); tie = false; }
          else { lock(last, prev ?? last); st.push([last[0] * 10, last[1] * 10, TRIM]); S(p0, JUMP); }
        } else S(p0, JUMP);
        S(p0);
        if (tie) lock(p0, b[1] ?? p0);
        for (let i = 1; i < b.length; i++) S(b[i]!);
        last = b[b.length - 1]!; prev = b[b.length - 2] ?? last;
      });
    }
    if (last && prev) { lock(last, prev); st.push([last[0] * 10, last[1] * 10, TRIM]); }
    return normalize({ stitches: st, threads, name: this.name, fabric: this.fabric });
  }
}

/** Règles de production, appliquées à chaque bloc avant écriture, pour éviter casses de fil et nœuds (« nids d'oiseau ») :
 *  1. aucun point plus court que 0,4 mm : l'aiguille repiquerait presque dans le même trou, le fil s'use et casse ;
 *  2. jamais plus de 4 piqûres d'un même fil dans un carré de 0,4 mm : l'empilement fait des nœuds et casse l'aiguille ;
 *  3. aucun point plus long que 4,5 mm dans un remplissage ou un contour (découpage automatique).
 *  Le point de croix, qui partage volontairement ses trous d'angle, est exempté. Les points d'arrêt ne passent pas par ici. */
export const MIN_POINT_MM = 0.4, CASE_MM = 0.4, MAX_PIQURES = 4;
export type Piqures = Map<number, number>;
const caseDe = (p: Pt) => (Math.floor(p[0] / CASE_MM) * 73856093) ^ (Math.floor(p[1] / CASE_MM) * 19349663);
export function nettoyerBloc(b: Pt[], piqures: Piqures): Pt[] {
  if (b.length < 2) return b;
  const out: Pt[] = [b[0]!];
  piqures.set(caseDe(b[0]!), (piqures.get(caseDe(b[0]!)) ?? 0) + 1);
  for (let i = 1; i < b.length; i++) {
    const p = b[i]!, dernier = i === b.length - 1;
    if (!dernier && dist(p, out[out.length - 1]!) < MIN_POINT_MM) continue;
    const k = caseDe(p), n = piqures.get(k) ?? 0;
    if (!dernier && n >= MAX_PIQURES) continue;
    piqures.set(k, n + 1);
    out.push(p);
  }
  // le dernier point ne doit pas non plus être trop proche de l'avant-dernier
  if (out.length > 2 && dist(out[out.length - 1]!, out[out.length - 2]!) < MIN_POINT_MM) out.splice(out.length - 2, 1);
  return out;
}

/** Arrondit au 0,1 mm, recentre sur l'origine, découpe les sauts > 12 mm (limite DST), ajoute la fin. */
export function normalize(p: Pattern, maxMove = 120): Pattern {
  const xs = p.stitches.map((s) => s[0]), ys = p.stitches.map((s) => s[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const out: Stitch[] = [];
  let x = 0, y = 0;
  for (const [sx, sy, c] of p.stitches) {
    const tx = Math.round(sx - cx), ty = Math.round(sy - cy);
    if (c === STITCH || c === JUMP) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(tx - x), Math.abs(ty - y)) / maxMove));
      const cmd: Cmd = c === STITCH && n > 1 ? STITCH : c;
      for (let i = 1; i <= n; i++) out.push([Math.round(x + ((tx - x) * i) / n), Math.round(y + ((ty - y) * i) / n), i < n && c === JUMP ? JUMP : cmd]);
      x = tx; y = ty;
    } else out.push([x, y, c]);
  }
  out.push([x, y, END]);
  return { ...p, stitches: out };
}

export function stats(p: Pattern) {
  let points = 0, sauts = 0, coupes = 0, cc = 0, max = 0;
  let px: number | null = null, py = 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y, c] of p.stitches) {
    if (c === STITCH) {
      points++;
      if (px !== null) max = Math.max(max, Math.hypot(x - px, y - py) / 10);
      px = x; py = y;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    } else {
      px = null;
      if (c === JUMP) sauts++; else if (c === TRIM) coupes++; else if (c === COLOR_CHANGE) cc++;
    }
  }
  return {
    points, sauts, coupes, changements_couleur: cc,
    largeur_mm: Math.round(x1 - x0) / 10, hauteur_mm: Math.round(y1 - y0) / 10,
    point_max_mm: Math.round(max * 100) / 100,
    duree_min: Math.round(points / 700),
    fils: [...new Set(p.threads)], ordre_aiguilles: p.threads,
  };
}
