/**
 * Reconstruction géométrique des broderies sur grille (perles, point de croix, motifs « pixelisés »).
 *
 * Méthode mise au point à la main sur l'encolure Heemaa (BRD-030, 27/12/2026) puis automatisée :
 *  1. Fond et fil : couleur du bord = tissu, « saillance » = écart de couleur au tissu.
 *  2. Grille : pas horizontal et vertical mesurés séparément (cases souvent rectangulaires), affinés au
 *     millième de pixel par transformée de Fourier, phase lue au même endroit.
 *  3. Symétries : axe vertical global + axes locaux (bandes jumelles). Chaque case est lue par VOTE :
 *     moyenne de la case et de ses copies miroir, une copie n'étant retenue que si son voisinage ressemble
 *     à celui de la case (une copie fausse est écartée d'elle-même).
 *  4. Lecture des perles du fil principal : seuil absolu + contraste local, zones en damier, continuité
 *     des diagonales.
 *  5. Formes pleines (losanges, ronds, filets) : composantes lisses et compactes, remplies (pas des perles).
 *  6. Petits motifs des autres fils : lus sur le masque de leur couleur, rendus symétriques autour de leur
 *     propre axe ; une petite croix devient un gabarit « + » exact ; complétés par le miroir global.
 *  7. Lignes : les perles alignées (vertical, deux diagonales, horizontal) forment des lignes droites ;
 *     une perle peut appartenir à deux lignes qui se croisent (treillis) : la 2e ligne passe dessus.
 *  8. Contrôle et autocorrection : le dessin obtenu est comparé à la photo (recouvrement du fil) pour
 *     plusieurs réglages ; le meilleur est gardé.
 * Fonction pure (tableau RGBA), testable hors navigateur.
 */
import type { Plan, El } from "./plan";
import type { Pt } from "./geom";
import { contours } from "./calque-universel";

type RGB = [number, number, number];
type Lab3 = [number, number, number];

export type ReglagePerles = { contraste: number; seuil: number };
export type InfoPerles = {
  pas: [number, number];
  phase: [number, number];
  nettete: number;
  /** S moyen des joints / S moyen des centres des cases brodées (grille nette : bien en dessous de 1) */
  joints: number;
  axeGlobal: number | null;
  axesLocaux: { x: number; y0: number; y1: number; score: number }[];
  perles: number;
  lignes: number;
  formes: number;
  couleurs: string[];
  fond: string;
  /** recouvrement dessin / fil de la photo (0..1), réglage retenu */
  score: number;
  essais: { reglage: ReglagePerles; score: number }[];
  reglage: ReglagePerles;
};
export type ResultatPerles = { plan: Plan; info: InfoPerles };

/** Le relevé sur grille est proposé seulement s'il est sûr : grille nette, assez de perles, dessin qui
 *  recouvre bien le fil de la photo, peu de fils. Sinon l'IA dessine le motif comme avant. */
export function perlesFiables(i: InfoPerles): boolean {
  // joints : une vraie grille a des joints nettement plus sombres que les centres des cases (≤ 0,86),
  // sauf grille très nette ; un satin lisse ou des anneaux perlés (≈ 0,9) repartent vers l'IA.
  return i.perles >= 150 && i.score >= 0.45 && i.nettete >= 0.05 && i.couleurs.length <= 6 && (i.joints <= 0.86 || i.nettete >= 0.2);
}

const hex = (c: RGB) =>
  "#" +
  c
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

function versLab(r: number, g: number, b: number): Lab3 {
  const c = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047,
    Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!,
    Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dLab = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

function fondDuBord(px: ArrayLike<number>, w: number, h: number): RGB {
  const r: number[] = [],
    g: number[] = [],
    b: number[] = [];
  const pousse = (x: number, y: number) => {
    const k = (y * w + x) * 4;
    r.push(px[k]!);
    g.push(px[k + 1]!);
    b.push(px[k + 2]!);
  };
  const pas = Math.max(1, Math.floor((w + h) / 400));
  for (let x = 0; x < w; x += pas)
    for (const y of [0, 1, 2, h - 3, h - 2, h - 1]) if (y >= 0 && y < h) pousse(x, y);
  for (let y = 0; y < h; y += pas)
    for (const x of [0, 1, 2, w - 3, w - 2, w - 1]) if (x >= 0 && x < w) pousse(x, y);
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
  return [med(r), med(g), med(b)];
}

function otsu(hist: Float64Array): number {
  let total = 0,
    somme = 0;
  for (let i = 0; i < 256; i++) {
    total += hist[i]!;
    somme += i * hist[i]!;
  }
  let wB = 0,
    sB = 0,
    best = 0,
    seuil = 60;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sB += t * hist[t]!;
    const mB = sB / wB,
      mF = (somme - sB) / wF,
      v = wB * wF * (mB - mF) ** 2;
    if (v > best) {
      best = v;
      seuil = t;
    }
  }
  return seuil;
}

/** Moyenne glissante séparable (rayon r) d'une image flottante. */
function flou(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const t = new Float32Array(w * h),
    o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0,
      n = 0;
    for (let x = -r; x < w + r; x++) {
      if (x + r < w && x + r >= 0) {
        s += a[y * w + x + r]!;
        n++;
      }
      if (x - r - 1 >= 0) {
        s -= a[y * w + x - r - 1]!;
        n--;
      }
      if (x >= 0 && x < w) t[y * w + x] = s / Math.max(1, n);
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0,
      n = 0;
    for (let y = -r; y < h + r; y++) {
      if (y + r < h && y + r >= 0) {
        s += t[(y + r) * w + x]!;
        n++;
      }
      if (y - r - 1 >= 0) {
        s -= t[(y - r - 1) * w + x]!;
        n--;
      }
      if (y >= 0 && y < h) o[y * w + x] = s / Math.max(1, n);
    }
  }
  return o;
}

/** Échantillon bilinéaire d'un canal. */
function bil(a: Float32Array, w: number, h: number, x: number, y: number): number {
  if (x < 0) x = 0;
  else if (x > w - 1.001) x = w - 1.001;
  if (y < 0) y = 0;
  else if (y > h - 1.001) y = h - 1.001;
  const x0 = x | 0,
    y0 = y | 0,
    fx = x - x0,
    fy = y - y0,
    k = y0 * w + x0;
  return (
    a[k]! * (1 - fx) * (1 - fy) +
    a[k + 1]! * fx * (1 - fy) +
    a[k + w]! * (1 - fx) * fy +
    a[k + w + 1]! * fx * fy
  );
}

/** Période d'une grille le long d'un axe : on projette la texture fine (passe-haut) puis on cherche la
 *  fréquence dominante, d'abord grossièrement, puis au millième de pixel. Renvoie aussi la phase
 *  (position d'un centre de case) et la netteté du pic. */
