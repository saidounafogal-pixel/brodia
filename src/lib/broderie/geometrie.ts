// Numérisation géométrique, comme Claude le fait à la main sur les broderies modernes (disques, arcs, traits) :
// 1. Claude décrit chaque forme (type, couleur, position approximative, ordre de superposition) ;
// 2. le logiciel AJUSTE chaque forme sur les pixels de la photo (centre, rayon, extrémités, épaisseur) ;
// 3. le logiciel dessine le motif parfait (cercles ronds, traits droits) en haute définition ;
// 4. ce dessin net passe au tracé habituel (mode net), après validation du client.
import { rgb2lab, type Img } from "./tracer";
import { lisser, type Plan } from "./plan";

type Pt = [number, number];
export type Forme =
  | { type: "disque"; c: Pt; r: number; couleur: string; garder?: [number, number, number, number] }
  | { type: "arc"; c: Pt; r: number; de: number; a: number; couleur: string; epaisseur: number }
  | { type: "trait"; de: Pt; a: Pt; couleur: string; epaisseur: number }
  | { type: "rectangle"; box: [number, number, number, number]; couleur: string; moins?: { c: Pt; r: number }[] }
  | { type: "polygone"; points: Pt[]; couleur: string; lisse?: boolean }
  | { type: "courbe"; points: Pt[]; couleur: string; epaisseur: number; lisse?: boolean; fermee?: boolean }
  // motif fin répété : dessiné UNE fois, au propre, dans un repère local (centre 0,0 ; rayon 100), avec sa symétrie
  | { type: "motif"; nom: string; formes: Forme[]; symetrie?: number; miroir?: boolean }
  // pose d'un motif : centre, rayon (en pixels de la photo) et rotation (degrés)
  | { type: "pose"; motif: string; c: Pt; r: number; angle?: number }
  // damier (galons en points de croix) : cases alternées, la case en haut à gauche est pleine
  | { type: "damier"; box: [number, number, number, number]; cellule: number; couleur: string };

const HEX = /^#[0-9a-f]{6}$/i;
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const pt = (v: unknown): v is Pt => Array.isArray(v) && v.length === 2 && num(v[0]) && num(v[1]);

/** Lit la liste de formes renvoyée par Claude (tolérante, bornée). */
export function lireFormes(x: unknown): Forme[] {
  if (!Array.isArray(x)) return [];
  const out: Forme[] = [];
  for (const f of x.slice(0, 300) as Record<string, unknown>[]) {
    if (!f || typeof f !== "object") continue;
    if (f["type"] === "motif" && typeof f["nom"] === "string" && Array.isArray(f["formes"])) {
      const sy = Number(f["symetrie"]);
      out.push({ type: "motif", nom: f["nom"] as string, formes: lireFormes(f["formes"]).filter((g) => g.type !== "motif" && g.type !== "pose"), ...(Number.isInteger(sy) && sy >= 2 && sy <= 12 ? { symetrie: sy } : {}), ...(f["miroir"] === true ? { miroir: true } : {}) });
      continue;
    }
    if (f["type"] === "pose" && typeof f["motif"] === "string" && pt(f["c"]) && num(f["r"]) && (f["r"] as number) > 0) {
      out.push({ type: "pose", motif: f["motif"] as string, c: f["c"], r: f["r"] as number, ...(num(f["angle"]) ? { angle: f["angle"] as number } : {}) });
      continue;
    }
    if (!HEX.test(String(f["couleur"] ?? ""))) continue;
    const couleur = String(f["couleur"]).toLowerCase();
    const t = f["type"];
    if (t === "disque" && pt(f["c"]) && num(f["r"]) && (f["r"] as number) > 0) {
      const g = f["garder"];
      out.push({ type: "disque", c: f["c"], r: f["r"] as number, couleur, ...(Array.isArray(g) && g.length === 4 && g.every((v) => v === null || num(v)) ? { garder: g.map((v, i) => (v === null ? (i < 2 ? -1e9 : 1e9) : v)) as [number, number, number, number] } : {}) });
    } else if (t === "arc" && pt(f["c"]) && num(f["r"]) && num(f["de"]) && num(f["a"])) {
      out.push({ type: "arc", c: f["c"], r: f["r"] as number, de: f["de"] as number, a: f["a"] as number, couleur, epaisseur: num(f["epaisseur"]) ? (f["epaisseur"] as number) : 2 });
    } else if (t === "trait" && pt(f["de"]) && pt(f["a"])) {
      out.push({ type: "trait", de: f["de"], a: f["a"], couleur, epaisseur: num(f["epaisseur"]) ? (f["epaisseur"] as number) : 2 });
    } else if (t === "rectangle" && Array.isArray(f["box"]) && (f["box"] as unknown[]).length === 4 && (f["box"] as unknown[]).every(num)) {
      const moins = Array.isArray(f["moins"]) ? (f["moins"] as Record<string, unknown>[]).filter((m) => m && pt(m["c"]) && num(m["r"])).map((m) => ({ c: m["c"] as Pt, r: m["r"] as number })) : [];
      out.push({ type: "rectangle", box: f["box"] as [number, number, number, number], couleur, ...(moins.length ? { moins } : {}) });
    } else if (t === "polygone" && Array.isArray(f["points"]) && (f["points"] as unknown[]).length >= 3 && (f["points"] as unknown[]).every(pt)) {
      out.push({ type: "polygone", points: f["points"] as Pt[], couleur, ...(f["lisse"] === true ? { lisse: true } : {}) });
    } else if (t === "courbe" && Array.isArray(f["points"]) && (f["points"] as unknown[]).length >= 2 && (f["points"] as unknown[]).every(pt)) {
      out.push({ type: "courbe", points: f["points"] as Pt[], couleur, epaisseur: num(f["epaisseur"]) ? (f["epaisseur"] as number) : 2, ...(f["lisse"] === true ? { lisse: true } : {}), ...(f["fermee"] === true ? { fermee: true } : {}) });
    } else if (t === "damier" && Array.isArray(f["box"]) && (f["box"] as unknown[]).length === 4 && (f["box"] as unknown[]).every(num) && num(f["cellule"]) && (f["cellule"] as number) > 0) {
      out.push({ type: "damier", box: f["box"] as [number, number, number, number], cellule: f["cellule"] as number, couleur });
    }
  }
  return out;
}

