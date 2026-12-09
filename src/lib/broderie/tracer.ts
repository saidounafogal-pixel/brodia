/** Numérisation par TRACÉ DIRECT (comme l'auto-numérisation des logiciels de brodeur) :
 *  chaque zone de couleur de la photo devient une zone de points qui suit exactement son contour.
 *  Rien n'est redessiné. Fonctions pures (testables hors navigateur). */
import { symetriser, repetitions, type Rosace } from "./symetrie";
import { flou } from "./texture";
import { contours } from "d3-contour";
import { simplify, type Pt } from "./geom";
import type { Plan } from "./plan";

export type Img = { data: Uint8ClampedArray; width: number; height: number };
export type Groupe = { index: number; lab: [number, number, number]; hex: string; part: number; bord: number };
/** fil : "fond" ou une couleur hex. Plusieurs groupes peuvent partager le même fil. */
export type Choix = Record<number, string>;

// ---------- couleurs ----------
function srgb2lin(c: number) { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
function lin2srgb(c: number) { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(v * 255))); }
export function rgb2lab(r: number, g: number, b: number): [number, number, number] {
  const R = srgb2lin(r), G = srgb2lin(g), B = srgb2lin(b);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function lab2hex([L, a, b]: [number, number, number]) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const g = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const X = g(fx) * 0.95047, Y = g(fy), Z = g(fz) * 1.08883;
  const r = lin2srgb(3.2406 * X - 1.5372 * Y - 0.4986 * Z), gg = lin2srgb(-0.9689 * X + 1.8758 * Y + 0.0415 * Z), bb = lin2srgb(0.0557 * X - 0.204 * Y + 1.057 * Z);
  return "#" + [r, gg, bb].map((v) => v.toString(16).padStart(2, "0")).join("");
}
const chroma = (c: number[]) => Math.hypot(c[1]!, c[2]!);
const teinte = (c: number[]) => ((Math.atan2(c[2]!, c[1]!) * 180) / Math.PI + 360) % 360;

/** Moyenne 3×3 (efface le grain du fil avant la réduction des couleurs). */
function adoucir(img: Img): Float32Array {
  const { data, width: W, height: H } = img;
  const out = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const i = (yy * W + xx) * 4; r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; n++;
    }
    const lab = rgb2lab(r / n, g / n, b / n);
    out.set(lab, (y * W + x) * 3);
  }
  return out;
}

/** Réduction des couleurs (k-means dans l'espace Lab, initialisation k-means++). */
export function regrouper(img: Img, K = 10): { carte: Int16Array; groupes: Groupe[]; lab: Float32Array } {
  const N = img.width * img.height;
  const lab = adoucir(img);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const step = Math.max(1, Math.floor(N / 25000));
  const S: number[] = [];
  for (let i = 0; i < N; i += step) S.push(i);
  const d2 = (i: number, c: number[]) => { const o = i * 3; return (lab[o]! - c[0]!) ** 2 + (lab[o + 1]! - c[1]!) ** 2 + (lab[o + 2]! - c[2]!) ** 2; };
  const C: number[][] = [Array.from(lab.subarray(S[0]! * 3, S[0]! * 3 + 3))];
  const best = S.map((i) => d2(i, C[0]!));
  while (C.length < K) {
    const tot = best.reduce((a, b) => a + b, 0);
    let r = rnd() * tot, j = 0;
    while (j < S.length - 1 && (r -= best[j]!) > 0) j++;
    const c = Array.from(lab.subarray(S[j]! * 3, S[j]! * 3 + 3));
    C.push(c);
    S.forEach((i, k) => { best[k] = Math.min(best[k]!, d2(i, c)); });
  }
  for (let it = 0; it < 25; it++) {
    const sum = C.map(() => [0, 0, 0, 0]);
    for (const i of S) {
      let bk = 0, bd = Infinity;
      C.forEach((c, k) => { const d = d2(i, c); if (d < bd) { bd = d; bk = k; } });
      const s = sum[bk]!; s[0]! += lab[i * 3]!; s[1]! += lab[i * 3 + 1]!; s[2]! += lab[i * 3 + 2]!; s[3]!++;
    }
    let move = 0;
    sum.forEach((s, k) => { if (s[3]) { const n = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!]; move += Math.hypot(n[0]! - C[k]![0]!, n[1]! - C[k]![1]!, n[2]! - C[k]![2]!); C[k] = n; } });
    if (move < 0.5) break;
  }
  const carte = new Int16Array(N);
  const cnt = new Array(K).fill(0);
  for (let i = 0; i < N; i++) {
    let bk = 0, bd = Infinity;
    for (let k = 0; k < K; k++) { const d = d2(i, C[k]!); if (d < bd) { bd = d; bk = k; } }
    carte[i] = bk; cnt[bk]++;
  }
  // part de chaque couleur sur le bord de la photo recadrée : c'est presque toujours le tissu
  const W = img.width, H = img.height, bordCnt = new Array(K).fill(0);
  let nb = 0;
  const m = Math.max(2, Math.round(Math.min(W, H) * 0.03));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= m && y >= m && x < W - m && y < H - m) continue;
    bordCnt[carte[y * W + x]!]++; nb++;
  }
  const groupes = C.map((c, k) => ({ index: k, lab: c as [number, number, number], hex: lab2hex(c as [number, number, number]), part: cnt[k] / N, bord: nb ? bordCnt[k] / nb : 0 }))
    .filter((g) => g.part > 0).sort((a, b) => b.part - a.part);
  return { carte, groupes, lab };
}