function periodeFine(
  hp: Float32Array,
  m: Uint8Array,
  w: number,
  h: number,
  axeX: boolean,
  autour?: number,
): { p: number; phase: number; force: number; demi: number } {
  const n = axeX ? w : h;
  const prof = new Float64Array(n),
    cnt = new Float64Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!m[i]) continue;
      const k = axeX ? x : y;
      prof[k]! += hp[i]!;
      cnt[k]! += 1;
    }
  let moy = 0,
    nn = 0;
  for (let k = 0; k < n; k++)
    if (cnt[k]) {
      prof[k] = prof[k]! / cnt[k]!;
      moy += prof[k]!;
      nn++;
    }
  if (nn < 12) return { p: 0, phase: 0, force: 0, demi: 0 };
  moy /= nn;
  let energie = 0;
  for (let k = 0; k < n; k++)
    if (cnt[k]) {
      prof[k] = prof[k]! - moy;
      energie += prof[k]! ** 2;
    } else prof[k] = 0;
  if (energie <= 0) return { p: 0, phase: 0, force: 0, demi: 0 };
  const dft = (p: number) => {
    let re = 0,
      im = 0;
    const wv = (2 * Math.PI) / p;
    for (let k = 0; k < n; k++) {
      const v = prof[k]!;
      if (v) {
        re += v * Math.cos(wv * k);
        im += v * Math.sin(wv * k);
      }
    }
    return { mag: Math.hypot(re, im), re, im };
  };
  let best = 0,
    bv = 0;
  const pa = autour ? autour * 0.95 : 1.8,
    pb = autour ? autour * 1.05 : Math.min(16, n / 6);
  for (let p = pa; p <= pb; p += 0.01) {
    const v = dft(p).mag;
    if (v > bv) {
      bv = v;
      best = p;
    }
  }
  if (!best) return { p: 0, phase: 0, force: 0, demi: 0 };
  let demi = 0;
  // harmonique : si la moitié de la période porte encore un pic net, ce sont les vraies cases
  if (!autour)
    for (const div of [2, 3]) {
      const q = best / div;
      if (q >= 1.8) {
        let qb = q,
          qv = 0;
        for (let p = q * 0.97; p <= q * 1.03; p += 0.002) {
          const v = dft(p).mag;
          if (v > qv) {
            qv = v;
            qb = p;
          }
        }
        if (div === 2) demi = qv / bv;
        if (qv >= 0.2 * bv) {
          best = qb;
          bv = qv;
        }
      }
    }
  let pf = best,
    vf = bv;
  for (let p = best - 0.02; p <= best + 0.02; p += 0.0005) {
    const v = dft(p).mag;
    if (v > vf) {
      vf = v;
      pf = p;
    }
  }
  const { re, im } = dft(pf);
  // centre de case = maximum de cos(2πk/p − φ)
  const phi = Math.atan2(im, re);
  let phase = ((phi / (2 * Math.PI)) * pf) % pf;
  if (phase < 0) phase += pf;
  const force = vf / Math.sqrt(energie * nn);
  return { p: pf, phase, force, demi };
}

/** Corrélation miroir autour d'un axe vertical x = A, sur les lignes [y0, y1), jusqu'à la distance r. */
function scoreMiroir(
  S: Float32Array,
  w: number,
  h: number,
  A: number,
  y0: number,
  y1: number,
  r: number,
): number {
  let sa = 0,
    sb = 0,
    saa = 0,
    sbb = 0,
    sab = 0,
    n = 0;
  for (let y = Math.max(0, y0); y < Math.min(h, y1); y += 2)
    for (let d = 0.5; d <= r; d += 1) {
      const a = bil(S, w, h, A - d, y),
        b = bil(S, w, h, A + d, y);
      sa += a;
      sb += b;
      saa += a * a;
      sbb += b * b;
      sab += a * b;
      n++;
    }
  if (n < 20) return 0;
  const va = saa / n - (sa / n) ** 2,
    vb = sbb / n - (sb / n) ** 2;
  if (va < 25 || vb < 25) return 0;
  return (sab / n - (sa / n) * (sb / n)) / Math.sqrt(va * vb);
}

function chercherAxe(
  S: Float32Array,
  w: number,
  h: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  rMax: number,
  xMin: number,
  xMax: number,
): { x: number; score: number } {
  let bx = -1,
    bs = -1;
  for (let x = Math.ceil(x0); x <= x1; x += 1) {
    const r = Math.min(rMax, x - xMin, xMax - x);
    if (r < 4) continue;
    const s = scoreMiroir(S, w, h, x, y0, y1, r);
    if (s > bs) {
      bs = s;
      bx = x;
    }
  }
  if (bx < 0) return { x: 0, score: 0 };
  let fx = bx,
    fs = bs;
  for (let x = bx - 1; x <= bx + 1; x += 0.05) {
    const r = Math.min(rMax, x - xMin, xMax - x);
    if (r < 4) continue;
    const s = scoreMiroir(S, w, h, x, y0, y1, r);
    if (s > fs) {
      fs = s;
      fx = x;
    }
  }
  return { x: fx, score: fs };
}

type Case = { x: number; y: number; i: number; j: number };

