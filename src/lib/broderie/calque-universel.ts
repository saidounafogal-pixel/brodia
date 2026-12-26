/**
 * Calque universel : relevé exact de la broderie d'une photo, sans dessin à main levée.
 *  1. le tissu est mesuré sur les bords, le fil est tout ce qui s'en distingue nettement ;
 *  2. les pixels de fil sont réduits aux vraies bobines (teinte, la luminosité compte peu : ombres et reflets
 *     d'un même fil restent une seule bobine) ;
 *  3. chaque forme d'une bobine est relevée telle quelle :
 *     - forme fine (bande, pétale, filet, nervure) : satin sur sa ligne centrale avec son épaisseur réelle,
 *       ou point droit si elle est plus fine qu'un satin ;
 *     - forme large : remplissage tatami qui suit exactement son contour et ses trous.
 * Fonction pure (tableau RGBA), testable hors navigateur.
 */
import type { Plan } from "./plan";
import type { Pt } from "./geom";
import { calquerGrille } from "./calque-grille";

export type OptionsCalque = {
  /** échelle de la photo, en mm par pixel */
  mmParPx: number;
  /** satin au-delà : remplissage (mm). Les numériseurs pros passent au tatami entre 6 et 8 mm. */
  satinMaxMm?: number;
  /** en dessous : point droit (mm) */
  satinMinMm?: number;
};
export type ResultatCalque = { plan: Plan; palette: string[]; etiquettes: Uint8Array; fond: string; fil: number; elements: { satin: number; droit: number; tatami: number; briques: number } };

type RGB = [number, number, number];
type Lab = [number, number, number];
const hex = (c: RGB) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

function versLab(r: number, g: number, b: number): Lab {
  const c = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047, Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
/** écart « même bobine » : teinte forte, luminosité faible (ombres et reflets) */
const ecartFil = (a: Lab, b: Lab) => Math.hypot(0.4 * (a[0] - b[0]), a[1] - b[1], a[2] - b[2]);

export function fondDuBord(px: ArrayLike<number>, w: number, h: number): RGB {
  const r: number[] = [], g: number[] = [], b: number[] = [];
  const pousse = (x: number, y: number) => { const k = (y * w + x) * 4; r.push(px[k]!); g.push(px[k + 1]!); b.push(px[k + 2]!); };
  const pas = Math.max(1, Math.floor((w + h) / 400));
  for (let x = 0; x < w; x += pas) for (const y of [0, 1, 2, h - 3, h - 2, h - 1]) if (y >= 0 && y < h) pousse(x, y);
  for (let y = 0; y < h; y += pas) for (const x of [0, 1, 2, w - 3, w - 2, w - 1]) if (x >= 0 && x < w) pousse(x, y);
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
  return [med(r), med(g), med(b)];
}

function otsu(hist: Float64Array): number {
  let total = 0, somme = 0;
  for (let i = 0; i < 256; i++) { total += hist[i]!; somme += i * hist[i]!; }
  let wB = 0, sB = 0, best = 0, seuil = 40;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sB += t * hist[t]!;
    const mB = sB / wB, mF = (somme - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; seuil = t; }
  }
  return seuil;
}

