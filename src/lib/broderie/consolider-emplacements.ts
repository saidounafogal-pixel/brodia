/**
 * Vérification mesurée du repérage de l'IA (27/12/2026).
 * L'IA donne des cadres ; la photo dit où est vraiment le fil. Deux corrections :
 *  1. un cadre est agrandi jusqu'au bout du fil qu'il touche (un motif n'est jamais tronqué) ;
 *  2. deux cadres dont le fil se rejoint sont la même broderie : ils sont fusionnés en une seule pièce
 *     (une encolure ne doit pas être découpée en bandes et panneau).
 * Les poches, les manches et le dos restent toujours à part : ce sont d'autres pièces de tissu.
 * Fonction pure (tableau RGBA), testable hors navigateur.
 */

export type Cadre = { nom: string; box: [number, number, number, number] }; // box_2d : y0, x0, y1, x1 sur 0..1000
const A_PART = new Set(["poche_poitrine", "poche_cote", "manche_gauche", "manche_droite", "dos"]);

function lab(r: number, g: number, b: number): [number, number, number] {
  const c = [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047, Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** Masque du fil (écart au tissu du bord), à une résolution réduite pour aller vite. */
function masqueFil(px: ArrayLike<number>, W: number, H: number, k: number) {
  const w = Math.max(1, Math.floor(W / k)), h = Math.max(1, Math.floor(H / k));
  const L = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (Math.min(H - 1, Math.floor((y + 0.5) * k)) * W + Math.min(W - 1, Math.floor((x + 0.5) * k))) * 4;
    const l = lab(px[i]!, px[i + 1]!, px[i + 2]!); L.set(l, (y * w + x) * 3);
  }
  const bord: number[][] = [];
  for (let x = 0; x < w; x++) { bord.push([...L.subarray(x * 3, x * 3 + 3)], [...L.subarray(((h - 1) * w + x) * 3, ((h - 1) * w + x) * 3 + 3)]); }
  for (let y = 0; y < h; y++) { bord.push([...L.subarray(y * w * 3, y * w * 3 + 3)], [...L.subarray((y * w + w - 1) * 3, (y * w + w - 1) * 3 + 3)]); }
  const med = (j: number) => bord.map((v) => v[j]!).sort((a, b) => a - b)[bord.length >> 1]!;
  const fond = [med(0), med(1), med(2)];
  const d = new Float32Array(w * h); const hist = new Float64Array(256);
  for (let i = 0; i < w * h; i++) { const v = Math.min(255, 2.2 * Math.hypot(L[i * 3]! - fond[0]!, L[i * 3 + 1]! - fond[1]!, L[i * 3 + 2]! - fond[2]!)); d[i] = v; hist[v | 0]! += 1; }
  // seuil d'Otsu
  let tot = 0, som = 0; for (let i = 0; i < 256; i++) { tot += hist[i]!; som += i * hist[i]!; }
  let wB = 0, sB = 0, best = 0, seuil = 60;
  for (let t = 0; t < 256; t++) { wB += hist[t]!; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]!; const v = wB * wF * (sB / wB - (som - sB) / wF) ** 2; if (v > best) { best = v; seuil = t; } }
  seuil = Math.max(35, seuil);
  const m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (d[i]! > seuil) m[i] = 1;
  return { m, w, h };
}

/** Composantes du fil, après avoir comblé les petits joints (perles, points de croix). */
function composantes(m: Uint8Array, w: number, h: number, r: number) {
  const dil = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) dil[yy * w + xx] = 1; }
  const lab = new Int32Array(w * h).fill(-1); const boites: { x0: number; y0: number; x1: number; y1: number; n: number }[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!dil[s] || lab[s]! >= 0) continue;
    const id = boites.length, pile = [s]; lab[s] = id; const b = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    while (pile.length) {
      const i = pile.pop()!, x = i % w, y = (i / w) | 0;
      if (m[i]) { b.n++; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const k = yy * w + xx; if (dil[k] && lab[k]! < 0) { lab[k] = id; pile.push(k); } }
    }
    boites.push(b);
  }
  return { lab, boites };
}