export function numeriserPerles(
  px: ArrayLike<number>,
  w: number,
  h: number,
): ResultatPerles | null {
  if (w < 40 || h < 40) return null;
  const N = w * h;
  // ---------- 1. fond, saillance, masque du fil ----------
  const fondRGB = fondDuBord(px, w, h),
    fondLab = versLab(...fondRGB);
  const S = new Float32Array(N),
    R = new Float32Array(N),
    G = new Float32Array(N),
    B = new Float32Array(N);
  const LAB = new Float32Array(N * 3);
  const hist = new Float64Array(256);
  for (let i = 0; i < N; i++) {
    const r = px[i * 4]!,
      g = px[i * 4 + 1]!,
      b = px[i * 4 + 2]!;
    R[i] = r;
    G[i] = g;
    B[i] = b;
    const l = versLab(r, g, b);
    LAB[i * 3] = l[0];
    LAB[i * 3 + 1] = l[1];
    LAB[i * 3 + 2] = l[2];
    const s = Math.min(255, 2.2 * dLab(l, fondLab));
    S[i] = s;
    hist[s | 0]! += 1;
  }
  const seuilFil = Math.max(30, Math.min(200, otsu(hist)));
  const M = new Uint8Array(N);
  let nFil = 0;
  for (let i = 0; i < N; i++)
    if (S[i]! > seuilFil) {
      M[i] = 1;
      nFil++;
    }
  if (nFil < 0.02 * N || nFil > 0.9 * N) return null;

  // ---------- 2. grille ----------
  const lisse = flou(S, w, h, 2);
  const hp = new Float32Array(N);
  for (let i = 0; i < N; i++) hp[i] = S[i]! - lisse[i]!;
  // masque élargi : la texture des joints est au bord du fil
  const Mz = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (lisse[i]! > seuilFil * 0.5) Mz[i] = 1;
  // une broderie sur grille a une texture fine partout dans le fil (perles et joints) ; une forme lisse non
  {
    const v: number[] = [];
    let sm = 0;
    for (let i = 0; i < N; i += Math.max(1, Math.floor(N / 40000))) if (M[i]) { v.push(Math.abs(hp[i]!)); sm += S[i]!; }
    const texture = mediane(v) / Math.max(1, sm / Math.max(1, v.length));
    if (typeof process !== "undefined" && process.env["DEBUG_PERLES"]) console.log("texture", texture);
    if (texture < 0.06) return null;
  }
  let gx = periodeFine(hp, Mz, w, h, true),
    gy = periodeFine(hp, Mz, w, h, false);
  // cases presque carrées : un pas double de l'autre axe est une rayure (une case sur deux), pas la case
  if (gx.p && gy.p && gx.p / gy.p > 1.45 && gx.demi >= 0.06 && gx.p / 2 / gy.p > 0.6)
    gx = periodeFine(hp, Mz, w, h, true, gx.p / 2);
  else if (gx.p && gy.p && gy.p / gx.p > 1.45 && gy.demi >= 0.06 && gy.p / 2 / gx.p > 0.6)
    gy = periodeFine(hp, Mz, w, h, false, gy.p / 2);
  if (!gx.p || !gy.p || gx.p > 14 || gy.p > 14) return null;
  if (Math.max(gx.p, gy.p) / Math.min(gx.p, gy.p) > 1.8) return null;
  const nettete = Math.min(gx.force, gy.force);
  if (nettete < 0.05) return null;
  const AX = gx.p,
    BY = gy.p;
  // phase : la grille est calée là où les échantillons sont le plus contrastés (centres de perles et
  // vides francs ; décalée, chaque échantillon tombe à cheval sur une perle et un joint)
  {
    let xa = w,
      xb = 0,
      ya = h,
      yb = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (M[y * w + x]) {
          if (x < xa) xa = x;
          if (x > xb) xb = x;
          if (y < ya) ya = y;
          if (y > yb) yb = y;
        }
    const ech = (ox: number, oy: number) => {
      let s = 0,
        ss = 0,
        n = 0;
      for (let y = ya + oy; y <= yb; y += 2 * BY)
        for (let x = xa + ox; x <= xb; x += 2 * AX) {
          const v = bil(S, w, h, x, y);
          s += v;
          ss += v * v;
          n++;
        }
      return n ? ss / n - (s / n) ** 2 : 0;
    };
    let bx = 0,
      by = 0,
      bv = -1;
    for (let oy = 0; oy < 2 * BY; oy += 0.2)
      for (let ox = 0; ox < 2 * AX; ox += 0.2) {
        const v = ech(ox, oy);
        if (v > bv) {
          bv = v;
          bx = ox;
          by = oy;
        }
      }
    for (let oy = by - 0.2; oy <= by + 0.2; oy += 0.04)
      for (let ox = bx - 0.2; ox <= bx + 0.2; ox += 0.04) {
        const v = ech(ox, oy);
        if (v > bv) {
          bv = v;
          bx = ox;
          by = oy;
        }
      }
    gx.phase = (((xa + bx) % AX) + AX) % AX;
    gy.phase = (((ya + by) % BY) + BY) % BY;
  }

  // ---------- 3. symétries ----------
  let xMinFil = w,
    xMaxFil = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (M[y * w + x]) {
        if (x < xMinFil) xMinFil = x;
        if (x > xMaxFil) xMaxFil = x;
      }
  const glob = chercherAxe(
    S,
    w,
    h,
    xMinFil + (xMaxFil - xMinFil) * 0.3,
    xMinFil + (xMaxFil - xMinFil) * 0.7,
    0,
    h,
    (xMaxFil - xMinFil) / 2,
    xMinFil - 2,
    xMaxFil + 2,
  );
  const axeGlobal = glob.score >= 0.55 ? glob.x : null;
  const axesLocaux: InfoPerles["axesLocaux"] = [];
  {
    const bande = Math.round(16 * BY),
      xa = xMinFil,
      xb = axeGlobal ?? xMaxFil;
    const rMin = 6 * AX,
      rMax = 40 * AX;
    const brut: { x: number; y0: number; y1: number; score: number }[] = [];
    for (let y0 = 0; y0 < h; y0 += Math.round(bande / 2)) {
      const y1 = Math.min(h, y0 + bande);
      let fil = 0;
      for (let y = y0; y < y1; y++) for (let x = xa; x < xb; x++) fil += M[y * w + x]!;
      if (fil < 0.05 * (y1 - y0) * Math.max(1, xb - xa)) continue;
      const loc = chercherAxe(
        S,
        w,
        h,
        xa + rMin,
        xb - (axeGlobal !== null ? rMin : 0),
        y0,
        y1,
        rMax,
        xa - 2,
        axeGlobal ?? xb + 2,
      );
      if (loc.score >= 0.75 && (axeGlobal === null || Math.abs(loc.x - axeGlobal) > rMin))
        brut.push({ x: loc.x, y0, y1, score: loc.score });
    }
    for (const b of brut) {
      const der = axesLocaux[axesLocaux.length - 1];
      if (der && Math.abs(der.x - b.x) <= 0.6 && b.y0 <= der.y1) {
        der.x = (der.x + b.x) / 2;
        der.y1 = b.y1;
        der.score = Math.min(der.score, b.score);
      } else axesLocaux.push({ ...b });
    }
    if (axeGlobal !== null)
      for (const a of [...axesLocaux])
        axesLocaux.push({ x: 2 * axeGlobal - a.x, y0: a.y0, y1: a.y1, score: a.score });
  }

  // ---------- 4. cases et vote ----------
  const cases: Case[] = [];
  const i0 = Math.floor(-gx.phase / AX),
    j0 = Math.floor(-gy.phase / BY);
  const nI = Math.ceil((w - gx.phase) / AX) - i0,
    nJ = Math.ceil((h - gy.phase) / BY) - j0;
  const indexCase = new Int32Array(nI * nJ).fill(-1);
  for (let j = 0; j < nJ; j++)
    for (let i = 0; i < nI; i++) {
      const x = gx.phase + (i + i0) * AX,
        y = gy.phase + (j + j0) * BY;
      if (x < 0.5 || y < 0.5 || x > w - 1.5 || y > h - 1.5) continue;
      indexCase[j * nI + i] = cases.length;
      cases.push({ x, y, i, j });
    }
  const offs: Pt[] = [];
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) offs.push([di * AX, dj * BY]);
  const patch = (x: number, y: number, miroir: boolean) =>
    offs.map(([dx, dy]) => bil(S, w, h, x + (miroir ? -dx : dx), y + dy));
  const ncc = (a: number[], b: number[]) => {
    const n = a.length;
    let sa = 0,
      sb = 0;
    for (let k = 0; k < n; k++) {
      sa += a[k]!;
      sb += b[k]!;
    }
    const ma = sa / n,
      mb = sb / n;
    let ab = 0,
      aa = 0,
      bb = 0;
    for (let k = 0; k < n; k++) {
      const u = a[k]! - ma,
        v = b[k]! - mb;
      ab += u * v;
      aa += u * u;
      bb += v * v;
    }
    if (aa < 1e-6 && bb < 1e-6) return Math.abs(ma - mb) < 20 ? 1 : 0;
    if (aa < 1e-6 || bb < 1e-6) return 0;
    return ab / Math.sqrt(aa * bb);
  };
  const vS = new Float32Array(cases.length),
    vR = new Float32Array(cases.length),
    vG = new Float32Array(cases.length),
    vB = new Float32Array(cases.length);
  for (let c = 0; c < cases.length; c++) {
    const { x, y } = cases[c]!;
    const copies: [number, number, boolean][] = [[x, y, false]];
    if (axeGlobal !== null) copies.push([2 * axeGlobal - x, y, true]);
    for (const a of axesLocaux)
      if (y >= a.y0 && y < a.y1 && Math.abs(x - a.x) <= 40 * AX) {
        const xm = 2 * a.x - x;
        copies.push([xm, y, true]);
        if (axeGlobal !== null) copies.push([2 * axeGlobal - xm, y, false]);
      }
    const ref = patch(x, y, false);
    let s = 0,
      r = 0,
      g = 0,
      b = 0,
      n = 0;
    for (const [cx, cy, mir] of copies) {
      if (cx < 0.5 || cx > w - 1.5) continue;
      if (n > 0 && ncc(ref, patch(cx, cy, mir)) < 0.5) continue;
      s += bil(S, w, h, cx, cy);
      r += bil(R, w, h, cx, cy);
      g += bil(G, w, h, cx, cy);
      b += bil(B, w, h, cx, cy);
      n++;
    }
    vS[c] = s / n;
    vR[c] = r / n;
    vG[c] = g / n;
    vB[c] = b / n;
  }

  // grille réelle : entre deux cases brodées voisines, le joint est plus sombre que les centres
  let joints = 1;
  {
    let sc = 0, sj = 0, n = 0;
    for (let c = 0; c < cases.length; c += 2) {
      const { x, y } = cases[c]!; const v = bil(S, w, h, x, y);
      if (v <= seuilFil * 1.2) continue;
      const j = (bil(S, w, h, x + AX / 2, y) + bil(S, w, h, x - AX / 2, y) + bil(S, w, h, x, y + BY / 2) + bil(S, w, h, x, y - BY / 2)) / 4;
      sc += v; sj += j; n++;
    }
    joints = n ? sj / sc : 1;
  }
  // ---------- 5. palette des fils ----------
  const sFil: number[] = [];
  for (let i = 0; i < N; i += Math.max(1, Math.floor(N / 50000))) if (M[i]) sFil.push(S[i]!);
  sFil.sort((a, b) => a - b);
  const palette = paletteFils(LAB, M, N, S, sFil[Math.floor(sFil.length * 0.55)] ?? seuilFil);
  if (!palette.length) return null;
  const etiq = new Int8Array(N).fill(-1);
  const compte = new Array(palette.length).fill(0);
  for (let i = 0; i < N; i++)
    if (M[i]) {
      let bk = 0,
        bd = Infinity;
      for (let k = 0; k < palette.length; k++) {
        const d = dLab([LAB[i * 3]!, LAB[i * 3 + 1]!, LAB[i * 3 + 2]!], palette[k]!.lab);
        if (d < bd) {
          bd = d;
          bk = k;
        }
      }
      etiq[i] = bk;
      compte[bk]++;
    }
  const principal = compte.indexOf(Math.max(...compte));

  // ---------- 6. formes pleines (toutes couleurs) ----------
  const hfBillesRef = mediane(
    Array.from({ length: Math.min(4000, nFil) }, () => {
      let i = 0;
      for (let t = 0; t < 20; t++) {
        i = (Math.random() * N) | 0;
        if (M[i]) break;
      }
      return Math.abs(hp[i]!);
    }),
  );
  const formes: {
    color: string;
    m: Uint8Array;
    fine: boolean;
    axe?: [Pt, Pt];
    largeur?: number;
  }[] = [];
  const sousFormes = new Uint8Array(N);
  // masque brut de chaque fil (lecture des cases) et masque fermé (regroupement en motifs)
  const masqueCouleur = palette.map((_, k) => {
    const m = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (etiq[i] === k) m[i] = 1;
    return m;
  });
  const composantesParCouleur = masqueCouleur.map((m) => composantes(fermer(m, w, h), w, h));
  for (let k = 0; k < palette.length; k++)
    for (const comp of composantesParCouleur[k]!) {
      const { pix, x0, x1, y0, y1 } = comp;
      const cw = x1 - x0 + 1,
        ch = y1 - y0 + 1;
      if (pix.length < 10) continue;
      const sol = solidite(pix, w);
      const mn = Math.min(cw / AX, ch / BY),
        mx = Math.max(cw / AX, ch / BY);
      // texture : une forme pleine est lisse à l'intérieur (pas de joints de perles)
      const dedans = new Set(pix);
      let hf = 0,
        nIn = 0;
      for (const i of pix) {
        const x = i % w,
          y = (i / w) | 0;
        let plein = true;
        for (let dy = -2; dy <= 2 && plein; dy++)
          for (let dx = -2; dx <= 2; dx++)
            if (!dedans.has((y + dy) * w + x + dx)) {
              plein = false;
              break;
            }
        if (plein) {
          hf += Math.abs(hp[i]!);
          nIn++;
        }
      }
      const compacte = sol >= 0.78 && mn >= 4.5 && nIn > 0 && hf / nIn < 0.5 * hfBillesRef;
      // filet : régularité le long de son axe (une rangée de perles pulse à chaque perle, un filet non)
      let filet = false;
      if (sol >= 0.74 && mn >= 1.6 && mx >= 15 && mx / mn >= 6) {
        const ax = axePrincipal(pix, w);
        const L = Math.hypot(ax.b[0] - ax.a[0], ax.b[1] - ax.a[1]);
        const v: number[] = [];
        for (let t = 0; t <= L; t += 0.5)
          v.push(
            bil(
              S,
              w,
              h,
              ax.a[0] + ((ax.b[0] - ax.a[0]) * t) / L,
              ax.a[1] + ((ax.b[1] - ax.a[1]) * t) / L,
            ),
          );
        const m = v.reduce((a, b) => a + b, 0) / v.length,
          sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
        filet = m > 0 && sd / m < 0.2;
      }
      if (!compacte && !filet) continue;
      const m = new Uint8Array(N);
      for (const i of pix) {
        m[i] = 1;
      }
      for (const i of pix) {
        const x = i % w,
          y = (i / w) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx,
              yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h) sousFormes[yy * w + xx] = 1;
          }
      }
      if (filet) {
        // filet : axe principal et épaisseur moyenne -> colonne satin
        const { a, b, largeur } = axePrincipal(pix, w);
        formes.push({ color: palette[k]!.hex, m, fine: true, axe: [a, b], largeur });
      } else formes.push({ color: palette[k]!.hex, m, fine: false });
    }

  // filet jumeau : si un filet est reconnu d'un côté et que la photo montre le même fil en miroir, le jumeau
  // est un filet lui aussi (sinon il sortirait en pointillés de perles)
  if (axeGlobal !== null) {
    const kDe = (hexc: string) => palette.findIndex((p) => p.hex === hexc);
    for (const f of [...formes]) {
      if (!f.fine || !f.axe) continue;
      const a: Pt = [2 * axeGlobal - f.axe[0][0], f.axe[0][1]], b: Pt = [2 * axeGlobal - f.axe[1][0], f.axe[1][1]];
      const mil: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (formes.some((g) => g.fine && g.axe && Math.hypot((g.axe[0][0] + g.axe[1][0]) / 2 - mil[0], (g.axe[0][1] + g.axe[1][1]) / 2 - mil[1]) < 2 * AX)) continue;
      const k = kDe(f.color); if (k < 0) continue;
      const mc = masqueCouleur[k]!; const Lg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let oui = 0, n = 0;
      for (let t = 0; t <= Lg; t += 1) { const x = Math.round(a[0] + ((b[0] - a[0]) * t) / Lg), y = Math.round(a[1] + ((b[1] - a[1]) * t) / Lg); let v = 0; for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && mc[yy * w + xx]) { v = 1; break; } } oui += v; n++; }
      if (!n || oui / n < 0.5) continue;
      const m = new Uint8Array(N), r = (f.largeur ?? 2) / 2 + 1;
      for (let t = 0; t <= Lg; t += 0.5) { const cx = a[0] + ((b[0] - a[0]) * t) / Lg, cy = a[1] + ((b[1] - a[1]) * t) / Lg; for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if (x >= 0 && y >= 0 && x < w && y < h && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) { m[y * w + x] = 1; sousFormes[y * w + x] = 1; } }
      formes.push({ color: f.color, m, fine: true, axe: [a, b], ...(f.largeur !== undefined ? { largeur: f.largeur } : {}) });
    }
  }

  // ---------- 7. lecture des perles (avec autocorrection des réglages) ----------
  const essais: InfoPerles["essais"] = [];
  let meilleur: { perles: Perle[]; score: number; reglage: ReglagePerles } | null = null;
  const sCases = Array.from(vS);
  const seuilCase = otsuValeurs(sCases);
  for (const seuil of [0.9, 1, 1.12])
    for (const contraste of [0.05, 0.08, 0.12]) {
      const reglage = { seuil, contraste };
      const perles = lirePerles({
        cases,
        nI,
        nJ,
        indexCase,
        vS,
        vR,
        vG,
        vB,
        palette,
        principal,
        seuilCase: seuilCase * seuil,
        contraste: contraste * 255,
        sousFormes,
        w,
        h,
        AX,
        BY,
        axeGlobal,
        masqueCouleur,
        composantes: composantesParCouleur,
        gyPhase: gy.phase,
        gxPhase: gx.phase,
        i0,
        j0,
        formes,
      });
      const score = recouvrement(perles, formes, M, w, h, AX, BY);
      essais.push({ reglage, score });
      if (!meilleur || score > meilleur.score + 1e-4) meilleur = { perles, score, reglage };
    }
  if (!meilleur || meilleur.perles.length < 30) return null;

  // ---------- 8. lignes droites (croisements compris) ----------
  const elements: El[] = [];
  const largeurPx = 0.95 * Math.min(AX, BY);
  let nLignes = 0;
  const couleursUtiles = new Set<string>();
  // ordre : fil principal d'abord, puis les autres fils, formes en dernier (elles recouvrent)
  const ordre = [principal, ...palette.map((_, k) => k).filter((k) => k !== principal)];
  for (const k of ordre) {
    const pts = meilleur.perles.filter((p) => p.k === k);
    if (!pts.length) continue;
    couleursUtiles.add(palette[k]!.hex);
    for (const { seg, deja } of lignes(pts, AX, BY)) {
      nLignes++;
      elements.push({
        type: "polyline",
        points: seg.map((p) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100] as Pt),
        color: palette[k]!.hex,
        width: largeurPx,
        style: "perles",
        grille: { deja, pas: [AX, BY] },
      } as El);
    }
  }
  for (const f of formes) {
    couleursUtiles.add(f.color);
    if (f.fine && f.axe)
      elements.push({
        type: "polyline",
        points: [f.axe[0], f.axe[1]],
        color: f.color,
        width: Math.max(1, f.largeur ?? 2),
      } as El);
    // forme pleine : rangs horizontaux (comme un losange brodé à la main), contour suivi au demi-pixel
    else
      for (const c of contours(f.m, w, h, 0.6))
        if (c.ext.length >= 3)
          elements.push({
            type: "polygon",
            points: c.ext,
            ...(c.trous.length ? { holes: c.trous } : {}),
            color: f.color,
            angle: 0,
          } as El);
  }
  // perles et formes ne se chevauchent pas : les fils peuvent être regroupés librement (pas de retour au même fil)
  const plan: Plan = { fabric: hex(fondRGB), moteur: "atelier", elements, sansChevauchement: true };
  return {
    plan,
    info: {
      pas: [AX, BY],
      phase: [gx.phase, gy.phase],
      nettete,
      joints,
      axeGlobal,
      axesLocaux,
      perles: meilleur.perles.length,
      lignes: nLignes,
      formes: formes.length,
      couleurs: [...couleursUtiles],
      fond: hex(fondRGB),
      score: meilleur.score,
      essais,
      reglage: meilleur.reglage,
    },
  };
}

