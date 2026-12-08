/** Diagnostic d'un fichier de broderie, comme le ferait un brodeur expérimenté avant de lancer la machine.
 *  Unités internes : 0,1 mm. Fonctions pures (testables hors navigateur). */
import { STITCH, JUMP, TRIM, COLOR_CHANGE, type Pattern } from "./design";

export type Couleur = { index: number; hex: string; points: number; longueurFilM: number };
export type Alerte = { niveau: "ok" | "attention" | "probleme"; titre: string; detail: string };
export type Diagnostic = {
  points: number; largeurMm: number; hauteurMm: number; surfaceCm2: number;
  changementsCouleur: number; coupes: number; sauts: number; sautsLongs: number;
  couleurs: Couleur[]; fils: number;
  dureeMin: number; filM: number;
  pointMaxMm: number; pointsTropLongs: number; pointsFlottants: number; arretsManquants: number; sautsNonCoupes: number; pointsTropCourts: number; empilements: number; pointMoyenMm: number;
  densite: number; // points par cm² de surface brodée (approx.)
  note: number; // 0 à 100
  alertes: Alerte[];
};

/** Vitesse réaliste d'une machine mono-tête en atelier (points/min) et temps perdu par changement de fil / coupe. */
export const VITESSE = 650, MIN_PAR_CHANGEMENT = 0.5, MIN_PAR_COUPE = 0.08;