const dLab = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/** Proposition automatique des fils.
 *  1. Le TISSU est la couleur qui domine le bord de la photo recadrée (clair ou foncé : bazin blanc, tissu noir, wax…).
 *     À défaut de bord net, on retombe sur « clair et peu coloré = tissu ».
 *  2. Les couleurs trop proches du tissu (ombres, plis, pixels de mélange au bord des fils) sont du tissu.
 *  3. Les ombres et reflets d'un même fil (même teinte) sont réunis sous la couleur la plus franche. */
/** Mêmes fils que l'emplacement principal (choisis par l'IA) : un groupe est ce fil s'il en est proche,
 *  sinon c'est du tissu ou du décor (fond de la photo, autre tissu). */
export function choixDepuisFils(groupes: Groupe[], fils: string[]): Choix {
  const refs = fils.map((h) => ({ h, lab: hexLab(h) }));
  const choix: Choix = {};
  for (const g of groupes) {
    let best: string | null = null, bd = 18;
    for (const r of refs) { const d = dLab(g.lab, r.lab); if (d < bd) { bd = d; best = r.h; } }
    choix[g.index] = best ?? "fond";
  }
  return choix;
}

export function choixAuto(groupes: Groupe[]): Choix {
  const choix: Choix = {};
  const parBord = [...groupes].sort((a, b) => b.bord - a.bord);
  // tissu = la couleur qui tient le bord ; s'il est éclaté en plusieurs nuances (plis, ombres),
  // on additionne le bord des nuances voisines de la plus présente
  const top = parBord[0];
  const bordVoisin = top ? groupes.filter((g) => dLab(g.lab, top.lab) < 20).reduce((s2, g) => s2 + g.bord, 0) : 0;
  const tissu = top && (top.bord >= 0.35 || bordVoisin >= 0.5) ? top : null;
  const eclate = !!tissu && tissu.bord < 0.35;
  const fils: { h: number; c: number; membres: Groupe[] }[] = [];
  for (const g of groupes) {
    if (tissu) {
      const d = dLab(g.lab, tissu.lab);
      // proche du tissu, ou très présent sur le bord avec une couleur voisine : c'est du tissu
      if (g === tissu || d < 14 || (g.bord > 0.15 && d < 24) || (eclate && g.bord > 0.02 && d < 22)) { choix[g.index] = "fond"; continue; }
      // pixel de mélange : plus proche du tissu que de toute couleur franche (seulement sur tissu sombre ou clair très net)
    } else if (g.lab[0] > 51 && chroma(g.lab) < 10) { choix[g.index] = "fond"; continue; }
    const f = fils.find((f) => {
      const dh = Math.min(Math.abs(teinte(g.lab) - f.h), 360 - Math.abs(teinte(g.lab) - f.h));
      return (chroma(g.lab) > 7 && f.c > 7 && dh < 35) || (chroma(g.lab) <= 7 && f.c <= 7);
    });
    if (f) f.membres.push(g); else fils.push({ h: teinte(g.lab), c: chroma(g.lab), membres: [g] });
  }
  for (const f of fils) {
    const ref = f.membres.reduce((a, b) => (score(b) > score(a) ? b : a));
    // dans un fil, les nuances bien plus proches du tissu que de la couleur du fil sont des pixels de mélange
    for (const m of f.membres) choix[m.index] = tissu && dLab(m.lab, tissu.lab) < 0.45 * dLab(ref.lab, tissu.lab) ? "fond" : ref.hex;
  }
  // une « couleur » minuscule (reflet, saleté) ne mérite pas un fil
  for (const f of fils) if (f.membres.reduce((s, m) => s + m.part, 0) < 0.004) for (const m of f.membres) choix[m.index] = "fond";
  return choix;
  function score(g: Groupe) { return g.part * (1 + chroma(g.lab) / 23) * (0.5 + g.lab[0] / 100) * (tissu ? Math.min(1.6, dLab(g.lab, tissu.lab) / 40) : 1); }
}

/** Vote majoritaire local : supprime le grain du fil et les points isolés. */
function majorite(carte: Int16Array, W: number, H: number, n: number, r: number): Int16Array {
  const out = new Int16Array(carte.length);
  const best = new Float32Array(carte.length).fill(-1);
  const I = new Int32Array((W + 1) * (H + 1));
  for (let k = -1; k < n; k++) {
    I.fill(0);
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += carte[y * W + x] === k ? 1 : 0; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1]! + row; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      const s = I[y1 * (W + 1) + x1]! - I[y0 * (W + 1) + x1]! - I[y1 * (W + 1) + x0]! + I[y0 * (W + 1) + x0]!;
      const i = y * W + x;
      if (s > best[i]!) { best[i] = s; out[i] = k; }
    }
  }
  return out;
}

const perimetre = (r: Pt[]) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i]!, b = r[(i + 1) % r.length]!; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s || 1; };
const aire = (r: Pt[]) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i]!, b = r[(i + 1) % r.length]!; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };

export let BIAIS_FIL = 1.5;
export function setBiaisFil(b: number) { BIAIS_FIL = b; }
function hexLab(h: string): [number, number, number] { return rgb2lab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)); }