// ---------------------------------------------------------------------------------------------
type Perle = { x: number; y: number; k: number };
type Pal = { hex: string; lab: Lab3; n: number };

function mediane(a: number[]): number {
  const b = a.filter((v) => Number.isFinite(v)).sort((x, y) => x - y);
  return b[b.length >> 1] ?? 0;
}

function otsuValeurs(v: number[]): number {
  const h = new Float64Array(256);
  for (const x of v) h[Math.max(0, Math.min(255, x | 0))]! += 1;
  return otsu(h);
}

/** Palette des fils : k-moyennes en Lab sur les pixels de fil, fusion des groupes trop proches (même bobine). */
function paletteFils(
  LAB: Float32Array,
  M: Uint8Array,
  N: number,
  S: Float32Array,
  coeur: number,
): Pal[] {
  // pixels « de cœur » seulement : les pixels de transition (fil mêlé au tissu) créeraient de faux gris
  const ech: number[] = [];
  const pas = Math.max(1, Math.floor(N / 60000));
  for (let i = 0; i < N; i += pas) if (M[i] && S[i]! >= coeur) ech.push(i);
  if (ech.length < 30) return [];
  const pt = (i: number): Lab3 => [LAB[i * 3]!, LAB[i * 3 + 1]!, LAB[i * 3 + 2]!];
  const centres: Lab3[] = [pt(ech[0]!)];
  // initialisation : points les plus éloignés (jusqu'à 6 fils)
  while (centres.length < 6) {
    let bi = -1,
      bd = 0;
    for (const i of ech) {
      const p = pt(i);
      const d = Math.min(...centres.map((c) => dLab(p, c)));
      if (d > bd) {
        bd = d;
        bi = i;
      }
    }
    if (bd < 18 || bi < 0) break;
    centres.push(pt(bi));
  }
  let groupes: number[][] = [];
  for (let it = 0; it < 8; it++) {
    groupes = centres.map(() => []);
    for (const i of ech) {
      const p = pt(i);
      let bk = 0,
        bd = Infinity;
      centres.forEach((c, k) => {
        const d = dLab(p, c);
        if (d < bd) {
          bd = d;
          bk = k;
        }
      });
      groupes[bk]!.push(i);
    }
    centres.forEach((c, k) => {
      const g = groupes[k]!;
      if (!g.length) return;
      for (let d = 0; d < 3; d++) c[d] = g.reduce((s, i) => s + LAB[i * 3 + d]!, 0) / g.length;
    });
  }
  let pal = centres
    .map((c, k) => ({ lab: c, n: groupes[k]!.length }))
    .filter((p) => p.n >= 0.01 * ech.length);
  // fusion : deux groupes à moins de 16 d'écart sont la même bobine sous un éclairage différent
  pal.sort((a, b) => b.n - a.n);
  const out: { lab: Lab3; n: number }[] = [];
  // écart de bobine : la luminosité compte peu (éclairage), la teinte beaucoup
  const dB = (a: Lab3, b: Lab3) => Math.hypot(0.35 * (a[0] - b[0]), a[1] - b[1], a[2] - b[2]);
  for (const p of pal) {
    const q = out.find((o) => dB(o.lab, p.lab) < 20);
    if (q) {
      q.lab = q.n >= p.n ? q.lab : p.lab;
      q.n += p.n;
    } else out.push({ lab: [...p.lab] as Lab3, n: p.n });
  }
  pal = out;
  return pal.map((p) => ({ lab: p.lab, n: p.n, hex: labVersHex(p.lab) }));
}