/** Masque du fil et étiquettes de bobine (0 = tissu). */
export function segmenter(px: ArrayLike<number>, w: number, h: number) {
  const fond = fondDuBord(px, w, h), N = w * h;
  const dist = new Uint8Array(N), hist = new Float64Array(256);
  for (let i = 0; i < N; i++) {
    const k = i * 4, d = Math.min(255, Math.hypot(px[k]! - fond[0], px[k + 1]! - fond[1], px[k + 2]! - fond[2]));
    dist[i] = d; hist[d | 0]! += 1;
  }
  const seuil = Math.max(45, otsu(hist));
  // le bord de la photo (liseré, ombre de cadrage) n'est jamais de la broderie
  const bord = Math.max(2, Math.round(Math.min(w, h) * 0.006));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < bord || y < bord || x >= w - bord || y >= h - bord) dist[y * w + x] = 0;
  // bobines : k-moyennes en Lab sur un échantillon de pixels de fil, puis fusion des nuances d'un même fil
  const ech: Lab[] = [], ids: number[] = [];
  let nFil = 0; for (let i = 0; i < N; i++) if (dist[i]! > seuil) nFil++;
  const pas = Math.max(1, Math.floor(nFil / 20000));
  let c = 0;
  for (let i = 0; i < N; i++) if (dist[i]! > seuil && c++ % pas === 0) { const k = i * 4; ech.push(versLab(px[k]!, px[k + 1]!, px[k + 2]!)); ids.push(i); }
  if (ech.length < 30) return null;
  // départ : points les plus éloignés (au plus 10)
  const centres: Lab[] = [ech[0]!];
  while (centres.length < 10) {
    let bi = -1, bd = 0;
    for (let i = 0; i < ech.length; i += 3) { const d = Math.min(...centres.map((m) => ecartFil(ech[i]!, m))); if (d > bd) { bd = d; bi = i; } }
    if (bd < 12 || bi < 0) break; centres.push([...ech[bi]!]);
  }
  let aff = new Int16Array(ech.length);
  for (let it = 0; it < 10; it++) {
    const s = centres.map(() => [0, 0, 0, 0]);
    ech.forEach((p, i) => { let bk = 0, bd = Infinity; centres.forEach((m, k) => { const d = ecartFil(p, m); if (d < bd) { bd = d; bk = k; } }); aff[i] = bk; const t = s[bk]!; t[0]! += p[0]; t[1]! += p[1]; t[2]! += p[2]; t[3]! += 1; });
    centres.forEach((m, k) => { const t = s[k]!; if (t[3]) { m[0] = t[0]! / t[3]!; m[1] = t[1]! / t[3]!; m[2] = t[2]! / t[3]!; } });
    // fusion des centres trop proches (nuances d'éclairage)
    for (let a = 0; a < centres.length; a++) for (let b = centres.length - 1; b > a; b--) if (ecartFil(centres[a]!, centres[b]!) < 16) centres.splice(b, 1);
  }
  // groupes minuscules (< 1,5 % du fil) : absorbés par le plus proche
  const compte = centres.map(() => 0);
  ech.forEach((p) => { let bk = 0, bd = Infinity; centres.forEach((m, k) => { const d = ecartFil(p, m); if (d < bd) { bd = d; bk = k; } }); compte[bk]!++; });
  const garde = centres.filter((_, k) => compte[k]! >= 0.015 * ech.length);
  const bobines = garde.length ? garde : centres;
  // couleur affichée de chaque bobine : médiane RGB de ses pixels
  const coul: number[][][] = bobines.map(() => [[], [], []]);
  const etiq = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (dist[i]! <= seuil) continue;
    const k = i * 4, l = versLab(px[k]!, px[k + 1]!, px[k + 2]!);
    let bk = 0, bd = Infinity; bobines.forEach((m, j) => { const d = ecartFil(l, m); if (d < bd) { bd = d; bk = j; } });
    etiq[i] = bk + 1;
    if ((i & 3) === 0) { coul[bk]![0]!.push(px[k]!); coul[bk]![1]!.push(px[k + 1]!); coul[bk]![2]!.push(px[k + 2]!); }
  }
  const med = (a: number[]) => (a.sort((x, y) => x - y)[a.length >> 1] ?? 0);
  const palette = coul.map((cc) => hex([med(cc[0]!), med(cc[1]!), med(cc[2]!)]));
  void aff; aff = new Int16Array(0);
  return { etiq: lisserEtiquettes(etiq, w, h), palette, fond: hex(fond), nFil };
}

/** Filtre majoritaire 3×3 : retire le bruit de compression sans déplacer les bords. */
function lisserEtiquettes(e: Uint8Array, w: number, h: number): Uint8Array {
  const o = new Uint8Array(e.length);
  const cpt = new Uint16Array(32);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    cpt.fill(0);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      cpt[e[yy * w + xx]!]!++;
    }
    let best = e[y * w + x]!, bv = cpt[best]!;
    for (let k = 0; k < 32; k++) if (cpt[k]! > bv) { bv = cpt[k]!; best = k; }
    o[y * w + x] = bv >= 5 ? best : e[y * w + x]!;
  }
  return o;
}

/** Composantes connexes (8-voisinage) d'une étiquette. */
function composantes(e: Uint8Array, w: number, h: number, lab: number): number[][] {
  const vu = new Uint8Array(e.length), out: number[][] = [];
  for (let i = 0; i < e.length; i++) {
    if (e[i] !== lab || vu[i]) continue;
    const pile = [i], comp: number[] = []; vu[i] = 1;
    while (pile.length) {
      const j = pile.pop()!; comp.push(j);
      const x = j % w, y = (j - x) / w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const k = yy * w + xx; if (!vu[k] && e[k] === lab) { vu[k] = 1; pile.push(k); }
      }
    }
    out.push(comp);
  }
  return out;
}