/** Carte des fils nettoyée (-1 = tissu) et liste des fils.
 *  Avec les couleurs de chaque pixel (lab), chaque pixel va au fil OU au tissu dont il est le plus proche :
 *  les pixels de mélange au bord des fils fins (points dorés sur tissu noir…) sont tranchés net. */
export function carteFils(img: Img, carte: Int16Array, choix: Choix, groupes?: Groupe[], lab?: Float32Array, mmPx = 0.2, biais = BIAIS_FIL) {
  const W = img.width, H = img.height;
  if (groupes && lab && tonSurTon(groupes)) return carteTonSurTon(lab, W, H, mmPx);
  const fils = [...new Set(Object.values(choix).filter((v) => v !== "fond"))];
  const m = new Int16Array(carte.length);
  let purete: Float32Array | null = null;
  if (groupes && lab) {
    const refs: { lab: number[]; f: number }[] = [];
    for (const g of groupes) if (choix[g.index] === "fond" && (g.bord >= 0.1 || g.part >= 0.15)) refs.push({ lab: g.lab, f: -1 });
    if (!refs.some((r) => r.f === -1)) for (const g of groupes) if (choix[g.index] === "fond") refs.push({ lab: g.lab, f: -1 });
    // références de chaque fil = toutes ses nuances (ombres, reflets), SAUF les mélanges fil/tissu :
    // une nuance située entre le tissu et la nuance la plus franche du fil vient des points fins ou du flou
    // de la photo ; si elle restait une référence, elle attirerait les pixels du tissu et boucherait les détails.
    const tissus = refs.filter((r) => r.f === -1);
    const d3 = (p: number[], q: number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
    fils.forEach((hex, f) => {
      const membres = groupes.filter((x) => choix[x.index] === hex && x.part >= 0.005);
      if (!membres.length) { const g = groupes.find((x) => x.hex === hex); refs.push({ lab: g ? g.lab : hexLab(hex), f }); return; }
      // nuance franche : la plus colorée ET la plus éloignée du tissu
      const v = (m: Groupe) => chroma(m.lab) + Math.min(...tissus.map((t) => d3(m.lab, t.lab)));
      const franc = membres.reduce((p, q) => (v(q) > v(p) ? q : p));
      for (const m of membres) {
        const melange = m !== franc && tissus.some((t) => {
          const ax = franc.lab.map((v, k) => v - t.lab[k]!), L2 = ax.reduce((s2, v) => s2 + v * v, 0) || 1;
          const u = m.lab.reduce((s2, v, k) => s2 + (v - t.lab[k]!) * ax[k]!, 0) / L2;
          const proj = t.lab.map((v, k) => v + u * ax[k]!);
          return u > 0.1 && u < 0.9 && d3(m.lab, proj) < 0.35 * Math.sqrt(L2);
        });
        if (!melange) refs.push({ lab: m.lab, f });
      }
    });
    purete = new Float32Array(m.length);
    for (let i = 0; i < m.length; i++) {
      const o = i * 3;
      let bf = -1, bd = Infinity, dTissu = Infinity, dFil = Infinity;
      for (const r of refs) {
        const d0 = (lab[o]! - r.lab[0]!) ** 2 + (lab[o + 1]! - r.lab[1]!) ** 2 + (lab[o + 2]! - r.lab[2]!) ** 2;
        if (r.f < 0) dTissu = Math.min(dTissu, d0); else dFil = Math.min(dFil, d0);
        const d = d0 * (r.f >= 0 ? biais : 1);
        if (d < bd) { bd = d; bf = r.f; }
      }
      m[i] = bf;
      // pureté : 1 = fil franc, 0 = tissu ; sert à reconnaître les zones perlées (alternance rapide fil / tissu)
      const a = Math.sqrt(dTissu), b = Math.sqrt(dFil);
      purete[i] = a / (a + b + 1e-6);
    }
  } else for (let i = 0; i < carte.length; i++) { const f = choix[carte[i]!] ?? "fond"; m[i] = f === "fond" ? -1 : fils.indexOf(f); }
  // nettoyage léger : rayon ≈ 0,2 mm, pour garder les petits points et les traits fins
  const r = Math.max(1, Math.round(0.2 / mmPx));
  return { fils, carte: majorite(m, W, H, fils.length, r), purete };
}

/** Broderie « ton sur ton » (fil gris sur tissu gris, fil noir sur noir…) : même couleur que le tissu, seules
 *  la clarté et la brillance changent, et le tissu lui-même a des ombres. Aucun groupe de couleur ne domine le bord. */
export function tonSurTon(groupes: Groupe[]) {
  const sig = groupes.filter((g) => g.part >= 0.01);
  if (!sig.length || sig.some((g) => chroma(g.lab) > 10)) return false;
  const hMax = Math.max(...sig.map((g) => g.bord));
  const Ls = sig.map((g) => g.lab[0]);
  // tissu éclaté en plusieurs nuances (aucune ne tient le bord) et faible écart de clarté entre toutes les nuances
  return hMax < 0.35 && Math.max(...Ls) - Math.min(...Ls) < 55;
}

/** Ton sur ton : le fil est ce qui est nettement plus clair OU plus sombre que le tissu autour (contraste local).
 *  Le fond est estimé en excluant progressivement la broderie (convolution normalisée), pour ne pas être
 *  « tiré » par les grandes zones brodées. */
function carteTonSurTon(lab: Float32Array, W: number, H: number, mm: number) {
  const N = W * H, L = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = lab[i * 3]!;
  const R = Math.max(3, Math.round(4 / mm));
  let fond = flou(L, W, H, R);
  let masque = new Uint8Array(N);
  // écart typique du tissu (bruit, grain) pour fixer le seuil
  const ecarts: number[] = [];
  for (let i = 0; i < N; i += 7) ecarts.push(Math.abs(L[i]! - fond[i]!));
  ecarts.sort((a, b) => a - b);
  const seuil = Math.max(3.5, ecarts[Math.floor(ecarts.length * 0.5)]! * 2.5);
  for (let passe = 0; passe < 3; passe++) {
    for (let i = 0; i < N; i++) masque[i] = Math.abs(L[i]! - fond[i]!) > seuil ? 1 : 0;
    const poids = new Float32Array(N), val = new Float32Array(N);
    for (let i = 0; i < N; i++) { const w = masque[i] ? 0 : 1; poids[i] = w; val[i] = L[i]! * w; }
    const fp = flou(poids, W, H, R * (passe + 1)), fv = flou(val, W, H, R * (passe + 1));
    fond = fond.map((f, i) => (fp[i]! > 0.05 ? fv[i]! / fp[i]! : f));
  }
  const m = new Int16Array(N);
  // détail fin : un creux plus sombre que ses voisins immédiats (entre deux traits clairs) reste du tissu,
  // sinon les traits parallèles serrés (carrés concentriques, losanges) fusionnent en une seule masse
  const proche = flou(L, W, H, Math.max(1, Math.round(0.45 / mm)));
  // les parties SOMBRES ne sont du fil que si elles sont larges (côté ombré d'un satin) : un trait sombre fin
  // est l'ombre portée d'un fil en relief, pas du fil
  const sombre = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const d = L[i]! - fond[i]!, f = L[i]! - proche[i]!; sombre[i] = d < -seuil && f < seuil * 0.35 ? 1 : 0; }
  const rs = Math.max(1, Math.round(0.5 / mm));
  const sombreLarge = ouvrir(sombre, W, H, rs);
  let sL = 0, sa = 0, sb = 0, n = 0;
  for (let i = 0; i < N; i++) {
    const d = L[i]! - fond[i]!, f = L[i]! - proche[i]!;
    m[i] = (d > seuil && f > -seuil * 0.35) || sombreLarge[i] ? 0 : -1;
    if (d > seuil) { sL += L[i]!; sa += lab[i * 3 + 1]!; sb += lab[i * 3 + 2]!; n++; }
  }
  const hex = n ? lab2hex([sL / n, sa / n, sb / n]) : "#9a9aa0";
  const r = Math.max(1, Math.round(0.25 / mm));
  const c = majorite(m, W, H, 1, r);
  // les plis et ombres du vêtement touchent le bord du cadrage : la broderie, elle, est au milieu
  const vu = new Uint8Array(N);
  for (let s0 = 0; s0 < N; s0++) {
    if (c[s0]! < 0 || vu[s0]) continue;
    const pile = [s0], comp: number[] = []; vu[s0] = 1; let bord = false;
    while (pile.length) {
      const i = pile.pop()!; comp.push(i);
      const x = i % W, y = (i - x) / W;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) bord = true;
      for (const k of [i - 1, i + 1, i - W, i + W]) if (k >= 0 && k < N && c[k]! >= 0 && !vu[k] && Math.abs((k % W) - x) <= 1) { vu[k] = 1; pile.push(k); }
    }
    if (bord) for (const i of comp) c[i] = -1;
  }
  return { fils: [hex], carte: c, purete: null as Float32Array | null };
}