function labVersHex([L, a, b]: Lab3): string {
  const fy = (L + 16) / 116,
    fx = fy + a / 500,
    fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const X = 0.95047 * inv(fx),
    Y = inv(fy),
    Z = 1.08883 * inv(fz);
  const lin = [
    3.2406 * X - 1.5372 * Y - 0.4986 * Z,
    -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
    0.0557 * X - 0.204 * Y + 1.057 * Z,
  ];
  return hex(
    lin.map(
      (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055),
    ) as RGB,
  );
}

function fermer(m: Uint8Array, w: number, h: number): Uint8Array {
  const dil = new Uint8Array(m.length),
    ero = new Uint8Array(m.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let dy = -1; dy <= 1 && !v; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx,
            yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && m[yy * w + xx]) {
            v = 1;
            break;
          }
        }
      dil[y * w + x] = v;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 1;
      for (let dy = -1; dy <= 1 && v; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx,
            yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && !dil[yy * w + xx]) {
            v = 0;
            break;
          }
        }
      ero[y * w + x] = v;
    }
  return ero;
}

type Comp = { pix: number[]; x0: number; x1: number; y0: number; y1: number };
function composantes(m: Uint8Array, w: number, h: number): Comp[] {
  const vu = new Uint8Array(m.length),
    out: Comp[] = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || vu[s]) continue;
    const pile = [s];
    vu[s] = 1;
    const pix: number[] = [];
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    while (pile.length) {
      const i = pile.pop()!;
      pix.push(i);
      const x = i % w,
        y = (i / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const k = yy * w + xx;
        if (m[k] && !vu[k]) {
          vu[k] = 1;
          pile.push(k);
        }
      }
    }
    out.push({ pix, x0, x1, y0, y1 });
  }
  return out;
}