// ---------- ajustement sur les pixels ----------

type Photo = { W: number; H: number; lab: Float32Array };
function photoLab(img: Img): Photo {
  const W = img.width, H = img.height, lab = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) { const l = rgb2lab(img.data[i * 4]!, img.data[i * 4 + 1]!, img.data[i * 4 + 2]!); lab[i * 3] = l[0]; lab[i * 3 + 1] = l[1]; lab[i * 3 + 2] = l[2]; }
  return { W, H, lab };
}
function labAt(p: Photo, x: number, y: number): [number, number, number] | null {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= p.W || yi >= p.H) return null;
  const o = (yi * p.W + xi) * 3;
  return [p.lab[o]!, p.lab[o + 1]!, p.lab[o + 2]!];
}
const labHex = (h: string) => rgb2lab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));
/** La couleur mesurée sur la photo doit ressembler à celle annoncée par Claude, sinon on mesure autre chose. */
const coherent = (C: number[] | null, hex: string): C is number[] => !!C && dE(C, labHex(hex)) < 40;
const dE = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
function mediane(v: number[]) { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : 0; }
function couleurMediane(p: Photo, pts: Pt[]): [number, number, number] | null {
  const L: number[] = [], A: number[] = [], B: number[] = [];
  for (const [x, y] of pts) { const l = labAt(p, x, y); if (l) { L.push(l[0]); A.push(l[1]); B.push(l[2]); } }
  return L.length ? [mediane(L), mediane(A), mediane(B)] : null;
}

/** Cercle passant au mieux par des points (Kasa), avec retrait des points aberrants. */
function cercle(pts: Pt[]): { c: Pt; r: number } | null {
  let P = pts;
  let res: { c: Pt; r: number } | null = null;
  for (let it = 0; it < 3 && P.length >= 6; it++) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, sz = 0;
    const n = P.length;
    for (const [x, y] of P) { const z = x * x + y * y; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; sz += z; }
    // résout [sxx sxy sx; sxy syy sy; sx sy n] [a b c] = [sxz syz sz]  (x²+y² = a x + b y + c)
    const M = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]], v = [sxz, syz, sz];
    const det = (m: number[][]) => m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) - m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) + m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!);
    const D = det(M);
    if (Math.abs(D) < 1e-9) return res;
    const col = (k: number) => M.map((row, i) => row.map((x, j) => (j === k ? v[i]! : x)));
    const a = det(col(0)) / D, b = det(col(1)) / D, c = det(col(2)) / D;
    const cx = a / 2, cy = b / 2, r = Math.sqrt(Math.max(0, c + cx * cx + cy * cy));
    res = { c: [cx, cy], r };
    const ecarts = P.map(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - r));
    const lim = Math.max(1.2, mediane(ecarts) * 2.5);
    const Q = P.filter((_, i) => ecarts[i]! <= lim);
    if (Q.length === P.length) break;
    P = Q;
  }
  return res;
}