/** Distance (en pixels) de chaque pixel du masque au tissu le plus proche (chanfrein 3-4, approx. euclidienne). */
function distance(mask: Uint8Array, W: number, H: number): Float32Array {
  const d = new Float32Array(W * H);
  const INF = 1e9;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? INF : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]!);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!d[i]) continue;
    d[i] = Math.min(d[i]!, at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!d[i]) continue;
    d[i] = Math.min(d[i]!, at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
  }
  for (let i = 0; i < d.length; i++) d[i] = d[i]! / 3;
  return d;
}

/** Squelette (amincissement de Zhang-Suen) : la ligne centrale d'un trait. */
function squelette(mask: Uint8Array, W: number, H: number): Uint8Array {
  const s = mask.slice();
  const P = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : s[y * W + x]!);
  let change = true;
  while (change) {
    change = false;
    for (const pas of [0, 1]) {
      const sup: number[] = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!s[y * W + x]) continue;
        const n = [P(x, y - 1), P(x + 1, y - 1), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1), P(x - 1, y + 1), P(x - 1, y), P(x - 1, y - 1)];
        const B = n.reduce((a, b) => a + b, 0);
        if (B < 2 || B > 6) continue;
        let A = 0; for (let k = 0; k < 8; k++) if (!n[k] && n[(k + 1) % 8]) A++;
        if (A !== 1) continue;
        if (pas === 0 ? n[0]! * n[2]! * n[4]! || n[2]! * n[4]! * n[6]! : n[0]! * n[2]! * n[6]! || n[0]! * n[4]! * n[6]!) continue;
        sup.push(y * W + x);
      }
      for (const i of sup) s[i] = 0;
      if (sup.length) change = true;
    }
  }
  return s;
}