export function consoliderCadres(px: ArrayLike<number>, W: number, H: number, cadres: Cadre[]): Cadre[] {
  if (!cadres.length || W < 20 || H < 20) return cadres;
  const k = Math.max(1, Math.max(W, H) / 500);
  const { m, w, h } = masqueFil(px, W, H, k);
  const { lab, boites } = composantes(m, w, h, 2);
  const totalFil = m.reduce((s, v) => s + v, 0);
  // composantes significatives (pas le grain du tissu), jamais une nappe qui couvre presque toute la photo
  const utiles = (id: number) => { const b = boites[id]!; return b.n >= Math.max(15, 0.002 * totalFil) && (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) < 0.6 * w * h; };
  const enPx = (c: Cadre) => ({ x0: (c.box[1] / 1000) * w, y0: (c.box[0] / 1000) * h, x1: (c.box[3] / 1000) * w, y1: (c.box[2] / 1000) * h });
  const touches = cadres.map((c) => {
    const b = enPx(c), ids = new Set<number>();
    for (let y = Math.max(0, Math.floor(b.y0)); y < Math.min(h, Math.ceil(b.y1)); y++) for (let x = Math.max(0, Math.floor(b.x0)); x < Math.min(w, Math.ceil(b.x1)); x++) {
      const id = lab[y * w + x]!; if (id >= 0 && m[y * w + x] && utiles(id)) ids.add(id);
    }
    return ids;
  });
  // 1. fusion des cadres qui partagent du fil (sauf pièces à part)
  const parent = cadres.map((_, i) => i);
  const racine = (i: number): number => (parent[i] === i ? i : (parent[i] = racine(parent[i]!)));
  for (let i = 0; i < cadres.length; i++) for (let j = i + 1; j < cadres.length; j++) {
    if (A_PART.has(cadres[i]!.nom) || A_PART.has(cadres[j]!.nom)) continue;
    if ([...touches[i]!].some((id) => touches[j]!.has(id))) parent[racine(j)] = racine(i);
  }
  const groupes = new Map<number, number[]>();
  cadres.forEach((_, i) => { const r = racine(i); groupes.set(r, [...(groupes.get(r) ?? []), i]); });
  const ORDRE = ["devant", "poitrine", "col", "devant_gauche", "devant_droit", "autre"];
  const out: Cadre[] = [];
  for (const membres of groupes.values()) {
    let y0 = 1000, x0 = 1000, y1 = 0, x1 = 0; const ids = new Set<number>();
    for (const i of membres) { const b = cadres[i]!.box; y0 = Math.min(y0, b[0]); x0 = Math.min(x0, b[1]); y1 = Math.max(y1, b[2]); x1 = Math.max(x1, b[3]); for (const id of touches[i]!) ids.add(id); }
    // 2. agrandi jusqu'au bout du fil touché (limité : jamais plus de 4 fois la surface proposée par l'IA)
    let ey0 = y0, ex0 = x0, ey1 = y1, ex1 = x1;
    for (const id of ids) { const b = boites[id]!; ey0 = Math.min(ey0, (b.y0 / h) * 1000); ex0 = Math.min(ex0, (b.x0 / w) * 1000); ey1 = Math.max(ey1, ((b.y1 + 1) / h) * 1000); ex1 = Math.max(ex1, ((b.x1 + 1) / w) * 1000); }
    if ((ey1 - ey0) * (ex1 - ex0) > 4 * Math.max(1, (y1 - y0) * (x1 - x0))) { ey0 = y0; ex0 = x0; ey1 = y1; ex1 = x1; }
    const noms = membres.map((i) => cadres[i]!.nom);
    const nom = membres.length === 1 ? noms[0]! : (ORDRE.find((n) => noms.includes(n)) ?? noms[0]!);
    out.push({ nom: membres.length > 1 && (noms.includes("devant_gauche") || noms.includes("devant_droit")) ? "devant" : nom, box: [ey0, ex0, ey1, ex1] });
  }
  return out;
}

/** Sans repérage par l'IA (service indisponible) : cadre englobant tout le fil significatif de la photo. */
export function cadreDuFil(px: ArrayLike<number>, W: number, H: number): Cadre["box"] | null {
  if (W < 20 || H < 20) return null;
  const k = Math.max(1, Math.max(W, H) / 500);
  const { m, w, h } = masqueFil(px, W, H, k);
  const { boites } = composantes(m, w, h, 2);
  const total = m.reduce((s, v) => s + v, 0);
  let y0 = h, x0 = w, y1 = -1, x1 = -1;
  for (const b of boites) {
    if (b.n < Math.max(15, 0.01 * total) || (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) >= 0.6 * w * h) continue;
    y0 = Math.min(y0, b.y0); x0 = Math.min(x0, b.x0); y1 = Math.max(y1, b.y1); x1 = Math.max(x1, b.x1);
  }
  if (y1 < 0) return null;
  return [(y0 / h) * 1000, (x0 / w) * 1000, ((y1 + 1) / h) * 1000, ((x1 + 1) / w) * 1000];
}
