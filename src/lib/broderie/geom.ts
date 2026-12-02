/** Géométrie de base (unités libres, en pratique : mm). y vers le bas. */
export type Pt = [number, number];
export type Ring = Pt[];
export type Poly = { outer: Ring; holes: Ring[] };

export const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function circle(cx: number, cy: number, r: number, n = 0): Ring {
  const k = n || Math.max(48, Math.min(360, Math.round((2 * Math.PI * r) / 0.4)));
  const out: Ring = [];
  for (let i = 0; i < k; i++) {
    const a = (2 * Math.PI * i) / k;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, angleDeg = 0): Ring {
  const k = Math.max(48, Math.min(360, Math.round((Math.PI * (rx + ry)) / 0.4)));
  const t = (angleDeg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const out: Ring = [];
  for (let i = 0; i < k; i++) {
    const a = (2 * Math.PI * i) / k;
    const x = rx * Math.cos(a), y = ry * Math.sin(a);
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}

/** Arc de a0 à a1 (degrés, 0° = droite, 90° = bas), pas ≈ step. */
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, step = 0.5): Pt[] {
  const n = Math.max(8, Math.ceil((Math.abs(((a1 - a0) * Math.PI) / 180) * r) / step));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

export function ringArea(r: Ring): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!, b = r[(i + 1) % r.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export function polyArea(p: Poly): number {
  return Math.abs(ringArea(p.outer)) - p.holes.reduce((s, h) => s + Math.abs(ringArea(h)), 0);
}

export function bbox(pts: Pt[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

function inRing(p: Pt, r: Ring): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function inPoly(p: Pt, poly: Poly): boolean {
  if (!inRing(p, poly.outer)) return false;
  return !poly.holes.some((h) => inRing(p, h));
}

export function rotatePts(pts: Pt[], deg: number): Pt[] {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return pts.map(([x, y]) => [x * c - y * s, x * s + y * c]);
}

export function rotatePoly(p: Poly, deg: number): Poly {
  return { outer: rotatePts(p.outer, deg), holes: p.holes.map((h) => rotatePts(h, deg)) };
}

export function pathLen(p: Pt[]): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += dist(p[i - 1]!, p[i]!);
  return s;
}

/** Point droit : chaque segment découpé en pas ≤ step, sommets conservés. */
export function resample(path: Pt[], step: number): Pt[] {
  if (!path.length) return [];
  const out: Pt[] = [path[0]!];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!;
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let j = 1; j <= n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  return out;
}

/** Simplification Ramer-Douglas-Peucker. */
export function simplify(path: Pt[], tol: number): Pt[] {
  if (path.length < 3) return path.slice();
  const keep = new Uint8Array(path.length);
  keep[0] = 1; keep[path.length - 1] = 1;
  const stack: [number, number][] = [[0, path.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop()!;
    const a = path[i0]!, b = path[i1]!;
    const L = dist(a, b);
    let best = -1, bi = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const p = path[i]!;
      // segment dégénéré (contour fermé : départ = arrivée) -> distance au point
      const d = L < 1e-9 ? dist(a, p) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol && bi > 0) { keep[bi] = 1; stack.push([i0, bi], [bi, i1]); }
  }
  return path.filter((_, i) => keep[i]);
}

/** Interpolation le long d'une polyligne : point, tangente unitaire. */
export class PathWalker {
  pts: Pt[]; s: number[]; total: number;
  constructor(path: Pt[]) {
    this.pts = path;
    this.s = [0];
    for (let i = 1; i < path.length; i++) this.s.push(this.s[i - 1]! + dist(path[i - 1]!, path[i]!));
    this.total = this.s[this.s.length - 1] ?? 0;
  }
  at(t: number): { p: Pt; tan: Pt } {
    const s = this.s, P = this.pts;
    if (P.length < 2) return { p: P[0] ?? [0, 0], tan: [1, 0] };
    t = Math.max(0, Math.min(this.total, t));
    let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m]! <= t) lo = m; else hi = m; }
    const a = P[lo]!, b = P[hi]!;
    const seg = s[hi]! - s[lo]! || 1e-9;
    const f = (t - s[lo]!) / seg;
    // tangente lissée : moyenne des segments voisins
    const i0 = Math.max(0, lo - 1), i1 = Math.min(P.length - 1, hi + 1);
    let tx = P[i1]![0] - P[i0]![0], ty = P[i1]![1] - P[i0]![1];
    const L = Math.hypot(tx, ty) || 1;
    tx /= L; ty /= L;
    return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], tan: [tx, ty] };
  }
}