/** Transforme un squelette en tracés (suites de points), en partant des extrémités puis des boucles. */
function traces(sk: Uint8Array, W: number, H: number): Pt[][] {
  const vois = (i: number) => {
    const x = i % W, y = (i - x) / W, out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < W && yy < H && sk[yy * W + xx]) out.push(yy * W + xx);
    }
    return out;
  };
  const vu = new Uint8Array(sk.length);
  const out: Pt[][] = [];
  const suivre = (depart: number) => {
    const ch: Pt[] = [];
    let cur = depart;
    while (cur >= 0) {
      vu[cur] = 1; ch.push([cur % W + 0.5, Math.floor(cur / W) + 0.5]);
      const n = vois(cur).filter((k) => !vu[k]);
      cur = n.length ? n[0]! : -1;
    }
    if (ch.length > 1) out.push(ch);
  };
  const pts: number[] = [];
  for (let i = 0; i < sk.length; i++) if (sk[i]) pts.push(i);
  for (const i of pts) if (!vu[i] && vois(i).length === 1) suivre(i);
  for (const i of pts) if (!vu[i]) suivre(i);
  return out;
}

/** Contours exacts de chaque zone (avec trous) + traits fins en ligne/satin + petits points -> plan. */
/** Réglages du tracé (choisis par le contrôle qualité de l'IA) :
 *  symetrie : corrige les rosaces par leur symétrie ; biais : > 1 sépare mieux les détails fins (perles, jours),
 *  < 1 garde davantage de fil (traits pâles ou flous). */
export type Reglages = { symetrie?: boolean; biais?: number; perles?: boolean; zones?: [number, number, number, number][]; net?: boolean };
// net : dessin propre (reconstitué) : pas de fermeture qui collerait deux traits voisins, renflements (boules) conservés
// zones : cadres des motifs repérés par l'IA (fractions 0..1 de l'image) ; hors de ces cadres, rien n'est brodé
// (empiècement cousu, patte de boutonnage, poche… de la même couleur que le fil)
export let derniereRosaces: Rosace[] = [];
const TAILLE_PERLE = 1.6, PAS_PERLE = 1.45; // mm (taille d'une perle, écart entre deux rangs)
function centre(r: Pt[]): Pt { let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; } return [x / r.length, y / r.length]; }