export function diagnostiquer(p: Pattern): Diagnostic {
  let flottants = 0, arretsManquants = 0, sautsNonCoupes = 0;
  let points = 0, coupes = 0, sauts = 0, sautsLongs = 0, cc = 0, longTot = 0, max = 0, tropLongs = 0, tropCourts = 0;
  let px: number | null = null, py = 0, ci = 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const parCouleur = new Map<number, { points: number; long: number }>();
  // grille 2 mm pour estimer la surface réellement couverte
  const occ = new Set<number>();
  let jx: number | null = null, jy = 0;
  // piqûres par carré de 0,4 mm et par fil : au-delà de 6, risque de nœud (« nid d'oiseau ») et d'aiguille cassée
  let piqures = new Map<number, number>(); let empilements = 0;
  for (const [x, y, c] of p.stitches) {
    if (c === COLOR_CHANGE) { cc++; ci++; px = null; piqures = new Map(); continue; }
    if (c === TRIM) { coupes++; px = null; continue; }
    if (c === JUMP) {
      sauts++;
      if (jx === null && px !== null) { jx = px; jy = py; }
      px = null; continue;
    }
    if (c !== STITCH) continue;
    if (jx !== null) { if (Math.hypot(x - jx, y - jy) > 100) sautsLongs++; jx = null; }
    points++;
    { const k = (Math.floor(x / 4) * 73856093) ^ (Math.floor(y / 4) * 19349663); const n = (piqures.get(k) ?? 0) + 1; piqures.set(k, n); if (n === 7) empilements++; }
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    occ.add((Math.floor(x / 20) << 16) ^ Math.floor(y / 20));
    const pc = parCouleur.get(ci) ?? { points: 0, long: 0 };
    pc.points++;
    if (px !== null) {
      const d = Math.hypot(x - px, y - py) / 10; // mm
      longTot += d; pc.long += d;
      if (d > max) max = d;
      if (d > 12.1) tropLongs++;
      else if (d > 7.5) flottants++;
      else if (d < 0.3) tropCourts++;
    }
    parCouleur.set(ci, pc);
    px = x; py = y;
  }
  // Arrêts : avant chaque coupe / changement de fil, les derniers points doivent revenir sur eux-mêmes (nœud)
  const st = p.stitches;
  for (let i = 0; i < st.length; i++) {
    const c = st[i]![2];
    if (c !== TRIM && c !== COLOR_CHANGE) continue;
    const prec: [number, number][] = [];
    for (let k = i - 1; k >= 0 && prec.length < 4; k--) { if (st[k]![2] !== STITCH) break; prec.push([st[k]![0], st[k]![1]]); }
    if (prec.length >= 2) {
      const etendue = Math.max(...prec.map((q) => Math.hypot(q[0] - prec[0]![0], q[1] - prec[0]![1])));
      if (prec.length < 3 || etendue > 20) arretsManquants++;
    }
  }
  // Sauts longs sans coupe : un fil reste tendu par-dessus le tissu (il s'accroche et tire la broderie)
  { let sx: number | null = null, sy = 0, coupe = false, lx = 0, ly = 0, commence = false;
    for (const [x, y, c] of st) {
      if (c === STITCH) { if (commence && sx !== null && !coupe && Math.hypot(x - sx, y - sy) > 50) sautsNonCoupes++; sx = null; coupe = false; lx = x; ly = y; commence = true; }
      else if (c === JUMP) { if (sx === null) { sx = lx; sy = ly; } }
      else if (c === TRIM || c === COLOR_CHANGE) coupe = true;
    } }
  const largeurMm = points ? (x1 - x0) / 10 : 0, hauteurMm = points ? (y1 - y0) / 10 : 0;
  const surfaceCm2 = (occ.size * 4) / 100;
  // fil du dessus ≈ 1,6 × la longueur des points (passage dans le tissu), canette ≈ 1/3 en plus
  const filM = Math.round((longTot * 1.6) / 100) / 10;
  const couleurs: Couleur[] = [...parCouleur.entries()].map(([i, v]) => ({ index: i, hex: p.threads[i] ?? "#888888", points: v.points, longueurFilM: Math.round((v.long * 1.6) / 100) / 10 }));
  const fils = new Set(couleurs.map((c) => c.hex.toLowerCase())).size;
  const dureeMin = Math.round(points / VITESSE + cc * MIN_PAR_CHANGEMENT + coupes * MIN_PAR_COUPE);
  const densite = surfaceCm2 ? Math.round(points / surfaceCm2) : 0;
  const pointMoyenMm = points > 1 ? Math.round((longTot / (points - 1)) * 100) / 100 : 0;

  const alertes: Alerte[] = [];
  let note = 100;
  const a = (niveau: Alerte["niveau"], titre: string, detail: string, malus: number) => { alertes.push({ niveau, titre, detail }); note -= malus; };
  if (tropLongs) a("probleme", "Points trop longs", `${tropLongs} point(s) dépassent 12 mm : le fil risque de faire des boucles.`, Math.min(25, tropLongs * 2));
  if (tropCourts > points * 0.02) a("attention", "Beaucoup de points minuscules", `${tropCourts} points font moins de 0,3 mm : l'aiguille repique presque au même trou, risque de casse du fil et de nœuds.`, 10);
  if (empilements) a(empilements > 20 ? "probleme" : "attention", "Points empilés", `${empilements} endroit(s) où l'aiguille pique plus de 6 fois au même point : risque de nœud sous le tissu et d'aiguille cassée.`, Math.min(25, empilements));
  if (flottants) a("attention", "Points flottants", `${flottants} point(s) entre 7,5 et 12 mm : ils peuvent s'accrocher et se tirer à l'usage ou au lavage.`, Math.min(15, flottants));
  if (arretsManquants) a(arretsManquants > 5 ? "probleme" : "attention", "Points d'arrêt manquants", `${arretsManquants} fin(s) de fil sans nœud d'arrêt avant la coupe : la broderie risque de se défaire au lavage.`, Math.min(25, arretsManquants * 3));
  if (sautsNonCoupes) a("attention", "Fils de saut non coupés", `${sautsNonCoupes} déplacement(s) de plus de 5 mm sans coupe : coupez ces fils à la main, sinon ils s'accrochent.`, Math.min(10, sautsNonCoupes));
  if (densite > 260) a("attention", "Broderie très dense", `${densite} points/cm² : le tissu peut gondoler. Utilisez un bon entoilage (stabilisateur).`, 8);
  const coupesParMille = points ? (coupes / points) * 1000 : 0;
  if (coupesParMille > 8) a("attention", "Nombreuses coupes de fil", `${coupes} coupes : la broderie sera plus lente et la machine coupera souvent.`, 10);
  else if (coupesParMille > 4) a("attention", "Coupes de fil", `${coupes} coupes de fil prévues.`, 4);
  if (cc > 12) a("attention", "Beaucoup de changements de fil", `${cc} changements : sur une machine à une aiguille, il faudra changer le fil ${cc} fois.`, 6);
  if (largeurMm > 400 || hauteurMm > 400) a("probleme", "Trop grand pour la plupart des cadres", `${(largeurMm / 10).toFixed(1)} × ${(hauteurMm / 10).toFixed(1)} cm : vérifiez la taille maximale de votre cadre.`, 15);
  else if (largeurMm > 200 || hauteurMm > 300) a("attention", "Grand format", `Il faut un grand cadre (au moins ${Math.ceil(largeurMm / 10)} × ${Math.ceil(hauteurMm / 10)} cm).`, 0);
  if (!alertes.length) a("ok", "Fichier prêt à broder", "Aucun défaut détecté : points de bonne longueur, densité normale, peu de coupes.", 0);
  return {
    points, largeurMm: Math.round(largeurMm * 10) / 10, hauteurMm: Math.round(hauteurMm * 10) / 10, surfaceCm2: Math.round(surfaceCm2),
    changementsCouleur: cc, coupes, sauts, sautsLongs, couleurs, fils, dureeMin, filM,
    pointMaxMm: Math.round(max * 10) / 10, pointsTropLongs: tropLongs, pointsTropCourts: tropCourts, empilements, pointsFlottants: flottants, arretsManquants, sautsNonCoupes, pointMoyenMm, densite,
    note: Math.max(0, Math.round(note)), alertes,
  };
}