/** Distance euclidienne exacte au bord (Felzenszwalb), en pixels. */
function distanceBord(m: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e12, f = new Float64Array(Math.max(w, h)), d = new Float64Array(Math.max(w, h)), v = new Int32Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1);
  const g = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = m[i] ? INF : 0;
  const passe = (n: number) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((f[q]! + q * q) - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) { k--; s = ((f[q]! + q * q) - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1]! < q) k++; d[q] = (q - v[k]!) ** 2 + f[v[k]!]!; }
  };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]!; passe(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]!; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]!; passe(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]!; }
  const o = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) o[i] = Math.sqrt(g[i]!);
  return o;
}

/** Squelette (Zhang-Suen) : ligne centrale d'un pixel d'épaisseur. */
function squelette(m: Uint8Array, w: number, h: number): Uint8Array {
  const s = Uint8Array.from(m);
  const P = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : s[y * w + x]!);
  let change = true;
  const retire: number[] = [];
  while (change) {
    change = false;
    for (const etape of [0, 1]) {
      retire.length = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!s[y * w + x]) continue;
        const p2 = P(x, y - 1), p3 = P(x + 1, y - 1), p4 = P(x + 1, y), p5 = P(x + 1, y + 1), p6 = P(x, y + 1), p7 = P(x - 1, y + 1), p8 = P(x - 1, y), p9 = P(x - 1, y - 1);
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
        const seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2]; let A = 0; for (let i = 0; i < 8; i++) if (!seq[i] && seq[i + 1]) A++;
        if (A !== 1) continue;
        if (etape === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
        retire.push(y * w + x);
      }
      if (retire.length) { change = true; for (const i of retire) s[i] = 0; }
    }
  }
  return s;
}

/** Douglas-Peucker sur une suite d'indices de points ; renvoie les indices gardés. */
function simplifierIdx(p: Pt[], tol: number): number[] {
  if (p.length < 3) return p.map((_, i) => i);
  const garde = new Uint8Array(p.length); garde[0] = garde[p.length - 1] = 1;
  const pile: [number, number][] = [[0, p.length - 1]];
  while (pile.length) {
    const [a, b] = pile.pop()!; const A = p[a]!, B = p[b]!;
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1e-9;
    let bi = -1, bd = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i]![0] - A[0]) * dy - (p[i]![1] - A[1]) * dx) / L; if (d > bd) { bd = d; bi = i; } }
    if (bi >= 0) { garde[bi] = 1; pile.push([a, bi], [bi, b]); }
  }
  const out: number[] = []; for (let i = 0; i < p.length; i++) if (garde[i]) out.push(i); return out;
}

/** Contours (extérieur et trous) d'un masque, sur les bords des pixels, simplifiés. */
export function contours(m: Uint8Array, w: number, h: number, tol: number): { ext: Pt[]; trous: Pt[][] }[] {
  // arêtes orientées autour de chaque pixel de bord (sens horaire, y vers le bas) entre coins (x,y)
  const suiv = new Map<number, number[]>(); const W1 = w + 1;
  const key = (x: number, y: number) => y * W1 + x;
  const M = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x]! : 0);
  const ajoute = (a: number, b: number) => { const l = suiv.get(a); if (l) l.push(b); else suiv.set(a, [b]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y * w + x]) continue;
    if (!M(x, y - 1)) ajoute(key(x, y), key(x + 1, y));
    if (!M(x + 1, y)) ajoute(key(x + 1, y), key(x + 1, y + 1));
    if (!M(x, y + 1)) ajoute(key(x + 1, y + 1), key(x, y + 1));
    if (!M(x - 1, y)) ajoute(key(x, y + 1), key(x, y));
  }
  const boucles: Pt[][] = [];
  for (const [depart] of suiv) {
    while ((suiv.get(depart)?.length ?? 0) > 0) {
      const boucle: Pt[] = []; let cur = depart;
      for (let n = 0; n < 1e7; n++) {
        const l = suiv.get(cur); if (!l || !l.length) break;
        const nx = l.pop()!; boucle.push([cur % W1, Math.floor(cur / W1)]); cur = nx;
        if (cur === depart) break;
      }
      if (boucle.length >= 4) boucles.push(boucle);
    }
  }
  const aire = (r: Pt[]) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  // anneau : coupé au point le plus éloigné du départ, chaque moitié simplifiée à part
  const simp = (r: Pt[]) => {
    let far = 0, fd = -1; for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i]![0] - r[0]![0], r[i]![1] - r[0]![1]); if (d > fd) { fd = d; far = i; } }
    const a = r.slice(0, far + 1), b = [...r.slice(far), r[0]!];
    const sa = simplifierIdx(a, tol).map((i) => a[i]!), sb = simplifierIdx(b, tol).map((i) => b[i]!);
    return [...sa, ...sb.slice(1, -1)];
  };
  // sens horaire à l'écran (aire > 0 avec y vers le bas) = extérieur ; sens inverse = trou
  const ext = boucles.filter((b) => aire(b) > 0).map((b) => ({ b, s: simp(b), a: aire(b) }));
  const trous = boucles.filter((b) => aire(b) < 0).map((b) => simp(b));
  const dedans = (p: Pt, r: Pt[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]!, b = r[j]!; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1] || 1e-9) + a[0]) c = !c; } return c; };
  const out = ext.sort((a, b) => a.a - b.a).map((e) => ({ ext: e.s, trous: [] as Pt[][] }));
  for (const t of trous) { if (t.length < 3) continue; const o = out.find((e) => dedans(t[0]!, e.ext)); if (o) o.trous.push(t); }
  return out.filter((o) => o.ext.length >= 3);
}

