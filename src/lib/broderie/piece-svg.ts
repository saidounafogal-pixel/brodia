/** Conversion d'un dessin vectoriel SVG (pièce de bibliothèque) en plan de broderie BrodIA.
 *  Formes pleines uniquement : chaque forme colorée devient une zone brodée (remplissage), ses trous sont gardés.
 *  Le fond (rectangle ou forme blanche couvrant la page) est retiré. Aucune dépendance au navigateur. */
import svgpath from "svgpath";
import polygonClipping, { type MultiPolygon, type Polygon } from "polygon-clipping";
import type { Pt } from "./geom";
import type { El, Plan } from "./plan";

type Etat = { fill: string | null; rule: "nonzero" | "evenodd"; transform: string };
type Forme = { couleur: string; anneaux: Pt[][]; regle: "nonzero" | "evenodd" };

const attrs = (s: string): Record<string, string> => {
  const r: Record<string, string> = {};
  for (const m of s.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) r[m[1]!] = m[3] ?? m[4] ?? "";
  const style = r["style"];
  if (style) for (const d of style.split(";")) { const [k, v] = d.split(":").map((x) => x?.trim()); if (k && v) r[k] = v; }
  return r;
};

function couleur(v: string | undefined, herite: string | null): string | null {
  if (v === undefined || v === "inherit") return herite;
  const c = v.trim().toLowerCase();
  if (c === "none" || c === "transparent") return null;
  if (/^#[0-9a-f]{6}$/.test(c)) return c;
  if (/^#[0-9a-f]{3}$/.test(c)) return "#" + c.slice(1).split("").map((x) => x + x).join("");
  const nommees: Record<string, string> = { white: "#ffffff", black: "#000000", gold: "#ffd700", red: "#ff0000", green: "#008000", blue: "#0000ff", silver: "#c0c0c0", gray: "#808080", grey: "#808080" };
  if (nommees[c]) return nommees[c]!;
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(c);
  if (rgb) return "#" + [rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("");
  return herite ?? "#000000";
}

/** Contour d'une primitive SVG en chemin « d ». */
function cheminPrimitive(tag: string, a: Record<string, string>): string | null {
  const n = (k: string, d = 0) => { const v = parseFloat(a[k] ?? ""); return Number.isFinite(v) ? v : d; };
  if (tag === "path") return a["d"] ?? null;
  if (tag === "circle" || tag === "ellipse") {
    const cx = n("cx"), cy = n("cy"), rx = tag === "circle" ? n("r") : n("rx"), ry = tag === "circle" ? n("r") : n("ry");
    if (rx <= 0 || ry <= 0) return null;
    return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
  }
  if (tag === "rect") {
    const x = n("x"), y = n("y"), w = n("width"), h = n("height");
    if (w <= 0 || h <= 0) return null;
    const rx = Math.min(w / 2, n("rx", n("ry"))), ry = Math.min(h / 2, n("ry", rx));
    if (rx > 0) return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  }
  if (tag === "polygon" || tag === "polyline") {
    const v = (a["points"] ?? "").trim().split(/[\s,]+/).map(Number);
    if (v.length < 6 || v.some((x) => !Number.isFinite(x))) return null;
    return "M" + v.join(" ") + "Z";
  }
  return null;
}

/** Chemin (déjà transformé) → anneaux de points, courbes découpées finement (pas ≈ 1 % de la page). */
function anneaux(d: string, transform: string, pas: number): Pt[][] {
  const p = svgpath(d).transform(transform).abs().unshort().unarc();
  const out: Pt[][] = [];
  let cur: Pt[] = [], x = 0, y = 0, sx = 0, sy = 0;
  const fin = () => { if (cur.length > 2) out.push(cur); cur = []; };
  const ajout = (q: Pt) => { const l = cur.at(-1); if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-6) cur.push(q); };
  p.iterate((s: (string | number)[]) => {
    const c = s[0] as string, v = s.slice(1) as number[];
    if (c === "M") { fin(); x = sx = v[0]!; y = sy = v[1]!; ajout([x, y]); }
    else if (c === "L") { x = v[0]!; y = v[1]!; ajout([x, y]); }
    else if (c === "H") { x = v[0]!; ajout([x, y]); }
    else if (c === "V") { y = v[0]!; ajout([x, y]); }
    else if (c === "C" || c === "Q") {
      const pts: Pt[] = c === "C" ? [[x, y], [v[0]!, v[1]!], [v[2]!, v[3]!], [v[4]!, v[5]!]] : [[x, y], [v[0]!, v[1]!], [v[2]!, v[3]!]];
      let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      const k = Math.max(2, Math.ceil(L / pas));
      for (let i = 1; i <= k; i++) {
        const t = i / k, u = 1 - t;
        ajout(c === "C"
          ? [u * u * u * pts[0]![0] + 3 * u * u * t * pts[1]![0] + 3 * u * t * t * pts[2]![0] + t * t * t * pts[3]![0], u * u * u * pts[0]![1] + 3 * u * u * t * pts[1]![1] + 3 * u * t * t * pts[2]![1] + t * t * t * pts[3]![1]]
          : [u * u * pts[0]![0] + 2 * u * t * pts[1]![0] + t * t * pts[2]![0], u * u * pts[0]![1] + 2 * u * t * pts[1]![1] + t * t * pts[2]![1]]);
      }
      x = pts.at(-1)![0]; y = pts.at(-1)![1];
    } else if (c === "Z" || c === "z") { x = sx; y = sy; fin(); }
  });
  fin();
  return out.map((r) => { const a = r[0]!, b = r.at(-1)!; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6 ? r.slice(0, -1) : r; }).filter((r) => r.length > 2);
}

const aire = (r: Pt[]) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i]!, b = r[(i + 1) % r.length]!; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
function dedans(p: Pt, r: Pt[]): boolean {
  let o = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]!, b = r[j]!; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) o = !o; }
  return o;
}

