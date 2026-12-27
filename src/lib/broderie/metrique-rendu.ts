/**
 * Mesure objective de la ressemblance entre un fichier de points et la photo d'origine (27/12/2026).
 * Les points sont tracés à l'échelle de la photo (fil de 0,4 mm) puis comparés au fil de la photo :
 *  - couverture : part du fil de la photo recouverte par des points ;
 *  - précision : part des points posés sur du fil de la photo (pas sur le tissu) ;
 *  - F1 : moyenne harmonique des deux ;
 *  - couleur : part des pixels communs où la couleur du fil brodé est la plus proche de celle de la photo.
 * Sert au banc d'essai et à la boucle d'autocorrection. Fonction pure, testable hors navigateur.
 */
import { STITCH, COLOR_CHANGE, type Pattern } from "./design";

export type Mesure = { couverture: number; precision: number; f1: number; couleur: number };

function lab(r: number, g: number, b: number): [number, number, number] {
  const c = [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047, Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const hexLab = (h: string) => lab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));

/** Masque du fil de la photo : écart au tissu (couleur médiane du bord) au-delà d'un seuil d'Otsu. */
export function masquePhoto(px: ArrayLike<number>, w: number, h: number): Uint8Array {
  const N = w * h, L = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) L.set(lab(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!), i * 3);
  const bord: number[] = [];
  for (let x = 0; x < w; x++) bord.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) bord.push(y * w, y * w + w - 1);
  const med = (j: number) => bord.map((i) => L[i * 3 + j]!).sort((a, b) => a - b)[bord.length >> 1]!;
  const f = [med(0), med(1), med(2)];
  const d = new Uint8Array(N), hist = new Float64Array(256);
  for (let i = 0; i < N; i++) { const v = Math.min(255, 2.2 * Math.hypot(L[i * 3]! - f[0]!, L[i * 3 + 1]! - f[1]!, L[i * 3 + 2]! - f[2]!)); d[i] = v; hist[v]! += 1; }
  let tot = 0, som = 0; for (let i = 0; i < 256; i++) { tot += hist[i]!; som += i * hist[i]!; }
  let wB = 0, sB = 0, best = 0, s = 60;
  for (let t = 0; t < 256; t++) { wB += hist[t]!; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]!; const v = wB * wF * (sB / wB - (som - sB) / wF) ** 2; if (v > best) { best = v; s = t; } }
  s = Math.max(35, s);
  const m = new Uint8Array(N); for (let i = 0; i < N; i++) if (d[i]! > s) m[i] = 1;
  return m;
}

/** Compare un fichier de points à la photo. Le cadre du fichier est calé sur le cadre du fil de la photo
 *  (le même motif, à la même échelle : on aligne les deux rectangles englobants), ou sur le cadre donné. */
export function mesurerRendu(px: ArrayLike<number>, w: number, h: number, p: Pattern, cadre?: [number, number, number, number]): Mesure {
  const M = masquePhoto(px, w, h);
  let ax0 = w, ay0 = h, ax1 = 0, ay1 = 0;
  // cadre connu (rectangle des points dans la photo, en pixels) : calage exact ; sinon cadre du fil de la photo
  if (cadre) [ax0, ay0, ax1, ay1] = cadre;
  else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M[y * w + x]) { if (x < ax0) ax0 = x; if (x > ax1) ax1 = x; if (y < ay0) ay0 = y; if (y > ay1) ay1 = y; }
  const pts = p.stitches.filter((s) => s[2] === STITCH);
  if (!pts.length || ax1 <= ax0) return { couverture: 0, precision: 0, f1: 0, couleur: 0 };
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const [x, y] of pts) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  const kx = (ax1 - ax0) / Math.max(1, bx1 - bx0), ky = (ay1 - ay0) / Math.max(1, by1 - by0), k = (kx + ky) / 2;
  const T = (x: number, y: number): [number, number] => [ax0 + (x - bx0) * k, ay0 + (y - by0) * k];
  const R = new Int8Array(w * h).fill(-1);
  const r = Math.max(0.5, 2 * k); // demi-épaisseur du fil (0,2 mm) en pixels de la photo
  let fil = 0, prev: [number, number] | null = null;
  for (const [x, y, c] of p.stitches) {
    if (c === COLOR_CHANGE) { fil++; prev = null; continue; }
    if (c !== STITCH) { prev = null; continue; }
    const q = T(x, y);
    if (prev) {
      const L = Math.hypot(q[0] - prev[0], q[1] - prev[1]), n = Math.max(1, Math.ceil(L / 0.5));
      for (let i = 0; i <= n; i++) {
        const cx = prev[0] + ((q[0] - prev[0]) * i) / n, cy = prev[1] + ((q[1] - prev[1]) * i) / n;
        for (let yy = Math.floor(cy - r); yy <= Math.ceil(cy + r); yy++) for (let xx = Math.floor(cx - r); xx <= Math.ceil(cx + r); xx++)
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && (xx - cx) ** 2 + (yy - cy) ** 2 <= r * r) R[yy * w + xx] = Math.min(fil, 120);
      }
    }
    prev = q;
  }
  const fils = p.threads.map(hexLab);
  let tp = 0, fp = 0, fn = 0, bon = 0;
  for (let i = 0; i < w * h; i++) {
    const brode = R[i]! >= 0;
    if (brode && M[i]) {
      tp++;
      const lp = lab(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!);
      let bk = 0, bd = Infinity; fils.forEach((f, j) => { const d = Math.hypot(0.35 * (f[0] - lp[0]), f[1] - lp[1], f[2] - lp[2]); if (d < bd) { bd = d; bk = j; } });
      if (fils.length <= 1 || bk === R[i] || p.threads[bk] === p.threads[R[i]!]) bon++;
    } else if (brode) fp++;
    else if (M[i]) fn++;
  }
  const couverture = tp / Math.max(1, tp + fn), precision = tp / Math.max(1, tp + fp);
  return { couverture, precision, f1: (2 * tp) / Math.max(1, 2 * tp + fp + fn), couleur: bon / Math.max(1, tp) };
}