const SEUIL = 20; // ΔE : au-delà, ce n'est plus la couleur de la forme
const enAngle = (de: number, a: number, t: number) => ((t - de + 720) % 360) <= ((a - de + 720) % 360);

function ajusterDisque(p: Photo, f: Extract<Forme, { type: "disque" }>): Forme {
  const coeur: Pt[] = [];
  for (let k = 0; k < 40; k++) { const t = (k / 40) * 2 * Math.PI, q = 0.5 * f.r * ((k % 4) + 1) / 4; coeur.push([f.c[0] + Math.cos(t) * q, f.c[1] + Math.sin(t) * q]); }
  const g = f.garder;
  const dansG = (x: number, y: number) => !g || (x >= g[0] && y >= g[1] && x <= g[2] && y <= g[3]);
  const C = couleurMediane(p, coeur.filter(([x, y]) => dansG(x, y)));
  if (!coherent(C, f.couleur)) return f;
  const bord: Pt[] = [];
  for (let k = 0; k < 120; k++) {
    const t = (k / 120) * 2 * Math.PI, ux = Math.cos(t), uy = Math.sin(t);
    let dernier = -1;
    for (let s = f.r * 0.6; s <= f.r * 1.35; s += 0.5) {
      const x = f.c[0] + ux * s, y = f.c[1] + uy * s;
      const l = labAt(p, x, y);
      if (!l) break;
      if (dE(l, C) < SEUIL) dernier = s; else if (dernier > 0 && s - dernier > 1.5) break;
    }
    if (dernier < f.r * 0.75 || dernier > f.r * 1.3) continue;
    const x = f.c[0] + ux * dernier, y = f.c[1] + uy * dernier;
    // bord coupé par le cadre « garder » : ce n'est pas le cercle
    if (g && (Math.abs(x - g[0]) < 2 || Math.abs(x - g[2]) < 2 || Math.abs(y - g[1]) < 2 || Math.abs(y - g[3]) < 2 || !dansG(x, y))) continue;
    bord.push([x, y]);
  }
  if (bord.length < 16) return f;
  const c = cercle(bord);
  if (!c || Math.abs(c.r - f.r) > f.r * 0.25 || Math.hypot(c.c[0] - f.c[0], c.c[1] - f.c[1]) > f.r * 0.3) return f;
  return { ...f, c: c.c, r: c.r };
}

/** Centre d'une bande de couleur C le long d'un profil (pas de 0,5 px) : centre et largeur du passage le plus proche de 0. */
function profil(p: Photo, x0: number, y0: number, nx: number, ny: number, demi: number, C: number[]) {
  let best: { m: number; w: number } | null = null;
  let deb: number | null = null;
  for (let s = -demi; s <= demi + 0.5; s += 0.5) {
    const l = s <= demi ? labAt(p, x0 + nx * s, y0 + ny * s) : null;
    const ok = !!l && dE(l, C) < SEUIL;
    if (ok && deb === null) deb = s;
    if ((!ok || s > demi) && deb !== null) {
      const fin = s - 0.5, m = (deb + fin) / 2, w = fin - deb + 1;
      if (!best || Math.abs(m) < Math.abs(best.m)) best = { m, w };
      deb = null;
    }
  }
  return best;
}