/** Lignes du squelette entre extrémités et carrefours ; épines courtes supprimées. */
function lignesSquelette(sk: Uint8Array, dt: Float32Array, w: number, h: number): { pts: Pt[]; larg: number[] }[] {
  const N8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
  const voisins = (i: number) => { const x = i % w, y = (i - x) / w, o: number[] = []; for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && sk[yy * w + xx]) o.push(yy * w + xx); } return o; };
  const deg = new Map<number, number>();
  for (let i = 0; i < sk.length; i++) if (sk[i]) deg.set(i, voisins(i).length);
  const noeud = (i: number) => deg.get(i) !== 2;
  const vuArete = new Set<string>(); const lignes: number[][] = [];
  const marque = (a: number, b: number) => vuArete.add(a < b ? a + "," + b : b + "," + a);
  const dejaVu = (a: number, b: number) => vuArete.has(a < b ? a + "," + b : b + "," + a);
  for (const [i] of deg) {
    if (!noeud(i)) continue;
    for (const n of voisins(i)) {
      if (dejaVu(i, n)) continue;
      const l = [i, n]; marque(i, n); let prev = i, cur = n;
      while (!noeud(cur)) {
        const nx = voisins(cur).find((v) => v !== prev && !dejaVu(cur, v));
        if (nx === undefined) break; marque(cur, nx); l.push(nx); prev = cur; cur = nx;
      }
      lignes.push(l);
    }
  }
  // anneaux sans nœud (cercle, cadre fermé)
  for (const [i] of deg) {
    if (noeud(i) || voisins(i).every((v) => dejaVu(i, v))) continue;
    const l = [i]; let prev = -1, cur = i;
    for (let n = 0; n < sk.length; n++) {
      const nx = voisins(cur).find((v) => v !== prev && !dejaVu(cur, v)); if (nx === undefined) break;
      marque(cur, nx); l.push(nx); prev = cur; cur = nx; if (cur === i) break;
    }
    if (l.length > 3) lignes.push(l);
  }
  const out: { pts: Pt[]; larg: number[] }[] = [];
  for (const l of lignes) {
    const pts = l.map((i) => [i % w + 0.5, Math.floor(i / w) + 0.5] as Pt);
    const larg = l.map((i) => Math.max(1, 2 * dt[i]! - 0.5));
    const lon = pts.reduce((s, p, k) => (k ? s + Math.hypot(p[0] - pts[k - 1]![0], p[1] - pts[k - 1]![1]) : 0), 0);
    const bout = (deg.get(l[0]!) === 1) !== (deg.get(l[l.length - 1]!) === 1);
    // épine : branche morte plus courte que l'épaisseur du trait qui la porte
    if (bout && lon < 0.9 * Math.max(...larg)) continue;
    if (lon < 1.5) continue;
    out.push({ pts, larg });
  }
  return out;
}