/** Lecture d'un fichier DST (Tajima) : les couleurs ne sont pas dans le fichier, on en propose par défaut. */
export function lireDST(buf: ArrayBuffer, nom = "broderie"): Pattern {
  const b = new Uint8Array(buf);
  const stitches: Pattern["stitches"] = [];
  let x = 0, y = 0, nbCouleurs = 1;
  const bit = (v: number, n: number) => (v >> n) & 1;
  for (let i = 512; i + 2 < b.length; i += 3) {
    const b0 = b[i]!, b1 = b[i + 1]!, b2 = b[i + 2]!;
    if (b2 === 0xf3) break; // fin
    let dx = 0, dy = 0;
    dx += bit(b2, 2) * 81 - bit(b2, 3) * 81 + bit(b1, 2) * 27 - bit(b1, 3) * 27 + bit(b0, 2) * 9 - bit(b0, 3) * 9 + bit(b1, 0) * 3 - bit(b1, 1) * 3 + bit(b0, 0) - bit(b0, 1);
    dy += bit(b2, 5) * 81 - bit(b2, 4) * 81 + bit(b1, 5) * 27 - bit(b1, 4) * 27 + bit(b0, 5) * 9 - bit(b0, 4) * 9 + bit(b1, 7) * 3 - bit(b1, 6) * 3 + bit(b0, 7) - bit(b0, 6);
    x += dx; y -= dy;
    const saut = (b2 & 0x80) !== 0, couleur = (b2 & 0x40) !== 0;
    if (saut && couleur) { stitches.push([x, y, COLOR_CHANGE]); nbCouleurs++; }
    else if (saut) stitches.push([x, y, JUMP]);
    else stitches.push([x, y, STITCH]);
  }
  // 3 sauts consécutifs sans déplacement net = coupe (convention Tajima)
  const out: Pattern["stitches"] = [];
  for (let i = 0; i < stitches.length; i++) {
    const s = stitches[i]!;
    if (s[2] === JUMP && stitches[i + 1]?.[2] === JUMP && stitches[i + 2]?.[2] === JUMP) {
      const e = stitches[i + 2]!;
      const prev = out.length ? out[out.length - 1]! : null;
      if (prev && Math.abs(e[0] - prev[0]) < 2 && Math.abs(e[1] - prev[1]) < 2) { out.push([e[0], e[1], TRIM]); i += 2; continue; }
    }
    out.push(s);
  }
  return { stitches: out, threads: Array.from({ length: nbCouleurs }, (_, i) => PALETTE_DEFAUT[i % PALETTE_DEFAUT.length]!), name: nom, fabric: "#f3f2ee" };
}

export const PALETTE_DEFAUT = ["#1f3a93", "#d4a72c", "#b3202c", "#1d6b4f", "#1b1b1b", "#e07a1f", "#6b3fa0", "#2e9fd6", "#c2185b", "#7a5230"];
