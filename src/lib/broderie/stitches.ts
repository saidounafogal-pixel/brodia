/** Générateurs de points (mm) : point droit, satin, remplissage tatami, point de croix. */
import { type Pt, type Poly, PathWalker, resample, simplify, rotatePoly, rotatePts, bbox, pathLen, dist } from "./geom";

export function running(path: Pt[], step = 2.2, bean = false): Pt[] {
  const p = resample(simplify(path, 0.05), step);
  if (!bean) return p;
  const out: Pt[] = [p[0]!];
  for (let i = 1; i < p.length; i++) out.push(p[i]!, p[i - 1]!, p[i]!);
  return out;
}

/** Colonne satin centrée sur le chemin (sous-couche comprise). */
export function satin(path: Pt[], width: number, density = 0.38, underlay = true, comp = 0.25): Pt[] {
  const base = resample(simplify(path, 0.02), 0.25);
  const W = new PathWalker(base);
  const total = W.total;
  const w = width + comp; // compensation de tirage
  const out: Pt[] = [];
  if (underlay) {
    out.push(...resample(base, 1.8));
    if (w > 2.0) {
      const n = Math.max(2, Math.floor(total / 1.6));
      for (let i = n; i >= 0; i--) {
        const { p, tan } = W.at((total * i) / n);
        const side = i % 2 ? 1 : -1;
        const k = (w / 2 - 0.45) * side;
        out.push([p[0] - tan[1] * k, p[1] + tan[0] * k]);
      }
      out.push(base[0]!);
    } else {
      out.push(...resample(base, 1.8).reverse());
    }
  }
  const n = Math.max(2, Math.floor(total / density));
  for (let i = 0; i <= n; i++) {
    const { p, tan } = W.at((total * i) / n);
    const side = i % 2 === 0 ? 1 : -1;
    out.push([p[0] - tan[1] * (w / 2) * side, p[1] + tan[0] * (w / 2) * side]);
  }
  return out;
}

type Seg = [number, number];
type Row = { y: number; segs: Seg[] };

/** Lignes de balayage horizontales d'un polygone (règle pair-impair). */
function rows(poly: Poly, spacing: number): Row[] {
  const rings = [poly.outer, ...poly.holes];
  const all = rings.flat();
  const [, y0, , y1] = bbox(all);
  const out: Row[] = [];
  for (let y = y0 + spacing / 2; y < y1; y += spacing) {
    const xs: number[] = [];
    for (const r of rings) {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const a = r[i]!, b = r[j]!;
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((p, q) => p - q);
    const segs: Seg[] = [];
    for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1]! - xs[k]! > 0.3) segs.push([xs[k]!, xs[k + 1]!]);
    out.push({ y, segs });
  }
  return out;
}

/** Regroupe les segments en régions cousables d'un seul tenant (un segment par rangée). */
function regions(rs: Row[]): [number, Seg][][] {
  let open: [number, Seg][][] = [];
  const done: [number, Seg][][] = [];
  for (const { y, segs } of rs) {
    const next: [number, Seg][][] = [];
    const used = new Set<number>();
    for (const reg of open) {
      const last = reg[reg.length - 1]![1];
      const cand = segs.map((s, i) => i).filter((i) => !used.has(i) && segs[i]![0] < last[1] && segs[i]![1] > last[0]);
      if (cand.length === 1) { const i = cand[0]!; reg.push([y, segs[i]!]); used.add(i); next.push(reg); }
      else done.push(reg);
    }
    segs.forEach((s, i) => { if (!used.has(i)) next.push([[y, s]]); });
    open = next;
  }
  return done.concat(open);
}

/** Remplissage tatami (points décalés) + sous-couche perpendiculaire. */
export function tatami(poly: Poly, angle = 45, spacing = 0.42, stitch = 3.2, underlay = true, comp = 0.2, ulSpacing = 2.2, doubleUl = false): { ul: Pt[][]; blocks: Pt[][] } {
  const rp = rotatePoly(poly, -angle);
  const blocks: Pt[][] = [];
  for (const reg of regions(rows(rp, spacing))) {
    const pts: Pt[] = [];
    // pointes plus fines que 0,4 mm : on ne pique pas (sinon empilement et nœud à la pointe)
    reg.filter(([, [a, b]]) => b - a >= 0.4).forEach(([y, [a, b]], k) => {
      a -= comp; b += comp;
      let x0 = a, x1 = b;
      if (k % 2) { x0 = b; x1 = a; }
      const L = Math.abs(x1 - x0);
      const d = x1 >= x0 ? 1 : -1;
      pts.push([x0, y]);
      let pos = stitch * ((k % 3) / 3);
      while (pos < L - 0.6) { if (pos > 0.6) pts.push([x0 + d * pos, y]); pos += stitch; }
      pts.push([x1, y]);
    });
    blocks.push(rotatePts(pts, angle));
  }
  const ul: Pt[][] = [];
  // sous-couche : ancre le tissu avant le remplissage (une passe perpendiculaire, deux passes croisées sur maille/éponge)
  if (underlay) for (const ua of doubleUl ? [angle + 90, angle] : [angle + 90]) {
    const up = rotatePoly(poly, -ua);
    const [, y0, , y1] = bbox(up.outer);
    for (const reg of regions(rows(up, ulSpacing))) {
      const pts: Pt[] = [];
      let k = 0;
      for (const [y, [a, b]] of reg) {
        if (y < y0 + 0.9 || y > y1 - 0.9 || b - a < 2.2) continue;
        const s: Pt[] = k % 2 ? [[b - 0.9, y], [a + 0.9, y]] : [[a + 0.9, y], [b - 0.9, y]];
        pts.push(...resample(s, 3.5));
        k++;
      }
      if (pts.length > 1) ul.push(rotatePts(pts, ua));
    }
  }
  return { ul, blocks };
}

