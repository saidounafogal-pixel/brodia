/**
 * Calque par grille : relevé exact des broderies « en briques » (point de croix, motifs pixelisés).
 * Pas d'IA ici : on mesure la grille sur la photo (période et décalage des briques), puis on lit chaque case
 * (brodée ou non, couleur). Chaque case brodée devient une petite brique de satin, séparée de ses voisines
 * comme sur l'original. Fonction pure (tableau RGBA), testable hors navigateur.
 */
import type { Plan } from "./plan";

export type ResultatGrille = {
  plan: Plan;
  pas: [number, number];
  origine: [number, number];
  cases: number;
  /** netteté de la périodicité, 0 à 1, sur chaque axe */
  nettete: [number, number];
  /** part des pixels de fil situés dans une case retenue */
  couverture: number;
  /** pixels couverts par les briques retenues (1 = brique) */
  masque: Uint8Array;
  /** écart de remplissage entre cases pleines et cases touchées mais vides (grille bien calée : grand) */
  contraste: number;
  /** part de cases touchées par le fil sans être pleines */
  ambigues: number;
  fond: string;
};

type RGB = [number, number, number];
const hex = (c: RGB) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

function fondDuBord(px: Uint8ClampedArray | Uint8Array, w: number, h: number): RGB {
  const r: number[] = [], g: number[] = [], b: number[] = [];
  const pousse = (x: number, y: number) => { const k = (y * w + x) * 4; r.push(px[k]!); g.push(px[k + 1]!); b.push(px[k + 2]!); };
  const pas = Math.max(1, Math.floor((w + h) / 400));
  for (let x = 0; x < w; x += pas) { pousse(x, 0); pousse(x, h - 1); pousse(x, Math.min(h - 1, 2)); pousse(x, Math.max(0, h - 3)); }
  for (let y = 0; y < h; y += pas) { pousse(0, y); pousse(w - 1, y); pousse(Math.min(w - 1, 2), y); pousse(Math.max(0, w - 3), y); }
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
  return [med(r), med(g), med(b)];
}

/** Seuil d'Otsu sur un histogramme 0..255 */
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

/** Période d'un signal 2D le long d'un axe : autocorrélation du signal passe-haut, sur les zones de fil. */
function periode(L: Float32Array, m: Uint8Array, w: number, h: number, axeX: boolean): { p: number; force: number } {
  const n = axeX ? w : h, lignes = axeX ? h : w, maxLag = Math.min(48, Math.floor(n / 3));
  if (maxLag < 4) return { p: 0, force: 0 };
  const A = new Float64Array(maxLag + 1);
  const s = new Float32Array(n), mm = new Uint8Array(n);
  for (let l = 0; l < lignes; l++) {
    let fil = 0;
    for (let i = 0; i < n; i++) { const k = axeX ? l * w + i : i * w + l; s[i] = L[k]!; mm[i] = m[k]!; fil += mm[i]!; }
    if (fil < 8) continue;
    // passe-haut : retire la moyenne glissante (fenêtre 9) pour ne garder que la texture des briques
    const hp = new Float32Array(n); let acc = 0; const R = 3;
    for (let i = -R; i < n + R; i++) {
      if (i + R < n) acc += s[Math.min(n - 1, Math.max(0, i + R))]!;
      if (i - R - 1 >= 0) acc -= s[Math.min(n - 1, Math.max(0, i - R - 1))]!;
      if (i >= 0 && i < n) { const nb = Math.min(n - 1, i + R) - Math.max(0, i - R) + 1; hp[i] = mm[i] ? s[i]! - acc / Math.max(1, nb) : 0; }
    }
    for (let lag = 0; lag <= maxLag; lag++) { let a = 0; for (let i = 0; i + lag < n; i++) a += hp[i]! * hp[i + lag]!; A[lag]! += a; }
  }
  const a0 = A[0]!;
  if (a0 <= 0) return { p: 0, force: 0 };
  for (let lag = 0; lag <= maxLag; lag++) A[lag] = A[lag]! / a0;
  // Peigne : la vraie période met tous ses multiples sur des pics et ses demi-multiples dans des creux.
  // (un multiple de la période a ses demi-multiples sur des pics, un sous-multiple a des dents dans les creux)
  const lire = (x: number) => { const i = Math.floor(x), f = x - i; return i + 1 > maxLag ? NaN : A[i]! * (1 - f) + A[i + 1]! * f; };
  let best = 0, bv = -Infinity;
  for (let p = 2.5; p <= Math.min(12, maxLag / 3); p += 0.05) {
    let s1 = 0, s2 = 0, k = 0;
    for (let j = 1; (j + 0.5) * p <= maxLag; j++) { const a = lire(j * p), c = lire((j + 0.5) * p); if (Number.isNaN(a) || Number.isNaN(c)) break; s1 += a; s2 += c; k++; }
    if (k < 2) continue;
    const v = (s1 - s2) / k;
    if (v > bv + 1e-9) { bv = v; best = p; }
  }
  if (!best) return { p: 0, force: 0 };
  // sous-multiple : un motif « rang de perles + rang vide » a une période double de celle des perles ;
  // si la moitié (ou le tiers) de la période est encore nettement périodique, c'est la vraie taille des briques.
  const scoreDe = (p: number) => { let s1 = 0, s2 = 0, k = 0; for (let j = 1; (j + 0.5) * p <= maxLag; j++) { const a = lire(j * p), c = lire((j + 0.5) * p); if (Number.isNaN(a) || Number.isNaN(c)) break; s1 += a; s2 += c; k++; } return k >= 2 ? (s1 - s2) / k : -Infinity; };
  for (const div of [2, 3]) { const p = best / div; if (p >= 2.5 && scoreDe(p) >= 0.5 * bv) return { p, force: scoreDe(p) }; }
  return { p: best, force: Math.max(0, bv) };
}