/** Agrandissement bilinéaire ×k : un trait de 2 px devient un trait de 2k px, dont la ligne centrale est stable. */
function agrandir(px: ArrayLike<number>, w: number, h: number, k: number): Uint8ClampedArray {
  const W = w * k, H = h * k, o = new Uint8ClampedArray(W * H * 4);
  for (let Y = 0; Y < H; Y++) {
    const y = Math.min(h - 1.001, Math.max(0, (Y + 0.5) / k - 0.5)), y0 = Math.floor(y), fy = y - y0;
    for (let X = 0; X < W; X++) {
      const x = Math.min(w - 1.001, Math.max(0, (X + 0.5) / k - 0.5)), x0 = Math.floor(x), fx = x - x0;
      const a = (y0 * w + x0) * 4, b = a + 4, c = a + w * 4, d = c + 4, q = (Y * W + X) * 4;
      for (let j = 0; j < 4; j++) o[q + j] = (px[a + j]! * (1 - fx) + px[b + j]! * fx) * (1 - fy) + (px[c + j]! * (1 - fx) + px[d + j]! * fx) * fy;
    }
  }
  return o;
}

export function calquerUniversel(px0: ArrayLike<number>, w0: number, h0: number, opt0: OptionsCalque & { echelle?: number }): ResultatCalque | null {
  // travail sur une image agrandie (traits fins), résultat ramené aux coordonnées de la photo
  const k = Math.max(1, Math.min(3, Math.round(opt0.echelle ?? 1)));
  const px = k > 1 ? agrandir(px0, w0, h0, k) : px0, w = w0 * k, h = h0 * k;
  const opt = { ...opt0, mmParPx: opt0.mmParPx / k };
  const r = calquerBrut(px, w, h, opt);
  if (!r || k === 1) return r;
  const S = (p: Pt): Pt => [p[0] / k, p[1] / k];
  for (const e of r.plan.elements) {
    const el = e as unknown as { points: Pt[]; holes?: Pt[][]; width?: number; atelier?: { largeurs?: number[] } };
    el.points = el.points.map(S);
    if (el.holes) el.holes = el.holes.map((hh) => hh.map(S));
    if (el.width) el.width /= k;
    if (el.atelier?.largeurs) el.atelier.largeurs = el.atelier.largeurs.map((v) => v / k);
  }
  // étiquettes ramenées à la taille de la photo (point central de chaque bloc)
  const et = new Uint8Array(w0 * h0);
  for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) et[y * w0 + x] = r.etiquettes[(y * k + (k >> 1)) * w + x * k + (k >> 1)]!;
  return { ...r, etiquettes: et };
}