/** Solidité : aire / aire de l'enveloppe convexe (un losange plein ≈ 1, une croix de perles ≈ 0,5). */
function solidite(pix: number[], w: number): number {
  const pts = pix.map((i) => [i % w, (i / w) | 0] as Pt);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [],
    up: Pt[] = [];
  for (const p of pts) {
    while (lo.length >= 2 && cr(lo[lo.length - 2]!, lo[lo.length - 1]!, p) <= 0) lo.pop();
    lo.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!;
    while (up.length >= 2 && cr(up[up.length - 2]!, up[up.length - 1]!, p) <= 0) up.pop();
    up.push(p);
  }
  const hull = [...lo.slice(0, -1), ...up.slice(0, -1)];
  let a = 0;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i]!,
      q = hull[(i + 1) % hull.length]!;
    a += p[0] * q[1] - q[0] * p[1];
  }
  let per = 0;
  for (let i = 0; i < hull.length; i++)
    per += Math.hypot(
      hull[(i + 1) % hull.length]![0] - hull[i]![0],
      hull[(i + 1) % hull.length]![1] - hull[i]![1],
    );
  return pix.length / Math.max(1, Math.abs(a) / 2 + per / 2 + 1);
}

function axePrincipal(pix: number[], w: number): { a: Pt; b: Pt; largeur: number } {
  let mx = 0,
    my = 0;
  for (const i of pix) {
    mx += i % w;
    my += (i / w) | 0;
  }
  mx /= pix.length;
  my /= pix.length;
  let sxx = 0,
    syy = 0,
    sxy = 0;
  for (const i of pix) {
    const dx = (i % w) - mx,
      dy = ((i / w) | 0) - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy),
    ux = Math.cos(th),
    uy = Math.sin(th);
  let t0 = Infinity,
    t1 = -Infinity;
  for (const i of pix) {
    const t = ((i % w) - mx) * ux + (((i / w) | 0) - my) * uy;
    if (t < t0) t0 = t;
    if (t > t1) t1 = t;
  }
  const L = Math.max(1, t1 - t0);
  return {
    a: [mx + ux * (t0 + 0.5), my + uy * (t0 + 0.5)],
    b: [mx + ux * (t1 - 0.5), my + uy * (t1 - 0.5)],
    largeur: pix.length / L,
  };
}

type Lecture = {
  cases: Case[];
  nI: number;
  nJ: number;
  indexCase: Int32Array;
  vS: Float32Array;
  vR: Float32Array;
  vG: Float32Array;
  vB: Float32Array;
  palette: Pal[];
  principal: number;
  seuilCase: number;
  contraste: number;
  sousFormes: Uint8Array;
  w: number;
  h: number;
  AX: number;
  BY: number;
  axeGlobal: number | null;
  masqueCouleur: Uint8Array[];
  composantes: Comp[][];
  gxPhase: number;
  gyPhase: number;
  i0: number;
  j0: number;
  formes: { m: Uint8Array }[];
};