/** Décalage de la grille : les joints entre briques sont du côté « fond » (plus sombres si le fil est clair). */
function origine(L: Float32Array, m: Uint8Array, w: number, h: number, p: number, axeX: boolean, signe: number): number {
  const n = axeX ? w : h, lignes = axeX ? h : w;
  const somme = new Float64Array(n), compte = new Float64Array(n);
  for (let l = 0; l < lignes; l++) for (let i = 0; i < n; i++) {
    const k = axeX ? l * w + i : i * w + l;
    // seulement près du fil : le tissu loin du motif ne dit rien sur les joints
    if (!m[k] && !(i > 0 && m[axeX ? k - 1 : k - w]) && !(i + 1 < n && m[axeX ? k + 1 : k + w])) continue;
    somme[i]! += L[k]!; compte[i]! += 1;
  }
  let best = 0, bv = Infinity;
  for (let o = 0; o < p; o += 0.25) {
    let v = 0, c = 0;
    for (let x = o; x < n; x += p) { const i = Math.round(x); if (i < n && compte[i]) { v += signe * somme[i]! / compte[i]!; c++; } }
    if (c && v / c < bv) { bv = v / c; best = o; }
  }
  return best;
}

function lab(h: string): [number, number, number] {
  const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047, Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
/** Les cases d'un même fil varient avec l'éclairage : on les regroupe par teinte (luminosité peu pondérée),
 *  puis chaque groupe prend la couleur médiane de ses cases. Deux fils vraiment différents restent séparés. */
function regrouperCouleurs(elements: { color: string }[]) {
  const pts = elements.map((e) => lab(e.color));
  const centres: { l: [number, number, number]; membres: number[] }[] = [];
  const d = (a: number[], b: number[]) => Math.hypot(0.4 * (a[0]! - b[0]!), a[1]! - b[1]!, a[2]! - b[2]!);
  for (let it = 0; it < 3; it++) {
    for (const c of centres) c.membres = [];
    pts.forEach((p, i) => {
      let best = -1, bd = 22;
      centres.forEach((c, k) => { const x = d(p, c.l); if (x < bd) { bd = x; best = k; } });
      if (best < 0) { centres.push({ l: [...p], membres: [i] }); } else centres[best]!.membres.push(i);
    });
    for (const c of centres) if (c.membres.length) c.l = [0, 1, 2].map((j) => c.membres.reduce((s, i) => s + pts[i]![j]!, 0) / c.membres.length) as [number, number, number];
    for (let k = centres.length - 1; k >= 0; k--) if (!centres[k]!.membres.length) centres.splice(k, 1);
  }
  // Petits groupes proches d'un grand (filets fins où le fil se mêle au tissu) : même bobine.
  centres.sort((a, b) => b.membres.length - a.membres.length);
  for (let k = centres.length - 1; k > 0; k--) {
    const c = centres[k]!;
    if (c.membres.length > 0.15 * elements.length) continue;
    let best = -1, bd = 40;
    for (let j = 0; j < k; j++) { const x = d(c.l, centres[j]!.l); if (x < bd && centres[j]!.membres.length > c.membres.length * 3) { bd = x; best = j; } }
    if (best >= 0) { centres[best]!.membres.push(...c.membres); centres.splice(k, 1); }
  }
  for (const c of centres) {
    // couleur représentative : la case dont la teinte est la plus proche du centre du groupe
    let ref = c.membres[0]!, bd = Infinity;
    for (const i of c.membres) { const x = d(pts[i]!, c.l); if (x < bd) { bd = x; ref = i; } }
    const coul = elements[ref]!.color;
    for (const i of c.membres) elements[i]!.color = coul;
  }
}

export function calquerGrille(px: Uint8ClampedArray | Uint8Array, w: number, h: number): ResultatGrille | null {
  if (w < 16 || h < 16) return null;
  const fond = fondDuBord(px, w, h);
  const N = w * h, L = new Float32Array(N), dist = new Uint8Array(N), hist = new Float64Array(256);
  for (let i = 0; i < N; i++) {
    const k = i * 4, r = px[k]!, g = px[k + 1]!, b = px[k + 2]!;
    L[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const d = Math.min(255, Math.hypot(r - fond[0], g - fond[1], b - fond[2]));
    dist[i] = d; hist[d | 0]! += 1;
  }
  const seuil = Math.max(45, otsu(hist));
  const m = new Uint8Array(N); let nFil = 0, lFil = 0;
  for (let i = 0; i < N; i++) if (dist[i]! > seuil) { m[i] = 1; nFil++; lFil += L[i]!; }
  if (nFil < 200) return null;
  const lFond = 0.299 * fond[0] + 0.587 * fond[1] + 0.114 * fond[2];
  const signe = lFil / nFil > lFond ? 1 : -1;
  const px_ = periode(L, m, w, h, true), py_ = periode(L, m, w, h, false);
  if (px_.p < 2.5 || py_.p < 2.5 || px_.p > 30 || py_.p > 30) return null;
  // briques à peu près carrées (point de croix, pixels) : sinon ce n'est pas une grille
  if (Math.max(px_.p, py_.p) / Math.min(px_.p, py_.p) > 1.6) return null;
  const ox = origine(L, m, w, h, px_.p, true, signe), oy = origine(L, m, w, h, py_.p, false, signe);
  const elements: Plan["elements"] = [];
  let couverts = 0;
  const masqueB = new Uint8Array(N);
  let sPlein = 0, nPlein = 0, sVide = 0, nVide = 0;
  const marge = 0.2;
  for (let y = oy - py_.p; y < h; y += py_.p) for (let x = ox - px_.p; x < w; x += px_.p) {
    const x0 = Math.max(0, Math.ceil(x + px_.p * marge)), x1 = Math.min(w - 1, Math.floor(x + px_.p * (1 - marge)));
    const y0 = Math.max(0, Math.ceil(y + py_.p * marge)), y1 = Math.min(h - 1, Math.floor(y + py_.p * (1 - marge)));
    if (x1 < x0 || y1 < y0) continue;
    let tot = 0, fil = 0; const c: RGB = [0, 0, 0];
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const i = yy * w + xx; tot++;
      if (m[i]) { fil++; const k = i * 4; c[0] += px[k]!; c[1] += px[k + 1]!; c[2] += px[k + 2]!; }
    }
    if (tot && fil) { const f = fil / tot; if (f >= 0.5) { sPlein += f; nPlein++; } else { sVide += f; nVide++; } }
    if (!tot || fil / tot < 0.5) continue;
    const cx = x + px_.p / 2, cy = y + py_.p / 2, demi = px_.p * 0.42;
    // brique : petite colonne satin horizontale (piqûres verticales), joints conservés entre les cases
    elements.push({ type: "polyline", points: [[cx - demi, cy], [cx + demi, cy]], color: hex([c[0] / fil, c[1] / fil, c[2] / fil]), width: py_.p * 0.84,
      atelier: { mode: "satin", groupe: "brique" } } as unknown as Plan["elements"][number]);
    // pixels de fil de la case entière, pour la couverture
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(h, Math.ceil(y + py_.p)); yy++)
      for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(w, Math.ceil(x + px_.p)); xx++) { masqueB[yy * w + xx] = 1; if (m[yy * w + xx]) couverts++; }
  }
  if (elements.length < 30) return null;
  // grille mal calée : beaucoup de cases à moitié pleines (le fil chevauche les joints supposés)
  const contraste = sPlein / Math.max(1, nPlein) - sVide / Math.max(1, nVide);
  const ambigues = nVide / Math.max(1, nPlein + nVide);
  regrouperCouleurs(elements);
  return {
    plan: { fabric: hex(fond), moteur: "atelier", elements },
    pas: [px_.p, py_.p], origine: [ox, oy], cases: elements.length,
    nettete: [px_.force, py_.force], couverture: couverts / nFil, fond: hex(fond), masque: masqueB, contraste, ambigues,
  };
}

/** Le calque par grille est fiable : grille nette sur les deux axes et presque tout le fil tombe dans des cases. */
export function grilleFiable(r: ResultatGrille | null): r is ResultatGrille {
  return !!r && Math.min(r.nettete[0], r.nettete[1]) >= 0.06 && Math.max(r.nettete[0], r.nettete[1]) >= 0.12 && r.couverture >= 0.8 && r.cases >= 40 && r.contraste >= 0.55;
}
