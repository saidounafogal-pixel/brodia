/** Numérisation par TRACÉ DIRECT (comme l'auto-numérisation des logiciels de brodeur) :
 *  chaque zone de couleur de la photo devient une zone de points qui suit exactement son contour.
 *  Rien n'est redessiné. Fonctions pures (testables hors navigateur). */
import { contours } from "d3-contour";
import { simplify, type Pt } from "./geom";
import type { Plan } from "./plan";

export type Img = { data: Uint8ClampedArray; width: number; height: number };
export type Groupe = { index: number; lab: [number, number, number]; hex: string; part: number };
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
export function regrouper(img: Img, K = 10): { carte: Int16Array; groupes: Groupe[] } {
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
  const groupes = C.map((c, k) => ({ index: k, lab: c as [number, number, number], hex: lab2hex(c as [number, number, number]), part: cnt[k] / N }))
    .filter((g) => g.part > 0).sort((a, b) => b.part - a.part);
  return { carte, groupes };
}

/** Proposition automatique des fils : le tissu (clair et peu coloré) devient le fond,
 *  les ombres et reflets d'un même fil (même teinte) sont réunis sous la couleur la plus franche. */
export function choixAuto(groupes: Groupe[]): Choix {
  const choix: Choix = {};
  const fils: { h: number; c: number; membres: Groupe[] }[] = [];
  for (const g of groupes) {
    if (g.lab[0] > 51 && chroma(g.lab) < 10) { choix[g.index] = "fond"; continue; }
    const f = fils.find((f) => {
      const dh = Math.min(Math.abs(teinte(g.lab) - f.h), 360 - Math.abs(teinte(g.lab) - f.h));
      return (chroma(g.lab) > 7 && f.c > 7 && dh < 35) || (chroma(g.lab) <= 7 && f.c <= 7);
    });
    if (f) f.membres.push(g); else fils.push({ h: teinte(g.lab), c: chroma(g.lab), membres: [g] });
  }
  for (const f of fils) {
    const ref = f.membres.reduce((a, b) => (score(b) > score(a) ? b : a));
    for (const m of f.membres) choix[m.index] = ref.hex;
  }
  // une « couleur » minuscule (reflet, saleté) ne mérite pas un fil
  for (const f of fils) if (f.membres.reduce((s, m) => s + m.part, 0) < 0.004) for (const m of f.membres) choix[m.index] = "fond";
  return choix;
  function score(g: Groupe) { return g.part * (1 + chroma(g.lab) / 23) * (0.5 + g.lab[0] / 100); }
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

/** Carte des fils nettoyée (-1 = tissu) et liste des fils. */
export function carteFils(img: Img, carte: Int16Array, choix: Choix) {
  const W = img.width, H = img.height;
  const fils = [...new Set(Object.values(choix).filter((v) => v !== "fond"))];
  const m = new Int16Array(carte.length);
  for (let i = 0; i < carte.length; i++) { const f = choix[carte[i]!] ?? "fond"; m[i] = f === "fond" ? -1 : fils.indexOf(f); }
  const r = Math.max(2, Math.round(Math.max(W, H) / 470));
  return { fils, carte: majorite(majorite(m, W, H, fils.length, r), W, H, fils.length, Math.max(1, r - 1)) };
}

/** Contours exacts de chaque zone (avec trous) -> plan pour le moteur de points. */
export function tracer(img: Img, carte: Int16Array, choix: Choix, largeurMm: number): Plan {
  const W = img.width, H = img.height;
  const { fils, carte: propre } = carteFils(img, carte, choix);
  const mm = largeurMm / W; // mm par pixel
  const tol = Math.max(0.5, W / 2000);
  const els: { e: Plan["elements"][number]; a: number }[] = [];
  const gen = contours().size([W, H]).thresholds([0.5]).smooth(true);
  fils.forEach((hex, f) => {
    const v = new Float64Array(W * H);
    for (let i = 0; i < v.length; i++) v[i] = propre[i] === f ? 1 : 0;
    const mp = gen(v as unknown as number[])[0];
    for (const poly of mp?.coordinates ?? []) {
      const [ext, ...trous] = poly.map((r) => simplify(r.slice(0, -1) as Pt[], tol));
      if (!ext || ext.length < 3) continue;
      const a = aire(ext);
      if (a * mm * mm < 4) continue; // < 4 mm² : poussière, pas brodable proprement
      // zone trop fine (largeur moyenne < 0,8 mm) : un remplissage y empilerait les points -> nœuds et casses
      if (((2 * a) / perimetre(ext)) * mm < 0.8) continue;
      const holes = trous.filter((t) => t.length >= 3 && aire(t) * mm * mm >= 2);
      els.push({ a, e: { type: "polygon", points: ext, color: hex, style: "fill", ...(holes.length ? { holes } : {}) } as Plan["elements"][number] });
    }
  });
  els.sort((p, q) => q.a - p.a);
  return { fabric: "#f3f2ee", elements: els.map((x) => x.e) } as Plan;
}

/** Image de contrôle : chaque groupe de couleur numéroté sur une bande, pour l'IA. */
export function palette(groupes: Groupe[]) {
  return groupes.map((g) => ({ i: g.index, couleur: g.hex, part: Math.round(g.part * 1000) / 10 }));
}