export function tracer(img: Img, carte: Int16Array, choix: Choix, largeurMm: number, groupes?: Groupe[], lab?: Float32Array, reglages: Reglages = {}): Plan {
  const W = img.width, H = img.height;
  const mm = largeurMm / W; // mm par pixel
  const cf = carteFils(img, carte, choix, groupes, lab, mm, reglages.biais ?? BIAIS_FIL);
  const fils = cf.fils;
  let propre = cf.carte;
  derniereRosaces = [];
  if (reglages.zones?.length) {
    // Les cadres de l'IA sont approximatifs : on ne coupe JAMAIS un motif au bord d'un cadre.
    // On garde chaque morceau de fil (composante connexe) qui touche un cadre, en entier ; on retire ceux qui n'en touchent aucun.
    const dans = new Uint8Array(W * H);
    for (const [a, b, c, d] of reglages.zones) {
      const X0 = Math.max(0, Math.floor(a * W)), Y0 = Math.max(0, Math.floor(b * H)), X1 = Math.min(W - 1, Math.ceil(c * W)), Y1 = Math.min(H - 1, Math.ceil(d * H));
      for (let y = Y0; y <= Y1; y++) dans.fill(1, y * W + X0, y * W + X1 + 1);
    }
    const vu = new Uint8Array(W * H), out = propre.slice();
    for (let s0 = 0; s0 < W * H; s0++) {
      if (propre[s0]! < 0 || vu[s0]) continue;
      const pile = [s0], comp: number[] = []; vu[s0] = 1; let touche = 0;
      while (pile.length) {
        const i = pile.pop()!; comp.push(i); if (dans[i]) touche++;
        const x = i % W;
        for (const k of [i - 1, i + 1, i - W, i + W]) if (k >= 0 && k < W * H && !vu[k] && propre[k]! >= 0 && Math.abs((k % W) - x) <= 1) { vu[k] = 1; pile.push(k); }
      }
      if (touche < Math.max(3, comp.length * 0.2)) for (const i of comp) out[i] = -1;
    }
    propre = out;
  }
  if (reglages.symetrie !== false) {
    propre = repetitions(propre, W, H, mm).carte;
    const s = symetriser(propre, W, H, mm, fils.length);
    propre = s.carte; derniereRosaces = s.rosaces;
  }
  const tol = Math.max(0.5, 0.06 / mm);
  const tolTrait = Math.max(1, 0.22 / mm); // traits : on redresse les tremblements (lignes droites, angles nets)
  const els: { e: Plan["elements"][number]; a: number; ordre: number }[] = [];
  const gen = contours().size([W, H]).thresholds([0.5]).smooth(true);
  // mm : au-delà, la zone est remplie (tatami) ; en dessous, c'est un trait brodé en colonne satin le long de son axe
  // (4 mm : les brins des nœuds et entrelacs deviennent de vrais satins continus, comme les originaux)
  const LARGE = Number((globalThis as { __LARGE?: number }).__LARGE ?? 4);
  const rW = LARGE / 2 / mm; // rayon en pixels
  fils.forEach((hex, f) => {
    const mask = new Uint8Array(W * H);
    for (let i = 0; i < mask.length; i++) mask[i] = propre[i] === f ? 1 : 0;
    const dt = distance(mask, W, H);
    // zones larges = tout ce qui est à moins de rW d'un « cœur » assez épais (ouverture morphologique)
    const coeur = new Uint8Array(W * H);
    for (let i = 0; i < coeur.length; i++) coeur[i] = dt[i]! >= rW ? 1 : 0;
    const versCoeur = distance(coeur.map((v) => 1 - v) as Uint8Array, W, H);
    const large = new Uint8Array(W * H); let fin = new Uint8Array(W * H);
    for (let i = 0; i < mask.length; i++) if (mask[i]) { if (versCoeur[i]! <= rW + 1) large[i] = 1; else fin[i] = 1; }

    // 1. zones larges : remplissage
    const v = new Float64Array(W * H);
    for (let i = 0; i < v.length; i++) v[i] = large[i]!;
    const mp = gen(v as unknown as number[])[0];
    if (reglages.perles) {
      // broderie perlée : chaque zone devient des rangs de perles qui suivent le contour (tous les 1,7 mm vers l'intérieur)
      const F = new Float64Array(W * H);
      let dmax = 0;
      for (let i = 0; i < F.length; i++) if (large[i]) { F[i] = dt[i]!; dmax = Math.max(dmax, dt[i]!); }
      for (let lv = 0.8 / mm; lv <= dmax; lv += PAS_PERLE / mm) {
        const g = contours().size([W, H]).thresholds([lv]).smooth(true)(F as unknown as number[])[0];
        for (const poly of g?.coordinates ?? []) for (const r of poly) {
          const ring = simplify(r.slice(0, -1) as Pt[], tol);
          const L = perimetre(ring) * mm;
          if (ring.length < 3 || L < 1.2) continue;
          els.push({ a: L, ordre: 0, e: { type: "polyline", points: ring, color: hex, width: TAILLE_PERLE / mm, style: "perles", ferme: true } as Plan["elements"][number] });
        }
      }
    } else for (const poly of mp?.coordinates ?? []) {
      const [ext, ...trous] = poly.map((r) => simplify(r.slice(0, -1) as Pt[], tol));
      if (!ext || ext.length < 3) continue;
      const a = aire(ext);
      if (a * mm * mm < 4) continue;
      if (((2 * a) / perimetre(ext)) * mm < 0.8) continue;
      const holes = trous.filter((t) => t.length >= 3 && aire(t) * mm * mm >= 0.6); // les jours de la dentelle (≥ 0,6 mm²) restent ouverts
      // dans une rosace, les points partent en rayons depuis le centre : reflet du fil régulier tout autour
      let angle: number | undefined;
      const [gx, gy] = centre(ext);
      const ros = derniereRosaces.find((q) => Math.hypot(gx - q.cx, gy - q.cy) <= q.r * 1.1);
      if (ros && Math.hypot(gx - ros.cx, gy - ros.cy) > ros.r * 0.15) angle = Math.round((Math.atan2(gy - ros.cy, gx - ros.cx) * 180) / Math.PI);
      els.push({ a, ordre: 0, e: { type: "polygon", points: ext, color: hex, style: "fill", ...(holes.length ? { holes } : {}), ...(angle !== undefined ? { angle } : {}) } as Plan["elements"][number] });
    }

    // 2. parties fines : composantes connexes -> petit point (satin court) ou trait (squelette)
    // fermeture (~0,35 mm) : relie les fragments et perles très proches -> moins de coupes de fil
    const fin0 = fin;
    if (!reglages.net) fin = fermer(fin0, W, H, Math.max(1, Math.round(0.35 / mm)));
    const lbl = new Int32Array(W * H).fill(-1);
    const brut: { t: Pt[]; a: number }[] = [];
    let nc = 0;
    for (let i0 = 0; i0 < fin.length; i0++) {
      if (!fin[i0] || lbl[i0]! >= 0) continue;
      const pile = [i0], comp: number[] = [];
      lbl[i0] = nc;
      while (pile.length) {
        const i = pile.pop()!; comp.push(i);
        const x = i % W, y = (i - x) / W;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy, k = yy * W + xx;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H && fin[k] && lbl[k]! < 0) { lbl[k] = nc; pile.push(k); }
        }
      }
      nc++;
      const surf = comp.length * mm * mm;
      if (surf < 0.5) continue; // poussière (< 0,5 mm²)
      let x0 = W, y0 = H, x1 = 0, y1 = 0, dmax = 0;
      for (const i of comp) { const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); dmax = Math.max(dmax, dt[i]!); }
      const bw = (x1 - x0 + 1) * mm, bh = (y1 - y0 + 1) * mm;
      if (Math.max(bw, bh) <= 2.6) {
        // petit point (perle) : courte colonne satin dans le sens le plus long
        const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, L = Math.max(x1 - x0 + 1, y1 - y0 + 1) * 0.42;
        const horiz = x1 - x0 >= y1 - y0;
        const pts: Pt[] = horiz ? [[cx - L, cy], [cx + L, cy]] : [[cx, cy - L], [cx, cy + L]];
        els.push({ a: comp.length, ordre: 2, e: reglages.perles
          ? { type: "polyline", points: pts, color: hex, width: Math.max(TAILLE_PERLE / mm, Math.min(x1 - x0 + 1, y1 - y0 + 1) * 0.9), style: "perles" } as Plan["elements"][number]
          : { type: "polyline", points: pts, color: hex, width: Math.min(x1 - x0 + 1, y1 - y0 + 1) * 0.9 } as Plan["elements"][number] });
        continue;
      }
      // squelette calculé dans le cadre de la composante seulement (bien plus rapide que sur toute l'image)
      const bx0 = Math.max(0, x0 - 2), by0 = Math.max(0, y0 - 2), sw = Math.min(W, x1 + 3) - bx0, sh = Math.min(H, y1 + 3) - by0;
      const sub = new Uint8Array(sw * sh);
      for (const i of comp) { const x = i % W, y = (i - x) / W; sub[(y - by0) * sw + (x - bx0)] = 1; }
      for (const t0 of traces(squelette(sub, sw, sh), sw, sh)) brut.push({ t: t0.map(([x, y]) => [x + bx0, y + by0] as Pt), a: comp.length });
    }
    // continuité : les traits coupés (flou, reflet) sont reliés quand ils se prolongent l'un l'autre
    for (const { t: t00, a } of relierTraits(brut, 1.2 / mm, 0.35 / mm)) {
      let t = t00;
      const L = t.reduce((s2, p, k) => (k ? s2 + Math.hypot(p[0] - t[k - 1]![0], p[1] - t[k - 1]![1]) : 0), 0) * mm;
      if (L < 1) continue;
      const ds = t.map((p) => dt[Math.min(H - 1, Math.max(0, Math.floor(p[1]))) * W + Math.min(W - 1, Math.max(0, Math.floor(p[0])))]!).sort((a2, b2) => a2 - b2);
      const largeurPx = Math.max(1.5, 2 * ds[Math.floor(ds.length / 2)]!);
      if (reglages.net && !reglages.perles) {
        // boules au bout ou sur le trait (croix perlées, fleurons) : bien plus larges que le trait -> point plein
        const med = ds[Math.floor(ds.length / 2)]!;
        let dernier = -1e9;
        const boules: [number, number, number][] = [];
        t.forEach((p, k) => {
          const r = dt[Math.min(H - 1, Math.max(0, Math.floor(p[1]))) * W + Math.min(W - 1, Math.max(0, Math.floor(p[0])))]!;
          if (r < med * 1.6 || r * mm < 0.6 || r * mm > LARGE / 2) return;
          const voisins = [t[k - 2], t[k + 2]].filter(Boolean).map((q) => dt[Math.min(H - 1, Math.max(0, Math.floor(q![1]))) * W + Math.min(W - 1, Math.max(0, Math.floor(q![0])))]!);
          if (voisins.some((v) => v > r)) return;
          // vraie boule : autour, un seul départ de trait (bout de croix) ; un croisement en a 3 ou 4
          let runs = 0, prev = -1, premier = -1;
          for (let q = 0; q < 32; q++) {
            const an = (q / 32) * 2 * Math.PI, xx = Math.round(p[0] + Math.cos(an) * r * 1.8), yy = Math.round(p[1] + Math.sin(an) * r * 1.8);
            const v = xx >= 0 && yy >= 0 && xx < W && yy < H && mask[yy * W + xx] ? 1 : 0;
            if (q === 0) premier = v; else if (v && !prev) runs++;
            prev = v;
          }
          if (premier && !prev) runs++;
          if (runs > 1) return;
          if (k - dernier < (2 * r) && Math.hypot(p[0] - t[Math.max(0, dernier)]![0], p[1] - t[Math.max(0, dernier)]![1]) < 2 * r) return;
          dernier = k;
          const d0 = r * 0.85;
          boules.push([p[0], p[1], r]);
          els.push({ a, ordre: 2, e: { type: "polyline", points: [[p[0], p[1] - d0], [p[0], p[1] + d0]], color: hex, width: 2 * r * 0.9 } as Plan["elements"][number] });
        });
        // le trait s'arrête au bord de la boule (sinon les deux se superposent et le limiteur de piqûres efface la boule)
        const dedans = (p: Pt) => boules.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r * 0.9);
        let i0 = 0, i1 = t.length;
        while (i0 < i1 && dedans(t[i0]!)) i0++;
        while (i1 > i0 && dedans(t[i1 - 1]!)) i1--;
        t = t.slice(i0, i1);
        if (t.length < 2) continue;
      }
      els.push({ a, ordre: 1, e: reglages.perles
        ? { type: "polyline", points: simplify(t, tolTrait), color: hex, width: TAILLE_PERLE / mm, style: "perles" } as Plan["elements"][number]
        : { type: "polyline", points: simplify(t, tolTrait), color: hex, width: largeurPx } as Plan["elements"][number] });
    }
  });
  // remplissages d'abord (du plus grand au plus petit), puis traits, puis petits points
  els.sort((p, q) => p.ordre - q.ordre || q.a - p.a);
  return { fabric: "#f3f2ee", elements: els.map((x) => x.e) } as Plan;
}