function lirePerles(L: Lecture): Perle[] {
  const { cases, nI, nJ, indexCase, vS, palette, principal, w, h, AX, BY } = L;
  const val = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= nI || j >= nJ) return NaN;
    const c = indexCase[j * nI + i]!;
    return c < 0 ? NaN : vS[c]!;
  };
  // moyenne locale 5×5 cases
  const loc = new Float32Array(cases.length);
  cases.forEach((c, n) => {
    let s = 0,
      k = 0;
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++) {
        const v = val(c.i + di, c.j + dj);
        if (!Number.isNaN(v)) {
          s += v;
          k++;
        }
      }
    loc[n] = s / Math.max(1, k);
  });
  const couleurCase = (n: number) => {
    const l = versLab(L.vR[n]!, L.vG[n]!, L.vB[n]!);
    let bk = 0,
      bd = Infinity;
    palette.forEach((p, k) => {
      const d = dLab(l, p.lab);
      if (d < bd) {
        bd = d;
        bk = k;
      }
    });
    return bk;
  };
  const haut = L.seuilCase * 1.2,
    bas = L.seuilCase * 0.75;
  const blanc = new Uint8Array(cases.length);
  cases.forEach((c, n) => {
    if (L.sousFormes[Math.round(c.y) * w + Math.round(c.x)]) return;
    const v = vS[n]!;
    if (!(v > haut || (v > bas && v > loc[n]! + L.contraste))) return;
    if (couleurCase(n) !== principal) return;
    blanc[n] = 1;
  });
  // damier (diagonales serrées) : une case sur deux, seulement s'il domine nettement les rayures
  const ec = new Float32Array(cases.length);
  cases.forEach((c, n) => {
    let s = 0,
      k = 0;
    for (let dj = -1; dj <= 2; dj++)
      for (let di = -1; di <= 2; di++) {
        const v = val(c.i + di, c.j + dj);
        if (!Number.isNaN(v)) {
          s += v;
          k++;
        }
      }
    ec[n] = vS[n]! - s / Math.max(1, k);
  });
  const ecv = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= nI || j >= nJ) return 0;
    const c = indexCase[j * nI + i]!;
    return c < 0 ? 0 : ec[c]!;
  };
  cases.forEach((c, n) => {
    if (L.sousFormes[Math.round(c.y) * w + Math.round(c.x)]) return;
    let rep = 0,
      repR = 0,
      repC = 0,
      fil = 0,
      k = 0;
    for (let dj = -2; dj <= 1; dj++)
      for (let di = -2; di <= 1; di++) {
        const i = c.i + di,
          j = c.j + dj,
          e = ecv(i, j);
        rep += ((i + j) % 2 === 0 ? 1 : -1) * e;
        repR += (j % 2 === 0 ? 1 : -1) * e;
        repC += (i % 2 === 0 ? 1 : -1) * e;
        const v = val(i, j);
        if (!Number.isNaN(v) && v > bas) fil++;
        k++;
      }
    rep /= k;
    repR /= k;
    repC /= k;
    if (
      Math.abs(rep) > 14 &&
      Math.abs(rep) > 2 * Math.max(Math.abs(repR), Math.abs(repC)) &&
      fil / k > 0.35 &&
      couleurCase(n) === principal
    ) {
      const pair = (c.i + c.j) % 2 === 0;
      blanc[n] = (rep > 0 ? pair : !pair) ? 1 : 0;
    }
  });
  // continuité des diagonales : une case encadrée par deux perles sur une diagonale, plus claire que son voisinage
  for (let it = 0; it < 2; it++) {
    const ajout = new Uint8Array(cases.length);
    cases.forEach((c, n) => {
      if (blanc[n] || L.sousFormes[Math.round(c.y) * w + Math.round(c.x)]) return;
      for (const [di, dj] of [
        [1, 1],
        [1, -1],
      ] as const) {
        const a = c.i + di,
          b = c.j + dj,
          a2 = c.i - di,
          b2 = c.j - dj;
        if (a < 0 || b < 0 || a >= nI || b >= nJ || a2 < 0 || b2 < 0 || a2 >= nI || b2 >= nJ)
          continue;
        const p = indexCase[b * nI + a]!,
          q = indexCase[b2 * nI + a2]!;
        if (
          p >= 0 &&
          q >= 0 &&
          blanc[p] &&
          blanc[q] &&
          vS[n]! > loc[n]! - 4 &&
          vS[n]! > bas * 0.75 &&
          couleurCase(n) === principal
        ) {
          ajout[n] = 1;
          break;
        }
      }
    });
    for (let n = 0; n < blanc.length; n++) blanc[n] = blanc[n]! | ajout[n]!;
  }
  const perles: Perle[] = [];
  cases.forEach((c, n) => {
    if (blanc[n]) perles.push({ x: c.x, y: c.y, k: principal });
  });

  // petits motifs des autres fils : masque de leur couleur, symétrie propre, gabarit « + »
  const autres: Perle[] = [];
  const cle = new Set<string>();
  palette.forEach((p, k) => {
    if (k === principal) return;
    const m = L.masqueCouleur[k]!;
    const fen = (x: number, y: number) => {
      let s = 0,
        n = 0;
      const xi = Math.round(x),
        yi = Math.round(y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = xi + dx,
            yy = yi + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) {
            s += m[yy * w + xx]!;
            n++;
          }
        }
      return s / Math.max(1, n);
    };
    for (const comp of L.composantes[k]!) {
      if (comp.pix.length < 4) continue;
      if (comp.pix.some((i) => L.sousFormes[i] && L.formes.some((f) => f.m[i]))) continue;
      const xs = (x: number) => L.gxPhase + (L.i0 + x) * AX,
        ys = (y: number) => L.gyPhase + (L.j0 + y) * BY;
      const ia = Math.floor((comp.x0 - 2 - L.gxPhase) / AX) - L.i0,
        ib = Math.ceil((comp.x1 + 2 - L.gxPhase) / AX) - L.i0;
      const ja = Math.floor((comp.y0 - 2 - L.gyPhase) / BY) - L.j0,
        jb = Math.ceil((comp.y1 + 2 - L.gyPhase) / BY) - L.j0;
      const occ = new Map<string, number>();
      const cols = new Map<number, number>();
      for (let j = ja; j <= jb; j++)
        for (let i = ia; i <= ib; i++) {
          const x = xs(i),
            y = ys(j);
          if (y < comp.y0 - 2 || y > comp.y1 + 2) continue;
          const v = fen(x, y);
          occ.set(i + "," + j, v);
          cols.set(i, (cols.get(i) ?? 0) + v);
        }
      let ic = ia,
        iv = -1;
      for (const [i, v] of cols)
        if (v > iv) {
          iv = v;
          ic = i;
        }
      const cw = (comp.x1 - comp.x0 + 1) / AX,
        chh = (comp.y1 - comp.y0 + 1) / BY;
      const pousser = (i: number, j: number) => {
        const kk = k + ":" + i + "," + j;
        if (cle.has(kk)) return;
        cle.add(kk);
        autres.push({ x: xs(i), y: ys(j), k });
      };
      if (cw >= 2 && cw <= 4.5 && chh >= 2 && chh <= 4.5) {
        // petite croix isolée : gabarit exact de 5 perles
        const cy = (comp.y0 + comp.y1) / 2;
        const jc = Math.round((cy - L.gyPhase) / BY) - L.j0;
        for (const [di, dj] of [
          [0, 0],
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const)
          pousser(ic + di, jc + dj);
        continue;
      }
      // symétrie propre seulement si le motif est vraiment symétrique (une croix oui, un croissant non)
      let smin = 0, smax = 0;
      for (const [key, v] of occ) { const [i, j] = key.split(",").map(Number) as [number, number]; const vm = occ.get(2 * ic - i + "," + j) ?? 0; smin += Math.min(v, vm); smax += Math.max(v, vm); }
      const symetrique = smax > 0 && smin / smax >= 0.7;
      for (const [key, v] of occ) {
        const [i, j] = key.split(",").map(Number) as [number, number];
        const vm = occ.get(2 * ic - i + "," + j) ?? 0;
        if (symetrique ? (v + vm) / 2 >= 0.55 : v >= 0.5) pousser(i, j);
      }
    }
    // miroir global : une perle sans jumelle reçoit son miroir si la photo y montre ce fil
    if (L.axeGlobal !== null) {
      const A = L.axeGlobal;
      for (const q of autres.filter((a) => a.k === k)) {
        const xm = 2 * A - q.x;
        if (xm < 0 || xm > w - 1) continue;
        if (autres.some((a) => a.k === k && Math.abs(a.x - xm) < 0.8 && Math.abs(a.y - q.y) < 0.8))
          continue;
        if (fen(xm, q.y) >= 0.25) autres.push({ x: xm, y: q.y, k });
      }
    }
  });
  // une perle du fil principal ne double jamais une perle d'un autre fil
  const garde = perles.filter(
    (p) => !autres.some((a) => Math.abs(a.x - p.x) < 0.8 && Math.abs(a.y - p.y) < 0.8),
  );
  return sansIlots(
    [...garde, ...autres],
    AX,
    BY,
    (p) => {
      const n =
        indexCase[
          (Math.round((p.y - L.gyPhase) / BY) - L.j0) * nI +
            Math.round((p.x - L.gxPhase) / AX) -
            L.i0
        ];
      return n !== undefined && n >= 0 ? vS[n]! : 0;
    },
    haut,
  );
}

