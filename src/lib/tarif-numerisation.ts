/**
 * Prix d'une numérisation, calculé par le système selon la complexité réelle du fichier produit
 * (décision du fondateur du 27/12/2026). Le serveur relit lui-même le DST enregistré : le prix ne
 * dépend jamais d'un chiffre envoyé par le navigateur. Les coefficients sont réglables par l'admin
 * (app_settings « tarif_numerisation »), avec les valeurs par défaut ci-dessous.
 */
export type TarifNumerisation = {
  /** part fixe (couvre l'acompte d'1 crédit pris au lancement) */
  base: number;
  par10kPoints: number;
  parCouleurSup: number;
  par100Coupes: number;
  parEmplacementSup: number;
  /** coût réel de l'IA : crédits par dollar dépensé pour cette numérisation */
  parDollarIA: number;
  min: number;
  max: number;
};
export const TARIF_DEFAUT: TarifNumerisation = { base: 1, par10kPoints: 0.7, parCouleurSup: 0.5, par100Coupes: 0.4, parEmplacementSup: 1, parDollarIA: 4, min: 2, max: 20 };

export function lireTarif(v: unknown): TarifNumerisation {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const t = { ...TARIF_DEFAUT };
  for (const k of Object.keys(t) as (keyof TarifNumerisation)[]) { const n = Number(o[k]); if (Number.isFinite(n) && n >= 0 && n <= 1000) t[k] = n; }
  if (t.min < 1) t.min = 1;
  if (t.max < t.min) t.max = t.min;
  return t;
}

export type MesureDST = { points: number; couleurs: number; coupes: number; largeurMm: number; hauteurMm: number };

/** Lecture comptable d'un DST (sans limite de taille de motif) : points, fils, coupes, dimensions.
 *  Une coupe = une suite de sauts entre deux points brodés. */
export function mesurerDST(b: Uint8Array): MesureDST {
  if (b.length < 515 || b[0] !== 76 || b[1] !== 65 || b[2] !== 58) throw Error("DST invalide.");
  const bit = (n: number, m: number) => (n & m ? 1 : 0);
  let x = 0, y = 0, points = 0, couleurs = 1, coupes = 0, enSaut = false, aBrode = false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 512; i + 2 < b.length; i += 3) {
    const a = b[i]!, d = b[i + 1]!, c = b[i + 2]!;
    if (c === 243 && a === 0 && d === 0) break;
    if ((c & 195) === 195) { couleurs++; enSaut = false; continue; }
    x += bit(a, 1) - bit(a, 2) + 3 * (bit(d, 1) - bit(d, 2)) + 9 * (bit(a, 4) - bit(a, 8)) + 27 * (bit(d, 4) - bit(d, 8)) + 81 * (bit(c, 4) - bit(c, 8));
    y += bit(a, 128) - bit(a, 64) + 3 * (bit(d, 128) - bit(d, 64)) + 9 * (bit(a, 32) - bit(a, 16)) + 27 * (bit(d, 32) - bit(d, 16)) + 81 * (bit(c, 32) - bit(c, 16));
    if (c & 128) { if (!enSaut && aBrode) coupes++; enSaut = true; continue; }
    enSaut = false; aBrode = true; points++;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { points, couleurs, coupes, largeurMm: points ? (x1 - x0) / 10 : 0, hauteurMm: points ? (y1 - y0) / 10 : 0 };
}

export type DetailPrix = { prix: number; points: number; couleurs: number; coupes: number; emplacements: number; coutIaUsd: number };

/** Prix en crédits, proportionnel au travail : nombre de points, fils, coupes, emplacements, coût IA. */
export function prixNumerisation(fichiers: MesureDST[], coutIaUsd: number, t: TarifNumerisation = TARIF_DEFAUT): DetailPrix {
  const points = fichiers.reduce((s, f) => s + f.points, 0);
  const coupes = fichiers.reduce((s, f) => s + f.coupes, 0);
  const couleurs = Math.max(1, ...fichiers.map((f) => f.couleurs));
  const emplacements = Math.max(1, fichiers.length);
  const brut = t.base + (points / 10000) * t.par10kPoints + Math.max(0, couleurs - 1) * t.parCouleurSup + (coupes / 100) * t.par100Coupes
    + (emplacements - 1) * t.parEmplacementSup + Math.max(0, coutIaUsd) * t.parDollarIA;
  const prix = Math.max(t.min, Math.min(t.max, Math.round(brut)));
  return { prix, points, couleurs, coupes, emplacements, coutIaUsd: Math.round(coutIaUsd * 10000) / 10000 };
}