function ajusterTrait(p: Photo, f: Extract<Forme, { type: "trait" }>): Forme {
  const L = Math.hypot(f.a[0] - f.de[0], f.a[1] - f.de[1]);
  if (L < 3) return f;
  const ux = (f.a[0] - f.de[0]) / L, uy = (f.a[1] - f.de[1]) / L, nx = -uy, ny = ux;
  const echant: Pt[] = [];
  for (let s = L * 0.1; s <= L * 0.9; s += Math.max(1, L / 60)) echant.push([f.de[0] + ux * s, f.de[1] + uy * s]);
  const C = couleurMediane(p, echant);
  if (!coherent(C, f.couleur)) return f;
  const demi = Math.max(4, f.epaisseur * 2);
  const centres: Pt[] = [], largeurs: number[] = [];
  for (const [x, y] of echant) {
    const r = profil(p, x, y, nx, ny, demi, C);
    if (r && r.w <= demi * 1.5) { centres.push([x + nx * r.m, y + ny * r.m]); largeurs.push(r.w); }
  }
  if (centres.length < 5) return f;
  // droite des moindres carrés (axe principal), points aberrants retirés
  let P = centres;
  let cx = 0, cy = 0, dx = ux, dy = uy;
  for (let it = 0; it < 2; it++) {
    cx = P.reduce((s, q) => s + q[0], 0) / P.length; cy = P.reduce((s, q) => s + q[1], 0) / P.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of P) { sxx += (x - cx) ** 2; syy += (y - cy) ** 2; sxy += (x - cx) * (y - cy); }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    dx = Math.cos(th); dy = Math.sin(th);
    if (dx * ux + dy * uy < 0) { dx = -dx; dy = -dy; }
    const e = P.map(([x, y]) => Math.abs((x - cx) * -dy + (y - cy) * dx));
    const lim = Math.max(0.8, mediane(e) * 3);
    P = P.filter((_, i) => e[i]! <= lim);
    if (P.length < 5) return f;
  }
  // extrémités : on suit le trait tant que la couleur est là (au-delà ou en deçà de ce qu'a donné Claude)
  const surTrait = (s: number) => { const l = labAt(p, cx + dx * s, cy + dy * s); return !!l && dE(l, C) < SEUIL; };
  const proj = (q: Pt) => (q[0] - cx) * dx + (q[1] - cy) * dy;
  const bout = (s0: number, sens: number) => {
    let s = s0, manque = 0, dernier = s0;
    // on recule d'abord si Claude a dépassé
    while (!surTrait(s) && Math.abs(s - s0) < L * 0.2) s -= sens;
    dernier = s;
    for (let k = 0; k < L * 0.3 + 10; k++) { s += sens * 0.5; if (surTrait(s)) { dernier = s; manque = 0; } else if (++manque > 4) break; }
    return dernier;
  };
  // garde-fou : l'ajustement ne doit ni pivoter le trait (> 3°) ni le déplacer de plus de 2 épaisseurs
  // (un trait sombre sur une surface sombre attire le profil vers la surface)
  const pivot = Math.acos(Math.min(1, Math.abs(dx * ux + dy * uy))) * 180 / Math.PI;
  const decal = Math.abs((cx - f.de[0]) * -uy + (cy - f.de[1]) * ux);
  if (pivot > 3 || decal > Math.max(3, f.epaisseur * 2)) return f;
  const s0 = bout(proj(f.de), -1), s1 = bout(proj(f.a), 1);
  const ep = Math.min(Math.max(1, mediane(largeurs)), Math.max(3, f.epaisseur * 1.6));
  return { ...f, de: [cx + dx * s0, cy + dy * s0], a: [cx + dx * s1, cy + dy * s1], epaisseur: ep };
}

function ajusterArc(p: Photo, f: Extract<Forme, { type: "arc" }>): Forme {
  const ouv = ((f.a - f.de + 720) % 360) || 360;
  const angles: number[] = [];
  for (let k = 0; k <= 60; k++) angles.push(f.de + (ouv * (0.08 + 0.84 * k / 60)));
  const C = couleurMediane(p, angles.map((t) => [f.c[0] + Math.cos(t * Math.PI / 180) * f.r, f.c[1] + Math.sin(t * Math.PI / 180) * f.r]));
  if (!coherent(C, f.couleur)) return f;
  const demi = Math.max(4, f.epaisseur * 2, f.r * 0.08);
  const pts: Pt[] = [], largeurs: number[] = [];
  for (const t of angles) {
    const ux = Math.cos(t * Math.PI / 180), uy = Math.sin(t * Math.PI / 180);
    const r = profil(p, f.c[0] + ux * f.r, f.c[1] + uy * f.r, ux, uy, demi, C);
    if (r && r.w <= demi * 1.5) { pts.push([f.c[0] + ux * (f.r + r.m), f.c[1] + uy * (f.r + r.m)]); largeurs.push(r.w); }
  }
  if (pts.length < 12) return f;
  const c = cercle(pts);
  if (!c || Math.abs(c.r - f.r) > f.r * 0.15 || Math.hypot(c.c[0] - f.c[0], c.c[1] - f.c[1]) > f.r * 0.15) return f;
  // bornes de l'arc : on suit le fil le long du cercle ajusté
  const sur = (t: number) => { const l = labAt(p, c.c[0] + Math.cos(t * Math.PI / 180) * c.r, c.c[1] + Math.sin(t * Math.PI / 180) * c.r); return !!l && dE(l, C) < SEUIL; };
  const pas = Math.max(0.2, 57 / c.r * 0.5);
  const bout = (t0: number, sens: number) => {
    let t = t0, dernier = t0, manque = 0;
    while (!sur(t) && Math.abs(t - t0) < ouv * 0.2) t -= sens * pas;
    dernier = t;
    for (let k = 0; k < 400; k++) { t += sens * pas; if (sur(t)) { dernier = t; manque = 0; } else if (++manque > 5) break; if (Math.abs(t - t0) > 20) break; }
    return dernier;
  };
  const de = bout(f.de, -1), a = bout(f.a, 1);
  return { ...f, c: c.c, r: c.r, de: ((de % 360) + 360) % 360, a: ((a % 360) + 360) % 360, epaisseur: Math.min(Math.max(1, mediane(largeurs)), Math.max(3, f.epaisseur * 1.6)) };
}