/** Anneaux d'une forme → zones pleines avec trous (profondeur d'imbrication paire = plein, impaire = trou). */
function zones(f: Forme): { contour: Pt[]; trous: Pt[][] }[] {
  const tri = [...f.anneaux].sort((a, b) => Math.abs(aire(b)) - Math.abs(aire(a)));
  const parent: number[] = tri.map(() => -1), prof: number[] = tri.map(() => 0);
  tri.forEach((r, i) => {
    for (let j = i - 1; j >= 0; j--) if (dedans(r[0]!, tri[j]!) && dedans(r[Math.floor(r.length / 2)]!, tri[j]!)) { parent[i] = j; prof[i] = prof[j]! + 1; break; }
  });
  // règle nonzero : un anneau imbriqué de même sens que son parent est plein (pas un trou)
  if (f.regle === "nonzero") tri.forEach((r, i) => { const p = parent[i]!; if (p >= 0 && Math.sign(aire(r)) === Math.sign(aire(tri[p]!))) prof[i] = prof[p]!; });
  const out: { contour: Pt[]; trous: Pt[][] }[] = [];
  tri.forEach((r, i) => { if (prof[i]! % 2 === 0) out.push({ contour: r, trous: [] }); });
  tri.forEach((r, i) => {
    if (prof[i]! % 2 === 1) { let p = parent[i]!; while (p >= 0 && prof[p]! % 2 === 1) p = parent[p]!; const z = out.find((o) => o.contour === tri[p]); z?.trous.push(r); }
  });
  return out;
}

export type ResultatPiece = { plan: Plan; largeur: number; hauteur: number; formes: number; couleurs: string[]; avertissements: string[] };

