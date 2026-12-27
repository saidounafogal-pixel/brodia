/**
 * Autocorrection du dessin de l'IA (27/12/2026) : le dessin est comparé au fil de la photo, zone par zone
 * (grille 3 × 3). Le logiciel sait alors OÙ il manque du fil et OÙ il y a des traits en trop, et le dit
 * précisément à l'IA pour la passe suivante, sans attendre le client. Fonction pure.
 */
import { masquePhoto } from "./metrique-rendu";

export type Zone = { nom: string; couverture: number; exces: number; fil: number };
export type Diagnostic = { f1: number; couverture: number; precision: number; zones: Zone[]; consignes: string[] };

const NOMS = [["en haut à gauche", "en haut au centre", "en haut à droite"], ["au milieu à gauche", "au centre", "au milieu à droite"], ["en bas à gauche", "en bas au centre", "en bas à droite"]];

function dilater(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) o[yy * w + xx] = 1; }
  return o;
}

/** dessin : masque 0/1 du dessin à la taille de la photo. */
export function diagnostiquerDessin(px: ArrayLike<number>, w: number, h: number, dessin: Uint8Array): Diagnostic {
  const P = masquePhoto(px, w, h);
  const r = Math.max(1, Math.round(Math.max(w, h) / 400));
  const Pd = dilater(P, w, h, r), Dd = dilater(dessin, w, h, r);
  const zones: Zone[] = [];
  let tp = 0, fn = 0, fp = 0, tpD = 0;
  for (let zy = 0; zy < 3; zy++) for (let zx = 0; zx < 3; zx++) {
    let fil = 0, couvert = 0, des = 0, horsFil = 0;
    for (let y = Math.floor((zy * h) / 3); y < Math.floor(((zy + 1) * h) / 3); y++) for (let x = Math.floor((zx * w) / 3); x < Math.floor(((zx + 1) * w) / 3); x++) {
      const i = y * w + x;
      if (P[i]) { fil++; if (Dd[i]) couvert++; }
      if (dessin[i]) { des++; if (!Pd[i]) horsFil++; }
    }
    tp += couvert; fn += fil - couvert; fp += horsFil; tpD += des - horsFil;
    zones.push({ nom: NOMS[zy]![zx]!, couverture: fil ? couvert / fil : 1, exces: des ? horsFil / des : 0, fil });
  }
  const couverture = tp / Math.max(1, tp + fn), precision = tpD / Math.max(1, tpD + fp);
  const f1 = (2 * couverture * precision) / Math.max(1e-9, couverture + precision);
  const totalFil = zones.reduce((s, z) => s + z.fil, 0);
  const consignes: string[] = [];
  for (const z of zones) {
    if (z.fil > 0.03 * totalFil && z.couverture < 0.6) consignes.push(`${z.nom} : il manque du fil (seulement ${Math.round(z.couverture * 100)} % du fil de la photo est dessiné) ; ajoute les motifs ou épaissis les traits de cette zone`);
    if (z.exces > 0.35 && z.fil > 0) consignes.push(`${z.nom} : ${Math.round(z.exces * 100)} % du dessin tombe sur le tissu ; retire les traits en trop ou affine-les`);
    else if (z.fil === 0 && z.exces > 0) consignes.push(`${z.nom} : il n'y a pas de broderie sur la photo à cet endroit ; supprime ce qui y est dessiné`);
  }
  return { f1, couverture, precision, zones, consignes };
}