/** Ajuste toutes les formes de Claude sur les pixels de la photo. */
export function ajuster(img: Img, formes: Forme[]): Forme[] {
  const p = photoLab(img);
  return formes.map((f) => {
    try {
      if (f.type === "disque") return ajusterDisque(p, f);
      if (f.type === "trait") return ajusterTrait(p, f);
      if (f.type === "arc") return ajusterArc(p, f);
    } catch { /* forme laissée telle quelle */ }
    return f;
  });
}

// ---------- dessin parfait ----------

function dansPoly(x: number, y: number, P: Pt[]) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i]!, [xj, yj] = P[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function cadreForme(f: Forme): [number, number, number, number] {
  if (f.type === "disque") return [f.c[0] - f.r, f.c[1] - f.r, f.c[0] + f.r, f.c[1] + f.r];
  if (f.type === "arc") return [f.c[0] - f.r - f.epaisseur, f.c[1] - f.r - f.epaisseur, f.c[0] + f.r + f.epaisseur, f.c[1] + f.r + f.epaisseur];
  if (f.type === "trait") return [Math.min(f.de[0], f.a[0]) - f.epaisseur, Math.min(f.de[1], f.a[1]) - f.epaisseur, Math.max(f.de[0], f.a[0]) + f.epaisseur, Math.max(f.de[1], f.a[1]) + f.epaisseur];
  if (f.type === "rectangle") return f.box;
  if (f.type === "damier") return f.box;
  if (f.type === "polygone" || f.type === "courbe") {
    const e = f.type === "courbe" ? f.epaisseur : 0;
    const xs = f.points.map((q) => q[0]), ys = f.points.map((q) => q[1]);
    return [Math.min(...xs) - e, Math.min(...ys) - e, Math.max(...xs) + e, Math.max(...ys) + e];
  }
  if (f.type === "pose") return [f.c[0] - f.r, f.c[1] - f.r, f.c[0] + f.r, f.c[1] + f.r];
  return [Infinity, Infinity, -Infinity, -Infinity];
}

function dedans(f: Forme, x: number, y: number): boolean {
  switch (f.type) {
    case "disque": {
      const g = f.garder;
      if (g && (x < g[0] || y < g[1] || x > g[2] || y > g[3])) return false;
      return (x - f.c[0]) ** 2 + (y - f.c[1]) ** 2 <= f.r * f.r;
    }
    case "arc": {
      const d = Math.hypot(x - f.c[0], y - f.c[1]);
      if (Math.abs(d - f.r) > f.epaisseur / 2) return false;
      return enAngle(f.de, f.a, (Math.atan2(y - f.c[1], x - f.c[0]) * 180) / Math.PI);
    }
    case "trait": {
      const vx = f.a[0] - f.de[0], vy = f.a[1] - f.de[1], L2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - f.de[0]) * vx + (y - f.de[1]) * vy) / L2));
      return Math.hypot(x - f.de[0] - vx * t, y - f.de[1] - vy * t) <= f.epaisseur / 2;
    }
    case "rectangle": {
      const [x0, y0, x1, y1] = f.box;
      if (x < x0 || y < y0 || x > x1 || y > y1) return false;
      return !(f.moins ?? []).some((m) => (x - m.c[0]) ** 2 + (y - m.c[1]) ** 2 < m.r * m.r);
    }
    case "polygone": return dansPoly(x, y, f.points);
    case "courbe": {
      for (let i = 1; i < f.points.length; i++) {
        const p = f.points[i - 1]!, q = f.points[i]!, vx = q[0] - p[0], vy = q[1] - p[1], L2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((x - p[0]) * vx + (y - p[1]) * vy) / L2));
        if (Math.hypot(x - p[0] - vx * t, y - p[1] - vy * t) <= f.epaisseur / 2) return true;
      }
      return false;
    }
    default: return false;
  }
}