function calquerBrut(px: ArrayLike<number>, w: number, h: number, opt: OptionsCalque): ResultatCalque | null {
  const seg = segmenter(px, w, h);
  if (!seg) return null;
  const { palette, fond } = seg;
  const etiq = Uint8Array.from(seg.etiq);
  const elements: Plan["elements"] = [];
  // Briques (point de croix, perles) : relevées par la grille ; le reste du fil passe par le calque des formes.
  let briques = 0;
  const g = calquerGrille(px instanceof Uint8Array || px instanceof Uint8ClampedArray ? px : Uint8Array.from(px as ArrayLike<number>), w, h);
  if (g && Math.min(g.nettete[0], g.nettete[1]) >= 0.06 && Math.max(g.nettete[0], g.nettete[1]) >= 0.12 && g.cases >= 40 && g.contraste >= 0.55) {
    // une case brodée prend la bobine majoritaire de ses pixels, pour rester cohérente avec le reste du calque
    for (const el of g.plan.elements) {
      const pl = el as unknown as { points: Pt[]; color: string; width: number };
      const [[xa, y], [xb]] = pl.points as [Pt, Pt]; const cnt = new Map<number, number>();
      for (let yy = Math.max(0, Math.floor(y - pl.width / 2)); yy < Math.min(h, Math.ceil(y + pl.width / 2)); yy++) for (let xx = Math.max(0, Math.floor(xa)); xx < Math.min(w, Math.ceil(xb)); xx++) { const e = etiq[yy * w + xx]!; if (e) cnt.set(e, (cnt.get(e) ?? 0) + 1); }
      let best = 0, bv = 0; for (const [k, v] of cnt) if (v > bv) { bv = v; best = k; }
      if (best) pl.color = palette[best - 1]!;
      elements.push(el);
    }
    briques = g.cases;
    for (let i = 0; i < etiq.length; i++) if (g.masque[i]) etiq[i] = 0;
  }
  // le moteur plafonne une colonne satin à 4 mm : au-delà, remplissage ou pétales
  const satinMax = (opt.satinMaxMm ?? 4) / opt.mmParPx, satinMin = (opt.satinMinMm ?? 0.7) / opt.mmParPx;
  const aireMin = Math.max(4, (0.5 / opt.mmParPx) ** 2);
  const nb = { satin: 0, droit: 0, tatami: 0, briques: 0 };
  let angle = 0;
  for (let lab = 1; lab <= palette.length; lab++) {
    const couleur = palette[lab - 1]!;
    for (const comp of composantes(etiq, w, h, lab)) {
      if (comp.length < aireMin) continue;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (const i of comp) { const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const bw = x1 - x0 + 3, bh = y1 - y0 + 3, m = new Uint8Array(bw * bh);
      for (const i of comp) { const x = i % w, y = (i - x) / w; m[(y - y0 + 1) * bw + (x - x0 + 1)] = 1; }
      const decale = (p: Pt): Pt => [p[0] + x0 - 1, p[1] + y0 - 1];
      traiterForme(m, bw, bh, 0);
      function traiterForme(m: Uint8Array, bw: number, bh: number, prof: number) {
        let aire = 0; for (let i = 0; i < m.length; i++) aire += m[i]!;
        if (aire < aireMin) return;
        const dt = distanceBord(m, bw, bh), sk = squelette(m, bw, bh);
        const largeurs: number[] = []; for (let i = 0; i < sk.length; i++) if (sk[i]) largeurs.push(2 * dt[i]!);
        if (!largeurs.length) return;
        largeurs.sort((a, b) => a - b);
        const p85 = largeurs[Math.floor(largeurs.length * 0.85)]!, med = largeurs[largeurs.length >> 1]!;
        const formes = contours(m, bw, bh, 0.7);
        const nbTrous = formes.reduce((s, f) => s + f.trous.length, 0);
        const remplir = () => { for (const c of formes) { elements.push({ type: "polygon", points: c.ext.map(decale), holes: c.trous.map((t) => t.map(decale)), color: couleur, style: "fill", angle: [45, 135, 0, 90][angle++ % 4] } as unknown as Plan["elements"][number]); nb.tatami++; } };
        const satin = (pts0: Pt[], larg0: number[]) => {
          const idx = simplifierIdx(pts0, 0.6);
          const pts = idx.map((i) => decale(pts0[i]!));
          const larg = idx.map((i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 2); k <= Math.min(larg0.length - 1, i + 2); k++) { s += larg0[k]!; n++; } return s / n; });
          if (pts.length < 2) return;
          const moy = larg.reduce((s, v) => s + v, 0) / larg.length, droit = moy < satinMin;
          elements.push({ type: "polyline", points: pts, color: couleur, width: Math.max(...larg),
            atelier: { mode: droit ? "droit" : "satin", groupe: "calque", ...(droit ? {} : { largeurs: larg }) } } as unknown as Plan["elements"][number]);
          if (droit) nb.droit++; else nb.satin++;
        };
        // Rosace, fleur, rond : satin rayonnant du cœur vers le bord (chaque pétale suit son lobe), si la forme
        // est « étoilée » depuis son centre et assez petite pour un satin. Sinon remplissage.
        const rayonnant = () => {
          let cx = 0, cy = 0; for (let i = 0; i < m.length; i++) if (m[i]) { cx += i % bw + 0.5; cy += Math.floor(i / bw) + 0.5; }
          cx /= aire; cy /= aire;
          const M = (x: number, y: number) => { const xi = Math.floor(x), yi = Math.floor(y); return xi >= 0 && yi >= 0 && xi < bw && yi < bh && m[yi * bw + xi] === 1; };
          const n = Math.max(24, Math.min(180, Math.round(Math.sqrt(aire) * 3)));
          const rIn: number[] = [], rOut: number[] = [];
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
            // segments de fil le long du rayon ; petits vides (< 2,5 px : trou de compression, rainure) ignorés
            const segs: [number, number][] = []; let dedans = false, debut = 0;
            for (let r = 0; r < Math.max(bw, bh); r += 0.25) {
              const d = M(cx + dx * r, cy + dy * r);
              if (d && !dedans) { dedans = true; debut = r; }
              if (!d && dedans) { dedans = false; const der = segs[segs.length - 1]; if (der && debut - der[1] < 2.5) der[1] = r; else segs.push([debut, r]); }
            }
            if (segs.length !== 1) return false; // le rayon ressort puis rentre : forme non étoilée
            const entre = segs[0]![0], sortie = segs[0]![1];
            rIn.push(entre); rOut.push(sortie);
          }
          const rMax = Math.max(...rOut), coeur = Math.max(...rIn);
          if (coeur > 0.45 * rMax) return false;
          const r0 = 0.6 / opt.mmParPx, ang = (j: number) => (((j % n) + n) % n / n) * Math.PI * 2;
          // contour lissé, creux (entre pétales) et pointes
          const ro = rOut.map((_, j) => (rOut[(j - 1 + n) % n]! + 2 * rOut[j]! + rOut[(j + 1) % n]!) / 4);
          const creux: number[] = [];
          for (let j = 0; j < n; j++) {
            let mini = true; for (let d = 1; d <= Math.max(1, Math.floor(n / 40)); d++) if (ro[j]! > ro[(j + d) % n]! || ro[j]! > ro[(j - d + n) % n]!) mini = false;
            if (!mini) continue;
            // creux net : au moins 12 % plus bas que les pointes voisines
            let hautG = 0, hautD = 0; for (let d = 1; d < n / 6; d++) { hautG = Math.max(hautG, ro[(j - d + n) % n]!); hautD = Math.max(hautD, ro[(j + d) % n]!); }
            if (ro[j]! < 0.88 * Math.min(hautG, hautD) && (!creux.length || j - creux[creux.length - 1]! > 1)) creux.push(j);
          }
          if (creux.length >= 3) {
            // un satin par pétale, du cœur vers la pointe, largeur réelle à chaque rayon (au plus 4 mm)
            for (let c = 0; c < creux.length; c++) {
              const ja = creux[c]!, jb = creux[(c + 1) % creux.length]! + (c + 1 === creux.length ? n : 0);
              let jm = ja, rm = 0; for (let j = ja; j <= jb; j++) if (ro[j % n]! > rm) { rm = ro[j % n]!; jm = j; }
              const a = ang(jm), dx = Math.cos(a), dy = Math.sin(a);
              const rDeb = Math.max(r0, Math.max(...Array.from({ length: jb - ja + 1 }, (_, k) => rIn[(ja + k) % n]!)) * 0.9);
              if (rm - rDeb < 1.5) continue;
              const pts: Pt[] = [], larg: number[] = [];
              for (let t = 0; t <= 6; t++) {
                const r = rDeb + (rm - rDeb) * (t / 6);
                let cpt = 0; for (let j = ja; j <= jb; j++) if (rOut[j % n]! >= r && rIn[j % n]! <= r) cpt++;
                const lw = Math.min(satinMax, Math.max(1, (r * cpt * 2 * Math.PI) / n));
                pts.push(decale([cx + dx * r, cy + dy * r])); larg.push(t === 6 ? Math.max(0.8, lw * 0.4) : lw);
              }
              elements.push({ type: "polyline", points: pts, color: couleur, width: Math.max(...larg), atelier: { mode: "satin", groupe: "petale", largeurs: larg } } as unknown as Plan["elements"][number]);
              nb.satin++;
            }
            return true;
          }
          // rond sans pétales : satin rayonnant seulement s'il est petit (pastille, cœur de fleur)
          if (rMax - Math.min(...rIn) > satinMax) return false;
          const pts: Pt[] = [], larg: number[] = [];
          for (let k = 0; k <= n; k++) {
            const j = k % n, a = ang(j), ri = Math.max(rIn[j]!, r0 * 0.5), roj = rOut[j]!;
            const rho = (ri + roj) / 2; pts.push(decale([cx + Math.cos(a) * rho, cy + Math.sin(a) * rho])); larg.push(Math.max(1, roj - ri));
          }
          elements.push({ type: "polyline", points: pts, color: couleur, width: Math.max(...larg), atelier: { mode: "satin", groupe: "rosace", largeurs: larg } } as unknown as Plan["elements"][number]);
          nb.satin++; return true;
        };
        if (p85 > satinMax) return rayonnant() || remplir();
        if (nbTrous) {
          // anneau fin (cadre, contour) : satin tout autour ; trou petit devant l'épaisseur (fleur à cœur) : remplissage
          let aireTrous = 0; for (const f of formes) for (const t of f.trous) { let a2 = 0; for (let i = 0; i < t.length; i++) { const p = t[i]!, q = t[(i + 1) % t.length]!; a2 += p[0] * q[1] - q[0] * p[1]; } aireTrous += Math.abs(a2) / 2; }
          if (aireTrous < 6 * p85 * p85) return rayonnant() || remplir();
          // anneau : seulement ses lignes fines ; ce qui dépasse (feuilles, pétales accrochés) est traité ensuite
          const traits: { pts: Pt[]; larg: number[] }[] = [];
          for (const l of lignesSquelette(sk, dt, bw, bh)) {
            const ls = [...l.larg].sort((a, b) => a - b), lm = ls[ls.length >> 1]!;
            if (lm <= 1.6 * med) { satin(l.pts, l.larg); traits.push(l); }
          }
          return resteDe(traits);
        }
        // axe principal : plus long chemin du squelette (deux parcours en largeur)
        const N8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
        const parcours = (dep: number) => {
          const d = new Int32Array(sk.length).fill(-1), par = new Int32Array(sk.length).fill(-1); d[dep] = 0; const f = [dep]; let last = dep;
          for (let q = 0; q < f.length; q++) { const i = f[q]!; last = i; const x = i % bw, y = (i - x) / bw;
            for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue; const k = yy * bw + xx; if (sk[k] && d[k]! < 0) { d[k] = d[i]! + 1; par[k] = i; f.push(k); } } }
          return { last, par };
        };
        let dep = -1; for (let i = 0; i < sk.length; i++) if (sk[i]) { dep = i; break; }
        const A = parcours(dep).last, { last: B, par } = parcours(A);
        const chemin: number[] = []; for (let c = B; c >= 0; c = par[c]!) chemin.push(c);
        const pts = chemin.map((i) => [i % bw + 0.5, Math.floor(i / bw) + 0.5] as Pt);
        const larg = chemin.map((i) => Math.max(1, 2 * dt[i]! - 0.5));
        let lon = 0; for (let k = 1; k < pts.length; k++) lon += Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1]);
        // forme ramassée (tache, pétale large, fleur) : remplissage ; forme allongée : satin sur son axe
        if (lon < 2.5 * Math.max(med, 1) || chemin.length < 2) return rayonnant() || remplir();
        // prolonge l'axe jusqu'aux pointes (le squelette s'arrête à une demi-épaisseur du bout)
        const prolonge = (a: Pt, b: Pt, r: number): Pt => { const dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy) || 1; return [a[0] + dx / L * r, a[1] + dy / L * r]; };
        if (pts.length >= 2) {
          const k = Math.min(3, pts.length - 1);
          pts.unshift(prolonge(pts[0]!, pts[k]!, larg[0]! / 2)); larg.unshift(Math.max(0.8, larg[0]! * 0.35));
          const n = pts.length; pts.push(prolonge(pts[n - 1]!, pts[Math.max(0, n - 1 - k)]!, larg[larg.length - 1]! / 2)); larg.push(Math.max(0.8, larg[larg.length - 1]! * 0.35));
        }
        satin(pts, larg);
        resteDe([{ pts, larg }]);
        // reste de la forme non couvert par ces satins (branches, feuilles accrochées) : traité à part
        function resteDe(traits: { pts: Pt[]; larg: number[] }[]) {
        if (prof >= 6) return;
        const couvert = new Uint8Array(m.length);
        for (const t of traits) for (let k = 0; k < t.pts.length; k++) {
          const a = t.pts[k]!, b = t.pts[Math.min(k + 1, t.pts.length - 1)]!, r = t.larg[k]! / 2 + 1;
          const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
          for (let j = 0; j <= n; j++) { const p: Pt = [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n];
            for (let y = Math.floor(p[1] - r); y <= Math.ceil(p[1] + r); y++) for (let x = Math.floor(p[0] - r); x <= Math.ceil(p[0] + r); x++) if (x >= 0 && y >= 0 && x < bw && y < bh && Math.hypot(x + 0.5 - p[0], y + 0.5 - p[1]) <= r) couvert[y * bw + x] = 1; }
        }
        const reste = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) reste[i] = m[i] && !couvert[i] ? 1 : 0;
        const etq = new Uint8Array(reste); // composantes du reste
        for (const c of composantes(etq, bw, bh, 1)) {
          if (c.length < Math.max(aireMin, 0.06 * aire)) continue;
          const mm = new Uint8Array(m.length); for (const i of c) mm[i] = 1;
          traiterForme(mm, bw, bh, prof + 1);
        }
        }
      }
    }
  }
  if (!elements.length) return null;
  nb.briques = briques;
  return { plan: { fabric: fond, moteur: "atelier", elements }, palette, etiquettes: seg.etiq, fond, fil: seg.nFil, elements: nb };
}