/** Chaîne de points de croix alignés sur la trame (branches répétées, passage caché par le centre). */
export function crossChain(path: Pt[], cell = 3.2, legs = 2): Pt[] {
  const pts = resample(simplify(path, 0.01), 0.2);
  const W = new PathWalker(pts);
  const L = W.total;
  const n = Math.max(1, Math.round(L / cell));
  const h = cell * 0.47;
  const cc: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const c = W.at((L * i) / n).p;
    if (!cc.length || dist(c, cc[cc.length - 1]!) > cell * 0.5) cc.push(c);
  }
  // tracé fermé : la dernière croix retombe sur la première, on ne la brode pas deux fois
  if (cc.length > 2 && dist(cc[0]!, cc[cc.length - 1]!) < cell * 0.6) cc.pop();
  const out: Pt[] = [];
  let cur = cc[0]!;
  const opp = [1, 0, 3, 2];
  cc.forEach(([x, y], i) => {
    const corners: Pt[] = [[x - h, y - h], [x + h, y + h], [x + h, y - h], [x - h, y + h]];
    const nxt = cc[i + 1] ?? [x, y];
    let best: [number, number, number] | null = null;
    for (let s0 = 0; s0 < 4; s0++) {
      for (const u of s0 < 2 ? [2, 3] : [0, 1]) {
        const cost = dist(cur, corners[s0]!) + dist(corners[opp[u]!]!, nxt) * 0.9;
        if (!best || cost < best[0]) best = [cost, s0, u];
      }
    }
    const [, s0, u] = best!;
    const o0 = opp[s0]!, v = opp[u]!;
    for (let l = 0; l < legs; l++) out.push(corners[s0]!, corners[o0]!);
    out.push([x, y]);
    for (let l = 0; l < legs; l++) out.push(corners[u]!, corners[v]!);
    cur = corners[v]!;
  });
  return out;
}

export { pathLen };

/** Point perlé : une rangée de petites perles (colonne satin très courte, 4 passages) le long du tracé,
 *  reliées par un point droit au ras du rang. Imite les broderies perlées et les points noués. */
export function perles(path: Pt[], taille = 1.1, pas = 1.7, ferme = false): Pt[] {
  const W = new PathWalker(path);
  const L = W.total;
  const centres: number[] = [];
  if (L < pas * 0.8) centres.push(L / 2);
  else if (ferme) { const n = Math.max(1, Math.round(L / pas)); for (let i = 0; i < n; i++) centres.push((L * i) / n); }
  else { const n = Math.max(1, Math.round(L / pas)); for (let i = 0; i <= n; i++) centres.push((L * i) / n); }
  // perle ronde : on entre et on sort par l'axe du rang (le fil de liaison passe au milieu, caché sous les perles),
  // 6 passages croisés en éventail entre les deux bords
  const h = taille / 2, e = 0.32 * (taille / 1.1);
  const passes: [number, number][] = [[-e, -1], [-e * 0.6, 1], [-e * 0.2, -1], [e * 0.2, 1], [e * 0.6, -1], [e, 1]];
  const out: Pt[] = [];
  for (const t of centres) {
    const { p, tan } = W.at(t);
    const nx = -tan[1], ny = tan[0];
    // largeur réduite aux extrémités de l'éventail : la perle est ronde, pas carrée
    out.push([p[0] - tan[0] * (e + 0.2), p[1] - tan[1] * (e + 0.2)]);
    for (const [o, c] of passes) { const k = Math.sqrt(Math.max(0.35, 1 - (o / (e + 0.25)) ** 2)); out.push([p[0] + tan[0] * o + nx * c * h * k, p[1] + tan[1] * o + ny * c * h * k]); }
    out.push([p[0] + tan[0] * (e + 0.2), p[1] + tan[1] * (e + 0.2)]);
  }
  return out;
}

/** Perles relevées sur une grille (méthode BRD-030) : entrée au centre de la perle (le fil qui vient de
 *  la perle précédente arrive sous la perle), 5 passages en zigzag sur 62 % de l'espacement, largeur
 *  « taille ». Une perle déjà brodée par une ligne qui croise est traversée par un point droit.
 *  Une perle isolée est verticale, sa longueur vaut celle d'une case. */
export function perlesGrille(centres: Pt[], deja: boolean[], taille: number, caseMm: number): Pt[] {
  const out: Pt[] = [];
  const n = centres.length;
  for (let k = 0; k < n; k++) {
    const q = centres[k]!;
    if (deja[k]) { out.push(q); continue; }
    const nb = centres[k + 1], pv = centres[k - 1];
    let ux = 0, uy = 1, L = caseMm;
    if (nb || pv) { const r = nb ?? pv!; const dx = nb ? r[0] - q[0] : q[0] - r[0], dy = nb ? r[1] - q[1] : q[1] - r[1]; L = Math.hypot(dx, dy) || caseMm; ux = dx / L; uy = dy / L; }
    const nx = -uy, ny = ux, h = 0.31 * L, half = taille / 2;
    const s0: Pt = [q[0] - ux * h, q[1] - uy * h];
    out.push(q);
    [0.1, 0.3, 0.5, 0.7, 0.9].forEach((t, i) => { const sg = i % 2 === 0 ? 1 : -1; out.push([s0[0] + ux * 2 * h * t + nx * half * sg, s0[1] + uy * 2 * h * t + ny * half * sg]); });
  }
  return out;
}