/** Dessin parfait des formes (dans l'ordre : la dernière est au-dessus), fond uni, k pixels par pixel d'origine.
 *  Les traits sont élargis au minimum brodable (minPx, en pixels d'origine). */
export function dessiner(formes: Forme[], W: number, H: number, k: number, fond = "#efece6", minPx = 0): Img {
  const w = Math.round(W * k), h = Math.round(H * k);
  const data = new Uint8ClampedArray(w * h * 4);
  const rgb = (hx: string) => [parseInt(hx.slice(1, 3), 16), parseInt(hx.slice(3, 5), 16), parseInt(hx.slice(5, 7), 16)];
  const F = rgb(fond);
  for (let i = 0; i < w * h; i++) { data[i * 4] = F[0]!; data[i * 4 + 1] = F[1]!; data[i * 4 + 2] = F[2]!; data[i * 4 + 3] = 255; }
  for (const f0 of formes) {
    if (!("couleur" in f0)) continue;
    const f = (f0.type === "trait" || f0.type === "arc" || f0.type === "courbe") && f0.epaisseur < minPx ? { ...f0, epaisseur: minPx } : f0;
    const [x0, y0, x1, y1] = cadreForme(f);
    const c = rgb((f as { couleur: string }).couleur);
    const X0 = Math.max(0, Math.floor(x0 * k)), Y0 = Math.max(0, Math.floor(y0 * k)), X1 = Math.min(w - 1, Math.ceil(x1 * k)), Y1 = Math.min(h - 1, Math.ceil(y1 * k));
    for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
      if (!dedans(f, (X + 0.5) / k, (Y + 0.5) / k)) continue;
      const o = (Y * w + X) * 4; data[o] = c[0]!; data[o + 1] = c[1]!; data[o + 2] = c[2]!;
    }
  }
  return { data, width: w, height: h };
}