/** Image de contrôle : chaque groupe de couleur numéroté sur une bande, pour l'IA. */
export function palette(groupes: Groupe[]) {
  return groupes.map((g) => ({ i: g.index, couleur: g.hex, part: Math.round(g.part * 1000) / 10 }));
}

/** Ouverture morphologique (érosion puis dilatation) : supprime ce qui est plus fin que 2r. */
function ouvrir(m: Uint8Array, W: number, H: number, r: number) {
  const inv = (a: Uint8Array) => a.map((v) => 1 - v) as Uint8Array;
  return inv(fermer(inv(m), W, H, r));
}

/** Fermeture morphologique (dilatation puis érosion, carré de rayon r). */
function fermer(m: Uint8Array, W: number, H: number, r: number) {
  const passe = (src: Uint8Array, dil: boolean) => {
    const h = new Uint8Array(W * H), o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = dil ? 0 : 1;
      for (let k = -r; k <= r; k++) { const xx = x + k; const b = xx < 0 || xx >= W ? (dil ? 0 : 1) : src[y * W + xx]!; if (dil ? b : !b) { v = dil ? 1 : 0; break; } }
      h[y * W + x] = v;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = dil ? 0 : 1;
      for (let k = -r; k <= r; k++) { const yy = y + k; const b = yy < 0 || yy >= H ? (dil ? 0 : 1) : h[yy * W + x]!; if (dil ? b : !b) { v = dil ? 1 : 0; break; } }
      o[y * W + x] = v;
    }
    return o;
  };
  return passe(passe(m, true), false);
}