/** Îlots parasites (filigrane, reflet) : moins de 4 perles isolées, peu contrastées, loin du motif. */
function sansIlots(
  pts: Perle[],
  AX: number,
  BY: number,
  saillance: (p: Perle) => number,
  haut: number,
): Perle[] {
  const cle = (p: Perle) => Math.round(p.x / AX) + "," + Math.round(p.y / BY);
  const idx = new Map<string, number>();
  pts.forEach((p, n) => idx.set(cle(p), n));
  const vu = new Uint8Array(pts.length),
    garder = new Uint8Array(pts.length);
  pts.forEach((_, s) => {
    if (vu[s]) return;
    const pile = [s],
      grp: number[] = [];
    vu[s] = 1;
    while (pile.length) {
      const n = pile.pop()!;
      grp.push(n);
      const ci = Math.round(pts[n]!.x / AX),
        cj = Math.round(pts[n]!.y / BY);
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          const m = idx.get(ci + di + "," + (cj + dj));
          if (m !== undefined && !vu[m]) {
            vu[m] = 1;
            pile.push(m);
          }
        }
    }
    const fort = grp.reduce((a, n) => a + saillance(pts[n]!), 0) / grp.length >= haut;
    if (grp.length >= 4 || fort) for (const n of grp) garder[n] = 1;
  });
  return pts.filter((_, n) => garder[n]);
}

/** Lignes droites de perles dans 4 directions ; une perle déjà brodée par une ligne croisée est traversée. */
function lignes(pts: Perle[], AX: number, BY: number): { seg: Perle[]; deja: boolean[] }[] {
  const cle = (x: number, y: number) => Math.round(x / AX) + "," + Math.round(y / BY);
  const idx = new Map<string, number[]>();
  pts.forEach((p, n) => {
    const k = cle(p.x, p.y);
    const a = idx.get(k);
    if (a) a.push(n);
    else idx.set(k, [n]);
  });
  const tol = 0.36 * Math.min(AX, BY);
  const voisin = (n: number, dx: number, dy: number) => {
    const x = pts[n]!.x + dx,
      y = pts[n]!.y + dy;
    const c = idx.get(cle(x, y));
    if (!c) return -1;
    for (const m of c) if (Math.abs(pts[m]!.x - x) < tol && Math.abs(pts[m]!.y - y) < tol) return m;
    return -1;
  };
  const dirs: [number, number][] = [
    [0, BY],
    [AX, BY],
    [AX, -BY],
    [AX, 0],
  ];
  const runs: { n: number; k: number; ch: number[] }[] = [];
  dirs.forEach(([dx, dy], k) => {
    pts.forEach((_, i) => {
      if (voisin(i, -dx, -dy) >= 0) return;
      const ch = [i];
      for (;;) {
        const nx = voisin(ch[ch.length - 1]!, dx, dy);
        if (nx < 0) break;
        ch.push(nx);
      }
      if (ch.length >= 2) runs.push({ n: ch.length, k, ch });
    });
  });
  runs.sort((a, b) => b.n - a.n || a.k - b.k);
  const brodee = new Uint8Array(pts.length);
  const out: { seg: Perle[]; deja: boolean[] }[] = [];
  for (const { n, ch } of runs) {
    const nouv = ch.reduce((s, q) => s + (brodee[q] ? 0 : 1), 0);
    if (!nouv) continue;
    if (n >= 3 && nouv >= 0.4 * n) {
      let a = 0,
        b = n;
      while (a < b && brodee[ch[a]!]) a++;
      while (b > a && brodee[ch[b - 1]!]) b--;
      const seg = ch.slice(a, b);
      out.push({ seg: seg.map((q) => pts[q]!), deja: seg.map((q) => !!brodee[q]) });
      for (const q of seg) brodee[q] = 1;
    } else if (n >= 2 && nouv === n) {
      out.push({ seg: ch.map((q) => pts[q]!), deja: ch.map(() => false) });
      for (const q of ch) brodee[q] = 1;
    }
  }
  pts.forEach((p, i) => {
    if (!brodee[i]) out.push({ seg: [p], deja: [false] });
  });
  return out;
}

/** Recouvrement (F1) entre le dessin prévu (perles + formes) et le fil de la photo. */
function recouvrement(
  perles: Perle[],
  formes: { m: Uint8Array }[],
  M: Uint8Array,
  w: number,
  h: number,
  AX: number,
  BY: number,
): number {
  const D = new Uint8Array(w * h);
  const rx = 0.42 * AX,
    ry = 0.42 * BY;
  for (const p of perles)
    for (let y = Math.floor(p.y - ry); y <= Math.ceil(p.y + ry); y++)
      for (let x = Math.floor(p.x - rx); x <= Math.ceil(p.x + rx); x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        if (((x - p.x) / rx) ** 2 + ((y - p.y) / ry) ** 2 <= 1) D[y * w + x] = 1;
      }
  for (const f of formes) for (let i = 0; i < D.length; i++) if (f.m[i]) D[i] = 1;
  let tp = 0,
    fp = 0,
    fn = 0;
  for (let i = 0; i < D.length; i++) {
    if (D[i] && M[i]) tp++;
    else if (D[i]) fp++;
    else if (M[i]) fn++;
  }
  return (2 * tp) / Math.max(1, 2 * tp + fp + fn);
}