/** Cadre englobant de toutes les formes (pixels d'origine). */
export function cadreFormes(formes: Forme[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of formes) { const b = cadreForme(f); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
  return [x0, y0, x1, y1];
}

/** Traits et arcs posés directement en vecteurs (continus, épaisseur maîtrisée), sans passer par le tracé des pixels.
 *  Coordonnées du dessin à l'échelle k ; mmPx = millimètres par pixel du dessin. */
export function traitsEnVecteurs(formes: Forme[], k: number, mmPx: number): Plan["elements"] {
  const out: Plan["elements"] = [];
  // filets (< 2,5 mm mesurés : le flou de la photo épaissit les traits, un filet brodé est fin) : point triple (bean), fin et bien visible ; au-delà : satin à la largeur mesurée
  const largeur = (e: number) => { const mm = e * k * mmPx; void mm; return 0.7 / mmPx; };
  for (const f of formes) {
    if (f.type === "trait") {
      out.push({ type: "polyline", points: [[f.de[0] * k, f.de[1] * k], [f.a[0] * k, f.a[1] * k]], color: f.couleur, width: largeur(f.epaisseur) });
    } else if (f.type === "arc") {
      const ouv = ((f.a - f.de + 720) % 360) || 360;
      const L = (ouv * Math.PI / 180) * f.r * k * mmPx; // mm
      const n = Math.max(4, Math.ceil(L / 1.2));
      const pts: [number, number][] = [];
      for (let i = 0; i <= n; i++) { const t = ((f.de + (ouv * i) / n) * Math.PI) / 180; pts.push([(f.c[0] + Math.cos(t) * f.r) * k, (f.c[1] + Math.sin(t) * f.r) * k]); }
      out.push({ type: "polyline", points: pts, color: f.couleur, width: largeur(f.epaisseur) });
    } else if (f.type === "courbe") {
      // courbes des motifs fins (volutes, rinceaux) : épaisseur DESSINÉE (pas mesurée sur le flou) ; < 1 mm point triple, sinon satin
      const mm = f.epaisseur * k * mmPx;
      const pts = (f.fermee ? [...f.points, f.points[0]!] : f.points).map(([x, y]) => [x * k, y * k] as [number, number]);
      out.push({ type: "polyline", points: pts, color: f.couleur, width: (mm < 1 ? 0.7 : Math.min(4, mm)) / mmPx });
    }
  }
  return out;
}

/** Surfaces seules (disques, rectangles, polygones) : ce sont elles que le tracé découpe proprement. */
export const surfaces = (formes: Forme[]) => formes.filter((f) => f.type !== "trait" && f.type !== "arc" && f.type !== "courbe");

/** Déplie les motifs répétés et les damiers en formes simples (copies EXACTES du motif dessiné une fois). */
export function deplier(formes: Forme[]): Forme[] {
  const motifs = new Map<string, Extract<Forme, { type: "motif" }>>();
  for (const f of formes) if (f.type === "motif") motifs.set(f.nom, f);
  const out: Forme[] = [];
  for (const f of formes) {
    if (f.type === "motif") continue;
    if (f.type === "damier") {
      const [x0, y0, x1, y1] = f.box, c = f.cellule;
      for (let j = 0; y0 + j * c < y1 - 0.01; j++) for (let i = 0; x0 + i * c < x1 - 0.01; i++)
        // cases légèrement débordantes : les coins se touchent, le damier devient UNE zone (l'aiguille passe de case en case sans coupe)
        if ((i + j) % 2 === 0) { const e = c * 0.08; out.push({ type: "rectangle", box: [x0 + i * c - e, y0 + j * c - e, Math.min(x1, x0 + (i + 1) * c) + e, Math.min(y1, y0 + (j + 1) * c) + e], couleur: f.couleur }); }
      continue;
    }
    if (f.type !== "pose") { out.push(lisserForme(f)); continue; }
    const m = motifs.get(f.motif);
    if (!m) continue;
    const base: Forme[] = [...m.formes];
    if (m.miroir) for (const g of m.formes) base.push(transformer(g, (p) => [-p[0], p[1]], -1, 1));
    const n = m.symetrie ?? 1;
    for (let k = 0; k < n; k++) {
      const a = ((f.angle ?? 0) + (360 * k) / n) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), sc = f.r / 100;
      const T = (p: Pt): Pt => [f.c[0] + (p[0] * ca - p[1] * sa) * sc, f.c[1] + (p[0] * sa + p[1] * ca) * sc];
      for (const g of base) out.push(lisserForme(transformer(g, T, 1, sc, (a * 180) / Math.PI)));
    }
  }
  return out;
}

function lisserForme(f: Forme): Forme {
  if (f.type === "polygone" && f.lisse) return { type: "polygone", points: lisser(f.points, true, 3) as Pt[], couleur: f.couleur };
  if (f.type === "courbe" && f.lisse) return { ...f, points: lisser(f.fermee ? [...f.points, f.points[0]!] : f.points, !!f.fermee, 3) as Pt[], lisse: false };
  return f;
}

/** Applique une transformation (rotation + échelle, ou miroir sx = -1) à une forme simple. */
function transformer(f: Forme, T: (p: Pt) => Pt, sx: number, sc: number, rot = 0): Forme {
  switch (f.type) {
    case "disque": return { type: "disque", c: T(f.c), r: f.r * sc, couleur: f.couleur };
    case "arc": {
      // miroir : l'angle t devient 180 - t et le sens s'inverse
      const de = sx < 0 ? 180 - f.a : f.de + rot, a = sx < 0 ? 180 - f.de : f.a + rot;
      return { ...f, c: T(f.c), r: f.r * sc, de: ((de % 360) + 360) % 360, a: ((a % 360) + 360) % 360, epaisseur: f.epaisseur * sc };
    }
    case "trait": return { ...f, de: T(f.de), a: T(f.a), epaisseur: f.epaisseur * sc };
    case "rectangle": { const [x0, y0, x1, y1] = f.box; return { type: "polygone", points: [T([x0, y0]), T([x1, y0]), T([x1, y1]), T([x0, y1])], couleur: f.couleur }; }
    case "polygone": return { ...f, points: f.points.map(T) };
    case "courbe": return { ...f, points: f.points.map(T), epaisseur: f.epaisseur * sc };
    default: return f;
  }
}