/** SVG → plan BrodIA (coordonnées dans le repère de la page SVG). */
export function pieceDepuisSvg(svg: string): ResultatPiece {
  const vb = /viewBox\s*=\s*"([^"]+)"/.exec(svg)?.[1]?.trim().split(/[\s,]+/).map(Number);
  const W = vb && vb.length === 4 ? vb[2]! : parseFloat(/width\s*=\s*"([\d.]+)/.exec(svg)?.[1] ?? "1024");
  const H = vb && vb.length === 4 ? vb[3]! : parseFloat(/height\s*=\s*"([\d.]+)/.exec(svg)?.[1] ?? "1024");
  const pas = Math.max(W, H) / 120;
  const formes: Forme[] = [], avertissements: string[] = [];
  const pile: Etat[] = [{ fill: "#000000", rule: "nonzero", transform: "" }];
  const corps = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/<(title|desc|defs|metadata|style)[\s\S]*?<\/\1>/g, "");
  for (const m of corps.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    const [, ferme, tag0, brut, auto] = m; const tag = tag0!.toLowerCase();
    if (tag === "svg") continue;
    if (ferme) { if (tag === "g") pile.pop(); continue; }
    const a = attrs(brut ?? ""), haut = pile.at(-1)!;
    const etat: Etat = { fill: couleur(a["fill"], haut.fill), rule: a["fill-rule"] === "evenodd" ? "evenodd" : a["fill-rule"] === "nonzero" ? "nonzero" : haut.rule, transform: [haut.transform, a["transform"] ?? ""].join(" ").trim() };
    if (tag === "g") { if (!auto) pile.push(etat); continue; }
    if (tag === "use" || tag === "image" || tag === "text") { avertissements.push(`Élément « ${tag} » ignoré.`); continue; }
    const d = cheminPrimitive(tag, a);
    if (!d) continue;
    if (!etat.fill) { if (a["stroke"] && a["stroke"] !== "none") avertissements.push("Trait sans remplissage ignoré."); continue; }
    if (Number(a["opacity"] ?? a["fill-opacity"] ?? 1) < 0.5) { avertissements.push("Forme transparente ignorée."); continue; }
    const r = anneaux(d, etat.transform, pas);
    if (r.length) formes.push({ couleur: etat.fill, anneaux: r, regle: etat.rule });
  }
  // fond : forme blanche ou très claire couvrant presque toute la page
  const fondAire = W * H * 0.8;
  const utiles = formes.filter((f) => {
    const s = f.anneaux.reduce((t, r) => t + Math.abs(aire(r)), 0);
    const clair = parseInt(f.couleur.slice(1, 3), 16) > 0xf0 && parseInt(f.couleur.slice(3, 5), 16) > 0xf0 && parseInt(f.couleur.slice(5, 7), 16) > 0xf0;
    return !(s >= fondAire && (clair || f.anneaux.length === 1)) && !(f.couleur === "#ffffff" && s > W * H * 0.3);
  });
  // Retrait des chevauchements (Wilcom « Remove overlaps ») : ce qui est caché par une forme posée dessus n'est pas brodé.
  // La compensation du remplissage (≈ 0,25 mm) garde un léger recouvrement, donc pas de jour entre les couleurs.
  const geoms: MultiPolygon[] = utiles.map((f) => zones(f).map((z) => [z.contour, ...z.trous].map((r) => r.map((q) => [q[0], q[1]] as [number, number]))) as MultiPolygon);
  const visibles: MultiPolygon[] = geoms.map((g, i) => {
    const dessus = geoms.slice(i + 1).filter((x) => x.length);
    if (!dessus.length || !g.length) return g;
    try { return polygonClipping.difference(g, ...dessus); } catch { return g; }
  });
  const elements: El[] = [];
  visibles.forEach((mp, i) => {
    for (const poly of mp as Polygon[]) {
      const [ext, ...trous] = poly.map((r) => r.slice(0, -1).map(([x, y]) => [x, y] as Pt));
      if (ext && ext.length > 2 && Math.abs(aire(ext)) > (W * H) / 40000) elements.push({ type: "polygon", points: ext, holes: trous.filter((t) => t.length > 2), color: utiles[i]!.couleur, piece: i + 1 });
    }
  });
  if (!elements.length) throw Error("Aucune forme pleine dans ce dessin.");
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of elements) if (e.type === "polygon") for (const p of e.points) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { plan: { fabric: "#ffffff", elements, sansChevauchement: true }, largeur: x1 - x0, hauteur: y1 - y0, formes: elements.length, couleurs: [...new Set(elements.map((e) => e.color))], avertissements };
}