/** Relie bout à bout les traits qui se prolongent (écart < gap, même direction ; ou écart minuscule < colle). */
export function relierTraits(traits: { t: Pt[]; a: number }[], gap: number, colle: number): { t: Pt[]; a: number }[] {
  const n = traits.length;
  if (n < 2) return traits;
  type Bout = { k: number; fin: 0 | 1; p: Pt; dir: Pt };
  const bouts: Bout[] = [];
  traits.forEach(({ t }, k) => {
    if (t.length < 2) return;
    const m = Math.min(3, t.length - 1);
    const a = t[0]!, a2 = t[m]!, b = t[t.length - 1]!, b2 = t[t.length - 1 - m]!;
    const nrm = (v: Pt): Pt => { const L = Math.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L]; };
    bouts.push({ k, fin: 0, p: a, dir: nrm([a[0] - a2[0], a[1] - a2[1]]) }, { k, fin: 1, p: b, dir: nrm([b[0] - b2[0], b[1] - b2[1]]) });
  });
  // grille pour ne comparer que les bouts voisins
  const cell = Math.max(1, gap), grille = new Map<string, number[]>();
  bouts.forEach((b, i) => { const key = `${Math.floor(b.p[0] / cell)},${Math.floor(b.p[1] / cell)}`; (grille.get(key) ?? grille.set(key, []).get(key)!).push(i); });
  const cands: [number, number, number][] = [];
  bouts.forEach((A, i) => {
    const cx = Math.floor(A.p[0] / cell), cy = Math.floor(A.p[1] / cell);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const j of grille.get(`${cx + dx},${cy + dy}`) ?? []) {
      if (j <= i) continue;
      const B = bouts[j]!;
      if (B.k === A.k) continue;
      const gx = B.p[0] - A.p[0], gy = B.p[1] - A.p[1], d = Math.hypot(gx, gy);
      if (d > gap) continue;
      const cA = d ? (A.dir[0] * gx + A.dir[1] * gy) / d : 1, cB = d ? -(B.dir[0] * gx + B.dir[1] * gy) / d : 1;
      if (d > colle && (cA < 0.55 || cB < 0.55)) continue;
      cands.push([d * (2 - Math.min(cA, cB)), i, j]);
    }
  });
  cands.sort((p, q) => p[0] - q[0]);
  const lien = new Int32Array(bouts.length).fill(-1);
  for (const [, i, j] of cands) if (lien[i]! < 0 && lien[j]! < 0) { lien[i] = j; lien[j] = i; }
  const idx = new Map<string, number>(); bouts.forEach((b, i) => idx.set(`${b.k}:${b.fin}`, i));
  const vu = new Uint8Array(n), out: { t: Pt[]; a: number }[] = [];
  for (let k0 = 0; k0 < n; k0++) {
    if (vu[k0] || traits[k0]!.t.length < 2) continue;
    // remonter jusqu'au début de la chaîne
    let k = k0, entree: 0 | 1 = 0, garde = 0;
    for (;;) {
      const bi: number = idx.get(`${k}:${entree}`)!, autre: number = lien[bi]!;
      if (autre < 0 || garde++ > n) break;
      const B: Bout = bouts[autre]!;
      if (B.k === k0) break;
      k = B.k; entree = B.fin === 0 ? 1 : 0;
    }
    // descendre la chaîne
    const pts: Pt[] = []; let a = 0;
    for (let g = 0; g <= n; g++) {
      if (vu[k]) break;
      vu[k] = 1;
      const t = traits[k]!.t;
      pts.push(...(entree === 0 ? t : t.slice().reverse()));
      a += traits[k]!.a;
      const sortie: 0 | 1 = entree === 0 ? 1 : 0;
      const autre = lien[idx.get(`${k}:${sortie}`)!]!;
      if (autre < 0) break;
      const B = bouts[autre]!;
      k = B.k; entree = B.fin;
    }
    if (pts.length > 1) out.push({ t: pts, a });
  }
  return out;
}
