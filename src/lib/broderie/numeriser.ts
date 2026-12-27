/** Orchestration côté navigateur : photo -> tracé direct (IA pour les fils) -> points -> DST/EXP -> enregistrement. */
import { supabase } from "@/integrations/supabase/client";
import { extractJson } from "./prompts";
import { regrouper, choixAuto, choixDepuisFils, tracer, carteFils, palette, BIAIS_FIL, type Img, type Choix, type Reglages } from "./tracer";
import { sanitize, buildDesign, policesDuPlan, retirerTissu, planBounds, type Plan } from "./plan";
import { numeriserPerles, perlesFiables, type InfoPerles } from "./perles-grille";
import { consoliderCadres, cadreDuFil, type Cadre } from "./consolider-emplacements";
import { diagnostiquerDessin, type Diagnostic } from "./diagnostic-zones";
import { mesurerRendu, type Mesure } from "./metrique-rendu";
const pixelsCrop = (cv: HTMLCanvasElement) => cv.getContext("2d")!.getImageData(0, 0, cv.width, cv.height).data;
import { lireFiche, appliquerFiche, type FicheEl } from "./fiche";
import { lireFormes, ajuster, dessiner, traitsEnVecteurs, surfaces, deplier, type Forme } from "./geometrie";
import { chargerPolices } from "./fonts";
import { lirePlanAtelier, dessinAtelier } from "./atelier";
import { ajusterMimetisme, type InfoMimetisme } from "./mimetisme";
import { correctionUtile } from "./politique-atelier";
import { calquerUniversel } from "./calque-universel";
import { recalerPlan } from "./recalage";
import { recouvrement } from "./mimetisme-masque";
import { ameliorerPixels, erreurEtape } from "./photo-adaptative";
import { moteurDepuisAdresse, type MoteurNumerisation } from "./import-test";
import { diagnostiquer } from "./analyse";
import { stats, type Pattern } from "./design";
import { writeDST, writeEXP } from "./formats";
import { renderPattern, jpegBase64, gridded, zoomGradue, overlay, toCanvas } from "./render";

export type Etape = { message: string; progression: number };
export type Resultat = {
  designId: string; plan: Plan; pattern: Pattern; stats: ReturnType<typeof stats>;
  dst: Blob; exp: Blob; apercu: Blob; apercuUrl: string;
  controle: Controle | null;
  emplacement: string; autres: AutreEmplacement[]; largeurMm: number;
};
/** Fichier d'un autre emplacement du vêtement (manche, dos…), brodé dans son propre cadre. */
export type AutreEmplacement = { nom: string; plan: Plan; pattern: Pattern; stats: ReturnType<typeof stats>; dst: Blob; exp: Blob; apercu: Blob; largeurMm: number };
/** Verdict du contrôle qualité par l'IA (elle règle le logiciel, elle ne dessine pas). */
export type Controle = { note: number | null; defauts: string[]; finesse: "plus_fin" | "plus_plein" | "ok"; symetrie: boolean; rendu?: "perles" | "plein"; photo_suffisante?: boolean; reconstitue?: boolean; passes: number; corrige: string[]; reglages?: Reglages; methode?: "ia" | "trace" | "perles"; mesure?: Mesure; perles?: { pas: [number, number]; perles: number; lignes: number; formes: number; score: number } };

async function controler(designId: string, photo: HTMLCanvasElement, rendu: HTMLCanvasElement, atelier = false, auditDessin = false): Promise<Omit<Controle, "passes" | "corrige"> | null> {
  try {
    const r = await fetch("/api/ia", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ kind: "controle", designId, ...(atelier ? { moteur: "atelier" } : {}), ...(auditDessin ? {consigne:"audit_dessin"} : {}), images: [
        { label: "1) Photo de la broderie d'origine :", data: jpegBase64(photo, 0.85) },
        { label: auditDessin ? "2) Dessin vectoriel avant les points :" : "2) Simulation des points produits par le logiciel :", data: jpegBase64(rendu, 0.85) },
      ] }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j.note === "number" ? j : null;
  } catch { return null; }
}

export async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? "";
}

async function appelIA(body: object, onText?: (n: number) => void): Promise<{ text: string; designId: string }> {
  const res = await fetch("/api/ia", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    let msg = "Erreur de connexion à l'IA.";
    try { msg = (await res.json()).error ?? msg; } catch { /* réponse non JSON */ }
    throw new Error(msg);
  }
  const designId = res.headers.get("x-design-id") ?? "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    onText?.(text.length);
  }
  if (text.includes("[[ERREUR_IA]]")) throw new Error("L'IA n'a pas pu terminer l'analyse. Ton crédit a été rendu, réessaie.");
  return { text, designId };
}

export async function fabriquer(plan: Plan, largeurCm: number, titre: string, tissu?: string) {
  await chargerPolices(policesDuPlan(plan));
  const pattern = buildDesign(plan, largeurCm * 10, titre, tissu).build();
  const cv = renderPattern(pattern, 4);
  return { pattern, cv };
}

/** Envoi des fichiers compressé (gzip) : les connexions lentes (≈ 25 Ko/s) ne coupent plus l'envoi.
 *  Le serveur décompresse ; sans CompressionStream, envoi normal. */
export async function envoyerBroderie(fd: FormData): Promise<Response> {
  const auth = `Bearer ${await token()}`;
  if (typeof CompressionStream === "undefined") return fetch("/api/broderie", { method: "POST", headers: { authorization: auth }, body: fd });
  const brut = new Response(fd);
  const type = brut.headers.get("content-type") ?? "";
  const gz = await new Response(brut.body!.pipeThrough(new CompressionStream("gzip"))).blob();
  return fetch("/api/broderie", { method: "POST", headers: { authorization: auth, "content-type": "application/octet-stream", "x-brodia-gzip": "1", "x-brodia-type": type }, body: gz });
}

/** Aperçu enregistré : 1000 px au plus sur le grand côté (connexions lentes : l'envoi doit rester léger). */
export function apercuLeger(cv: HTMLCanvasElement, max = 1000): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(cv.width, cv.height));
  if (k >= 1) return cv;
  const o = document.createElement("canvas"); o.width = Math.max(1, Math.round(cv.width * k)); o.height = Math.max(1, Math.round(cv.height * k));
  const g = o.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(cv, 0, 0, o.width, o.height);
  return o;
}

export const blob = (cv: HTMLCanvasElement, type = "image/png", q?: number) =>
  new Promise<Blob>((r) => cv.toBlob((b) => r(b!), type, q));

/** Carte des fils proposée, en image (blanc = tissu) : sert de contrôle à l'IA. */
function imageCarte(img: Img, carte: Int16Array, choix: Choix) {
  const { fils, carte: m } = carteFils(img, carte, choix);
  const cv = document.createElement("canvas");
  cv.width = img.width; cv.height = img.height;
  const ctx = cv.getContext("2d")!;
  const id = ctx.createImageData(img.width, img.height);
  const rgb = fils.map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)));
  for (let i = 0; i < m.length; i++) {
    const c = m[i]! < 0 ? [255, 255, 255] : rgb[m[i]!]!;
    id.data[i * 4] = c[0]!; id.data[i * 4 + 1] = c[1]!; id.data[i * 4 + 2] = c[2]!; id.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return cv;
}

const pause = () => new Promise((r) => setTimeout(r, 30));

/** Numérisation par tracé direct : la photo est suivie contour par contour (rien n'est redessiné).
 *  L'IA n'intervient que pour attribuer les fils (tissu, ombres, reflets) et vérifier. */
/** Agrandit la photo si besoin pour qu'un pixel fasse au plus 0,12 mm sur le vêtement (détails fins : perles, traits). */
export function aLaBonneTaille(photo: HTMLCanvasElement, largeurCm: number): HTMLCanvasElement {
  const voulu = Math.min(1600, Math.round((largeurCm * 10) / 0.12));
  const k = Math.min(voulu / photo.width, 1800 / Math.max(photo.width, photo.height));
  if (k <= 1.05) return photo;
  const cv = document.createElement("canvas");
  cv.width = Math.round(photo.width * k); cv.height = Math.round(photo.height * k);
  const g = cv.getContext("2d")!; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.drawImage(photo, 0, 0, cv.width, cv.height);
  return cv;
}

/** L'IA repère la broderie sur la photo (vêtement entier, mannequin…) et on recadre dessus. */
/** Un emplacement du vêtement (devant, manche gauche…) : sa photo recadrée et les cadres de ses motifs. */
export type Emplacement = { nom: string; cv: HTMLCanvasElement; zones: [number, number, number, number][]; largeurPx: number; cadrePx: number };
const ORDRE_EMPLACEMENTS = ["devant", "devant_gauche", "devant_droit", "poche_poitrine", "poitrine", "col", "manche_gauche", "manche_droite", "dos", "poche_cote", "autre"];
export const NOMS_EMPLACEMENTS: Record<string, string> = { methode_gpt: "Fiche GPT", methode_claude: "Fiche Claude", devant: "Devant", devant_gauche: "Devant gauche", devant_droit: "Devant droit", poche_poitrine: "Poche poitrine", poche_cote: "Poche de côté", poitrine: "Poitrine", col: "Col", manche_gauche: "Manche gauche", manche_droite: "Manche droite", dos: "Dos", autre: "Autre" };

export const COUVERTURE_MIN = 0.55;
/** Le calque ne remplace plus jamais le dessin IA tant qu'il n'est pas plus beau à l'œil. */
const CALQUE_EN_CONCURRENCE = false;
/** Fidélité (Dice fil photo / dessin) à partir de laquelle le calque exact est proposé sans appel IA. */
export const CALQUE_SUFFISANT = Number.POSITIVE_INFINITY; // désactivé : le dessin IA reste la base (décision du fondateur, 26/12)

/** Pièces d'un même vêtement : chaque couleur proche d'une bobine déjà utilisée (pièce précédente) prend
 *  cette bobine. L'IA voit souvent la même broderie plus grise ou plus foncée d'une pièce à l'autre (éclairage). */
function labFil(h: string) {
  const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const X = (0.4124 * c[0]! + 0.3576 * c[1]! + 0.1805 * c[2]!) / 0.95047, Y = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, Z = (0.0193 * c[0]! + 0.1192 * c[1]! + 0.9505 * c[2]!) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))] as const;
}
/** Écart de teinte « même bobine sous un autre éclairage » : la luminosité compte peu, la teinte beaucoup. */
export function ecartBobine(a: string, b: string) {
  const x = labFil(a), y = labFil(b);
  return Math.hypot(0.35 * (x[0] - y[0]), x[1] - y[1], x[2] - y[2]);
}
export function assortirFils(plan: Plan, palette: string[], seuil = 22): Plan {
  // 1. dans la pièce : variantes d'éclairage d'une même bobine (seuil prudent, un vrai bicolore reste)
  const compte = new Map<string, number>();
  for (const el of plan.elements) { const c = el.color.toLowerCase(); compte.set(c, (compte.get(c) ?? 0) + 1); }
  const refs: string[] = [], rep = new Map<string, string>();
  for (const c of [...compte.keys()].sort((a, b) => compte.get(b)! - compte.get(a)!)) {
    const r = /^#[0-9a-f]{6}$/.test(c) ? refs.find((x) => ecartBobine(x, c) < 12) : undefined;
    if (r) rep.set(c, r); else { refs.push(c); rep.set(c, c); }
  }
  plan = { ...plan, elements: plan.elements.map((el) => ({ ...el, color: rep.get(el.color.toLowerCase()) ?? el.color })) as Plan["elements"] };
  // 2. entre pièces : la bobine déjà utilisée sur une pièce précédente
  if (!palette.length) return plan;
  return { ...plan, elements: plan.elements.map((el) => {
    const c = el.color.toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(c) || palette.includes(c)) return el;
    let best = "", d = Infinity;
    for (const p of palette) { const x = ecartBobine(p, c); if (x < d) { d = x; best = p; } }
    return d < seuil ? { ...el, color: best } : el;
  }) as Plan["elements"] };
}

/** Règle géométrique (le repérage confond souvent patte et poche) : une bande verticale étroite (patte de
 *  boutonnage) et un bloc compact posé à côté sans la toucher sont deux pièces de tissu, donc deux cadres.
 *  Le bloc devient la poche poitrine. */
export function separerPattePoche(motifs: { emplacement?: string; box_2d?: number[] }[]) {
  const devant = motifs.filter((m) => (m.emplacement ?? "devant") === "devant" && m.box_2d);
  const bandes = devant.filter((m) => { const [a, b, c, d] = m.box_2d!; return (c! - a!) >= 4 * (d! - b!); });
  for (const m of devant) {
    if (bandes.includes(m)) continue;
    const [a, b, c, d] = m.box_2d!, h = c! - a!, w = d! - b!;
    if (!(w > 0 && h > 0 && h / w <= 2.2 && w / h <= 2.2)) continue;
    const aCote = bandes.some((x) => {
      const [xa, xb, xc, xd] = x.box_2d!;
      const ecart = Math.max(b! - xd!, xb! - d!); // > 0 : séparés horizontalement
      const recouvreV = Math.min(c!, xc!) - Math.max(a!, xa!);
      return ecart > 0.15 * (xd! - xb!) + 5 && recouvreV > 0.5 * h && w > 1.5 * (xd! - xb!);
    });
    if (aCote) m.emplacement = "poche_poitrine";
  }
}

/** L'IA repère chaque broderie et son emplacement sur le vêtement ; un recadrage par emplacement
 *  (chaque emplacement se brode dans son propre cadre de machine). */
/** Repérage de secours, sans IA : un seul cadre, ajusté sur le fil de la photo. */
function cadrerSansIA(photo: HTMLCanvasElement, atelier: boolean): Emplacement[] | null {
  try {
    const W = photo.width, H = photo.height, k = Math.min(1, 800 / Math.max(W, H));
    const pv = document.createElement("canvas"); pv.width = Math.max(1, Math.round(W * k)); pv.height = Math.max(1, Math.round(H * k));
    const g = pv.getContext("2d")!; g.drawImage(photo, 0, 0, pv.width, pv.height);
    const b = cadreDuFil(g.getImageData(0, 0, pv.width, pv.height).data, pv.width, pv.height);
    if (!b) return null;
    const mx = (b[3] - b[1]) * 0.04 + 8, my = (b[2] - b[0]) * 0.04 + 8;
    const X0 = Math.max(0, Math.floor(((b[1] - mx) / 1000) * W)), X1 = Math.min(W, Math.ceil(((b[3] + mx) / 1000) * W));
    const Y0 = Math.max(0, Math.floor(((b[0] - my) / 1000) * H)), Y1 = Math.min(H, Math.ceil(((b[2] + my) / 1000) * H));
    const cw = X1 - X0, ch = Y1 - Y0; if (cw < 12 || ch < 12) return null;
    const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch; cv.getContext("2d")!.drawImage(photo, X0, Y0, cw, ch, 0, 0, cw, ch);
    return [{ nom: "devant", cv: toCanvas(cv, atelier ? 1600 : 1000), zones: [], largeurPx: ((b[3] - b[1]) / 1000) * W, cadrePx: cw }];
  } catch { return null; }
}

async function reperer(photo: HTMLCanvasElement, atelier = false, inclurePoches = false): Promise<Emplacement[]> {
  const W = photo.width, H = photo.height;
  const tout: Emplacement[] = [{ nom: "devant", cv: photo, zones: [], largeurPx: W, cadrePx: W }];
  try {
    const r = await fetch("/api/ia", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ kind: "localiser", ...(atelier ? { moteur: "atelier" } : {}), images: [{ label: "Photo :", data: jpegBase64(photo, 0.85) }] }),
    });
    if (!r.ok) {
      // IA de repérage indisponible : on cadre sur le fil de la photo (sans IA) plutôt que d'échouer
      const secours = cadrerSansIA(photo, atelier);
      if (secours) return secours;
      if(atelier)throw Error((await r.json().catch(()=>({}))).error??"Repérage temporairement indisponible.");return tout;
    }
    const { motifs } = (await r.json()) as { motifs?: { nom?: string; emplacement?: string; poche?: unknown; box_2d?: number[] }[] };
    const valides = (motifs ?? []).filter((m) => Array.isArray(m.box_2d) && m.box_2d.length === 4 && m.box_2d.every((v) => Number.isFinite(v)));
    // Poches : pièce de tissu à part, donc toujours dans son propre cadre. Poche poitrine brodée : gardée.
    // Poche de côté : exclue par défaut (protocole), gardée si l'utilisateur coche « Inclure les poches de côté ».
    for (const m of valides) {
      const p = String(m.poche ?? "").toLowerCase(), nom = String(m.nom ?? "");
      const cote = p === "cote" || p === "côté" || p === "true" || (/\bpoches?\b|pocket/i.test(nom) && /c[oô]t[eé]|lat[eé]ral|hanche|ourlet/i.test(nom));
      const poitrine = !cote && (p === "poitrine" || m.emplacement === "poche_poitrine" || /\bpoches?\b|pocket/i.test(nom));
      if (cote) m.emplacement = "poche_cote"; else if (poitrine) m.emplacement = "poche_poitrine";
    }
    separerPattePoche(valides);
    const sansCote = valides.filter((m) => inclurePoches || m.emplacement !== "poche_cote");
    const ok = sansCote.length ? sansCote : valides;
    if (!ok.length) return tout;
    const groupes = new Map<string, typeof ok>();
    for (const m of ok) {
      const e = ORDRE_EMPLACEMENTS.includes(String(m.emplacement)) ? String(m.emplacement) : "devant";
      groupes.set(e, [...(groupes.get(e) ?? []), m]);
    }
    // Vérification mesurée : le fil de la photo dit si deux cadres sont la même broderie (fusion) et
    // jusqu'où va vraiment le motif (cadre agrandi, jamais tronqué). Poches, manches, dos restent à part.
    try {
      const k = Math.min(1, 800 / Math.max(W, H));
      const pv = document.createElement("canvas"); pv.width = Math.max(1, Math.round(W * k)); pv.height = Math.max(1, Math.round(H * k));
      const g = pv.getContext("2d")!; g.drawImage(photo, 0, 0, pv.width, pv.height);
      const cadres: Cadre[] = [...groupes.entries()].map(([nom, gm]) => {
        let y0 = 1000, x0 = 1000, y1 = 0, x1 = 0;
        for (const m of gm) { const [a, b, c, d] = m.box_2d!; y0 = Math.min(y0, a!); x0 = Math.min(x0, b!); y1 = Math.max(y1, c!); x1 = Math.max(x1, d!); }
        return { nom, box: [y0, x0, y1, x1] };
      });
      const verifies = consoliderCadres(g.getImageData(0, 0, pv.width, pv.height).data, pv.width, pv.height, cadres);
      groupes.clear();
      for (const c of verifies) groupes.set(c.nom, [...(groupes.get(c.nom) ?? []), { nom: c.nom, emplacement: c.nom, box_2d: [...c.box] }]);
    } catch (err) { console.warn("Vérification du repérage indisponible", err); }
    const res: Emplacement[] = [];
    for (const nom of ORDRE_EMPLACEMENTS) {
      const g = groupes.get(nom);
      if (!g) continue;
      let y0 = 1000, x0 = 1000, y1 = 0, x1 = 0;
      for (const m of g) { const [a, b, c, d] = m.box_2d!; y0 = Math.min(y0, a!); x0 = Math.min(x0, b!); y1 = Math.max(y1, c!); x1 = Math.max(x1, d!); }
      // marge large : un cadre de l'IA un peu trop serré ne doit jamais couper un motif
      const mx = (x1 - x0) * 0.1 + 15, my = (y1 - y0) * 0.1 + 15;
      const X0 = Math.max(0, Math.floor(((x0 - mx) / 1000) * W)), X1 = Math.min(W, Math.ceil(((x1 + mx) / 1000) * W));
      const Y0 = Math.max(0, Math.floor(((y0 - my) / 1000) * H)), Y1 = Math.min(H, Math.ceil(((y1 + my) / 1000) * H));
      if (X1 - X0 < 12 || Y1 - Y0 < 12) continue;
      const cw = X1 - X0, ch = Y1 - Y0;
      // cadre de chaque motif, en fractions du recadrage (marge de 4 %) : hors de ces cadres, rien n'est brodé
      const zones = g.map((m) => {
        const [a, b, c, d] = m.box_2d!; const px = (d! - b!) * 0.04, py = (c! - a!) * 0.04;
        return [((b! - px) / 1000 * W - X0) / cw, ((a! - py) / 1000 * H - Y0) / ch, ((d! + px) / 1000 * W - X0) / cw, ((c! + py) / 1000 * H - Y0) / ch] as [number, number, number, number];
      });
      const cv = document.createElement("canvas");
      cv.width = cw; cv.height = ch;
      cv.getContext("2d")!.drawImage(photo, X0, Y0, cw, ch, 0, 0, cw, ch);
      res.push({ nom, cv: toCanvas(cv, atelier?1600:1000), zones, largeurPx: ((x1 - x0) / 1000) * W, cadrePx: cw });
    }
    return res.length ? res : tout;
  } catch(e) {const secours=cadrerSansIA(photo,atelier);if(secours)return secours;if(atelier)throw erreurEtape(e,"le repérage des motifs");return tout;}
}

const MISE_AU_PROPRE_IA = false;

/** Deux zooms gradués pour que l'IA mesure les détails fins. */
function zooms(photo: HTMLCanvasElement) {
  const W = photo.width, H = photo.height, m = 0.06;
  const parts: [number, number, number, number, string][] = H >= W
    ? [[0, 0, W, Math.round(H * (0.5 + m)), "moitié haute"], [0, Math.round(H * (0.5 - m)), W, H, "moitié basse"]]
    : [[0, 0, Math.round(W * (0.5 + m)), H, "moitié gauche"], [Math.round(W * (0.5 - m)), 0, W, H, "moitié droite"]];
  return parts.map(([x0, y0, x1, y1, nom]) => ({ label: `Zoom sur la ${nom} (graduations = coordonnées de la photo entière) :`, data: jpegBase64(zoomGradue(photo, x0, y0, x1, y1), 0.85) }));
}

/** Vues complémentaires, sans quadrillage qui puisse masquer un fil fin. */
function vuesAtelier(photo:HTMLCanvasElement){
  const W=photo.width,H=photo.height;
  const cv=document.createElement("canvas");cv.width=W;cv.height=H;
  const g=cv.getContext("2d")!;
  g.drawImage(photo,0,0);
  const pixels=g.getImageData(0,0,W,H);
  pixels.data.set(ameliorerPixels(pixels.data,W,H));g.putImageData(pixels,0,0);
  const regions: [number,number,number,number][] = H>=W
    ? [[0,0,W,Math.ceil(H*.60)],[0,Math.floor(H*.40),W,H]]
    : [[0,0,Math.ceil(W*.60),H],[Math.floor(W*.40),0,W,H]];
  return [
    {label:`Photo originale ${W} × ${H} px (référence couleurs et géométrie)`,data:jpegBase64(photo,.94)},
    {label:"Même photo, contraste et netteté modérés, repère identique (aide à la lecture, pas une nouvelle géométrie)",data:jpegBase64(cv,.9)},
    ...regions.map(([x0,y0,x1,y1])=>{
      const z=document.createElement("canvas"),w=x1-x0,h=y1-y0,scale=Math.min(2.5,1000/Math.max(w,h));
      z.width=Math.max(1,Math.round(w*scale));z.height=Math.max(1,Math.round(h*scale));
      const ctx=z.getContext("2d")!;ctx.imageSmoothingQuality="high";ctx.drawImage(cv,x0,y0,w,h,0,0,z.width,z.height);
      return {label:`Zoom amélioré : zone originale x=${x0} à ${x1}, y=${y0} à ${y1} ; image zoomée ${z.width} × ${z.height}. Convertis toutes les mesures en pixels de la photo originale.`,data:jpegBase64(z,.90)};
    })
  ];
}

/** Mise au propre par l'IA : formes nettes aux positions exactes de la photo (null si échec). */
async function vectoriser(designId: string, photo: HTMLCanvasElement, largeurCm: number, tissus: string[], plan?: Plan, rendu?: HTMLCanvasElement): Promise<Plan | null> {
  try {
    const W = photo.width, H = photo.height;
    const images = plan && rendu
      ? [
          { label: `Photo avec quadrillage (${W}×${H} px) :`, data: jpegBase64(gridded(photo), 0.85) },
          { label: "Ton plan actuel dessiné sur la photo (magenta = surfaces, vert = traits) :", data: jpegBase64(overlay(photo, plan), 0.85) },
          { label: "Simulation de la broderie produite par ton plan :", data: jpegBase64(rendu, 0.85) },
        ]
      : [
          { label: `Photo de la broderie (${W}×${H} px) :`, data: jpegBase64(photo, 0.88) },
          { label: "Même photo avec quadrillage gradué en pixels :", data: jpegBase64(gridded(photo), 0.85) },
          ...zooms(photo),
        ];
    const r = await fetch("/api/ia", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ kind: "vectoriser", designId, W, H, widthCm: largeurCm, plan, images }),
    });
    if (!r.ok) return null;
    const t = await r.text();
    const x = extractJson(t) as { elements?: unknown[] };
    if (!Array.isArray(x.elements)) return null;
    const p = retirerTissu(sanitize(x), tissus);
    return p.elements.length ? p : null;
  } catch { return null; }
}

/** Choix du client entre sa photo et le dessin reconstitué par l'IA. */
export type Validation = (photo: HTMLCanvasElement, dessin: HTMLCanvasElement, emplacement: string, mimetisme?: InfoMimetisme) => Promise<"dessin" | "photo" | "refaire">;

/** Dessin reconstitué (modèle d'image d'OpenAI via le serveur) : la broderie remise au propre, à plat, en haute résolution. */
async function reconstituer(designId: string, cv: HTMLCanvasElement, consigne: string): Promise<HTMLCanvasElement | null> {
  try {
    const r = await fetch("/api/ia", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ kind: "reconstituer", designId, consigne, W: cv.width, H: cv.height, images: [{ label: "Photo", data: jpegBase64(cv, 0.92) }] }),
    });
    const t = (await r.text()).trim();
    const j = JSON.parse(t) as { image?: string };
    if (!j.image) return null;
    const im = new Image();
    im.src = `data:image/png;base64,${j.image}`;
    await im.decode();
    const out = document.createElement("canvas");
    out.width = im.naturalWidth; out.height = im.naturalHeight;
    out.getContext("2d")!.drawImage(im, 0, 0);
    return out;
  } catch { return null; }
}

/** Cadre (x0,y0,x1,y1) de ce qui n'est pas le fond uni d'une image (coin = couleur du fond). */
function cadreDessin(cv: HTMLCanvasElement): [number, number, number, number] {
  const W = cv.width, H = cv.height, d = cv.getContext("2d")!.getImageData(0, 0, W, H).data;
  const f = [d[0]!, d[1]!, d[2]!];
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4;
    if (Math.abs(d[i]! - f[0]!) + Math.abs(d[i + 1]! - f[1]!) + Math.abs(d[i + 2]! - f[2]!) > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : [0, 0, W, H];
}

/** Le modèle d'image peut étirer le dessin : on le recadre sur la broderie et on lui redonne
 *  exactement les proportions mesurées sur la photo (cadres de l'IA). */
function auxProportions(d: HTMLCanvasElement, zones: [number, number, number, number][], photo: HTMLCanvasElement): HTMLCanvasElement {
  const [x0, y0, x1, y1] = cadreDessin(d);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  let ratio = bw / bh;
  if (zones.length) {
    const zx0 = Math.min(...zones.map((z) => z[0])), zy0 = Math.min(...zones.map((z) => z[1])), zx1 = Math.max(...zones.map((z) => z[2])), zy1 = Math.max(...zones.map((z) => z[3]));
    ratio = ((zx1 - zx0) * photo.width) / Math.max(1, (zy1 - zy0) * photo.height);
  }
  // on garde toute la définition rendue par le modèle d'image (détails fins : points de croix, petites boules)
  const marge = 0.04, H = Math.max(1400, Math.min(2400, bh)), W = Math.max(64, Math.round(H * ratio));
  const out = document.createElement("canvas");
  out.width = Math.round(W * (1 + 2 * marge)); out.height = Math.round(H * (1 + 2 * marge));
  const g = out.getContext("2d")!;
  const p = d.getContext("2d")!.getImageData(0, 0, 1, 1).data;
  g.fillStyle = `rgb(${p[0]},${p[1]},${p[2]})`; g.fillRect(0, 0, out.width, out.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(d, x0, y0, bw, bh, W * marge, H * marge, W, H);
  return out;
}

/** Fiche de numérisation écrite par l'IA (GPT ou Claude) à partir du dessin net et de la photo. */
async function demanderFiche(designId: string, dessin: HTMLCanvasElement, photo: HTMLCanvasElement, modele: "gpt" | "claude", largeurCm: number): Promise<FicheEl[]> {
  try {
    const r = await fetch("/api/ia", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ kind: "fiche", designId, modeleFiche: modele, widthCm: largeurCm, images: [
        { label: "1) Dessin net de la broderie :", data: jpegBase64(dessin, 0.9) },
        { label: "2) Photo d'origine :", data: jpegBase64(photo, 0.85) },
      ] }),
    });
    if (!r.ok) return [];
    return lireFiche(((await r.json()) as { elements?: unknown }).elements);
  } catch { return []; }
}
const MODELE_FICHE: "gpt" | "claude" = "claude";

const couleursDe = (formes: Forme[]) => [...new Set(formes.flatMap((f) => ("couleur" in f ? [f.couleur] : [])))];

/** Numérisation géométrique (comme Claude à la main) : Claude décrit les formes, le logiciel les ajuste au pixel
 *  et dessine le motif parfait, dans le même cadre que la photo. null si la broderie n'est pas géométrique. */
async function dessinGeometrique(designId: string, photo0: HTMLCanvasElement, cadreMm: number, onEtape: (e: Etape) => void, progression: number): Promise<{ cv: HTMLCanvasElement; fondCv: HTMLCanvasElement; couleurs: string[]; formes: Forme[]; k: number; corrections: string[] } | null> {
  onEtape({ message: "L'IA mesure les formes de la broderie…", progression });
  try {
    const W = photo0.width, H = photo0.height;
    const appel = async (corps: Record<string, unknown>) => {
      const r = await fetch("/api/ia", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ kind: "geometrie", designId, W, H, ...corps }),
      });
      if (!r.ok) return null;
      return JSON.parse((await r.text()).trim()) as { geometrique?: boolean; formes?: unknown; corrections?: string[] };
    };
    const j = await appel({ images: [
      { label: `Photo de la broderie (${W}×${H} px) :`, data: jpegBase64(photo0, 0.9) },
      { label: "Même photo avec quadrillage gradué en pixels :", data: jpegBase64(gridded(photo0), 0.85) },
      ...zooms(photo0),
    ] });
    if (!j?.geometrique) return null;
    let formes = lireFormes(j.formes);
    if (formes.length < 3) return null;
    const img0: Img = { data: photo0.getContext("2d")!.getImageData(0, 0, W, H).data, width: W, height: H };
    const versCanvas = (d: Img) => {
      const cv = document.createElement("canvas");
      cv.width = d.width; cv.height = d.height;
      const id = cv.getContext("2d")!.createImageData(d.width, d.height); id.data.set(d.data); cv.getContext("2d")!.putImageData(id, 0, 0);
      return cv;
    };
    // fond du dessin : la teinte la plus éloignée de tous les fils
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const fondPour = (couleurs: string[]) => ["#efece6", "#1e1e1e", "#3a6ea5", "#9fd18b"].reduce((best, c) => {
      const d = (x: string) => Math.min(...couleurs.map((k) => Math.hypot(...rgb(x).map((v, i) => v - rgb(k)[i]!))));
      return d(c) > d(best) ? c : best;
    });
    const mmPx = cadreMm / W;
    const k = Math.min(8, mmPx / 0.12, 2400 / Math.max(W, H));
    // Autocorrection : Claude compare son dessin à la photo (superposition) et corrige sa liste, comme un numériseur relit son travail
    const corrections: string[] = [];
    for (let passe = 0; passe < 2; passe++) {
      onEtape({ message: passe ? "L'IA revérifie son dessin…" : "L'IA vérifie son dessin sur la photo…", progression });
      await pause();
      const f1 = ajuster(img0, formes);
      const d1 = deplier(f1);
      const apercu = versCanvas(dessiner(d1, W, H, 1, fondPour(couleursDe(d1)), 0.9 / mmPx));
      const sup = document.createElement("canvas");
      sup.width = W; sup.height = H;
      const g = sup.getContext("2d")!; g.drawImage(photo0, 0, 0); g.globalAlpha = 0.5; g.drawImage(apercu, 0, 0);
      const c = await appel({ formes: f1, images: [
        { label: `Photo de la broderie (${W}×${H} px) :`, data: jpegBase64(photo0, 0.9) },
        { label: "Dessin produit par ta liste (même cadre) :", data: jpegBase64(apercu, 0.9) },
        { label: "Superposition : dessin à 50 % sur la photo :", data: jpegBase64(sup, 0.9) },
      ] });
      const f2 = c?.formes ? lireFormes(c.formes) : [];
      const faites = (c?.corrections ?? []).filter((x) => x && !/^aucune/i.test(x));
      if (f2.length < 3 || !faites.length) { formes = f1; break; }
      corrections.push(...faites);
      formes = f2;
      if (passe === 1) formes = ajuster(img0, formes);
    }
    onEtape({ message: "Dessin parfait des formes…", progression });
    await pause();
    const f1 = deplier(formes);
    const couleurs = couleursDe(f1);
    const fond = fondPour(couleurs);
    // dessin complet pour la validation du client ; surfaces seules pour le tracé (traits et arcs posés en vecteurs)
    const cv = versCanvas(dessiner(f1, W, H, k, fond, 0.9 / mmPx));
    const fondCv = versCanvas(dessiner(surfaces(f1), W, H, k, fond));
    return { cv, fondCv, couleurs, formes: f1, k, corrections };
  } catch { return null; }
}

/** Propose le dessin reconstitué au client (2 essais au plus). Renvoie le dessin accepté, ou null pour garder la photo. */
async function dessinValide(designId: string, cv: HTMLCanvasElement, nom: string, valider: Validation, onEtape: (e: Etape) => void, progression: number, zones: [number, number, number, number][] = []): Promise<HTMLCanvasElement | null> {
  for (let essai = 0; essai < 2; essai++) {
    onEtape({ message: `L'IA reconstitue le dessin exact (${NOMS_EMPLACEMENTS[nom] ?? nom})… environ 1 minute`, progression });
    const d0 = await reconstituer(designId, cv, `Embroidery location: ${NOMS_EMPLACEMENTS[nom] ?? nom}.`);
    if (!d0) return null;
    const d = auxProportions(d0, zones, cv);
    onEtape({ message: "Vérifiez le dessin reconstitué…", progression });
    const rep = await valider(cv, d, nom);
    if (rep === "dessin") return d;
    if (rep === "photo") return null;
  }
  return null;
}

export async function numeriser(photoEntiere: HTMLCanvasElement, largeurCm: number, titre: string, onEtape: (e: Etape) => void, tissu?: string, valider?: Validation, moteur?: MoteurNumerisation, inclurePoches = false): Promise<Resultat> {
  // 1. L'IA repère la broderie : on ne garde que le motif (pas le vêtement, le mannequin, le fond)
  onEtape({ message: "L'IA repère la broderie sur la photo…", progression: 0.05 });
  const atelier = moteurDepuisAdresse("") === "atelier"; // aucun choix client ne réactive le moteur archivé
  if (atelier && !valider) throw Error("La validation du dessin est obligatoire.");
  const emplacements = await reperer(photoEntiere, atelier, inclurePoches);
  const principal = emplacements[0]!;
  const photo0 = principal.cv;
  let zones = principal.zones;
  // échelle commune : la largeur demandée est celle du motif principal ; les autres emplacements gardent
  // la même échelle (mm par pixel de la photo) pour être brodés à la bonne taille
  // La largeur saisie est celle de la plus grande pièce brodée (plastron, ou poche quand le devant n'est qu'une patte).
  const reference = emplacements.reduce((x, e) => (e.largeurPx > x.largeurPx ? e : x), principal);
  const mmParPx = (largeurCm * 10) / Math.max(1, reference.largeurPx);
  let cadreMm = mmParPx * principal.cadrePx; // largeur réelle du recadrage (motifs + marge)
  if(atelier&&valider){
    if(emplacements.length>6)throw Error("Plus de six emplacements : recadrez une partie du vêtement.");
    // Le plan Atelier contient ses propres couleurs. Pas de segmentation ni d’appel IA redondant pour les fils.
    const a=await appelIA({kind:"fils",moteur:"atelier",title:titre,widthCm:largeurCm,images:[{label:"Photo de la broderie",data:jpegBase64(photo0,0.8)}]});
    if(!a.designId)throw Error("Impossible de démarrer la numérisation.");
    return numeriserAtelier(a.designId,emplacements,largeurCm,mmParPx,titre,onEtape,valider,tissu);
  }

  onEtape({ message: "Lecture des couleurs de la photo…", progression: 0.12 });
  await pause();
  let photo = aLaBonneTaille(photo0, cadreMm / 10);
  let img: Img = { data: photo.getContext("2d")!.getImageData(0, 0, photo.width, photo.height).data, width: photo.width, height: photo.height };
  let { carte, groupes, lab } = regrouper(img);
  let choix = choixAuto(groupes);

  onEtape({ message: "L'IA choisit les fils et écarte le tissu…", progression: 0.2 });
  const a = await appelIA({
    kind: "fils", ...(atelier ? { moteur: "atelier" } : {}), title: titre, widthCm: largeurCm, groupes: palette(groupes), proposition: choix,
    images: [
      { label: "Photo de la broderie :", data: jpegBase64(photo0, 0.85) },
      { label: "Carte des fils proposée (blanc = tissu) :", data: jpegBase64(imageCarte(img, carte, choix), 0.85) },
    ],
  });
  const designId = a.designId;
  // Parcours historique conservé dans le code, hors service.
  try {
    const j = extractJson(a.text) as { fils?: Record<string, string> };
    const ia: Choix = {};
    for (const g of groupes) {
      const v = String(j.fils?.[g.index] ?? "").toLowerCase();
      ia[g.index] = v === "fond" || /^#[0-9a-f]{6}$/.test(v) ? v : choix[g.index]!;
    }
    if (Object.values(ia).some((v) => v !== "fond")) choix = ia;
  } catch { /* réponse IA inexploitable : on garde la proposition automatique */ }

  // 1 bis. Dessin reconstitué par l'IA d'image, validé par le client : le tracé se fait alors sur ce dessin net
  const filsIA = [...new Set(Object.values(choix).filter((v) => v !== "fond"))];
  let reconstitue = false;
  // 1 bis a. Broderie géométrique (cercles, arcs, traits) : formes décrites par Claude, ajustées au pixel, dessin parfait
  let essayerGPT = !!valider;
  let geoTraits: Plan["elements"] = [];
  let geoCorrections: string[] = [];
  let geoActif = false;
  if (valider) {
    const geo = await dessinGeometrique(designId, photo0, cadreMm, onEtape, 0.24);
    if (geo) {
      onEtape({ message: "Vérifiez le dessin…", progression: 0.26 });
      const rep = await valider(photo0, geo.cv, principal.nom);
      if (rep === "dessin") {
        reconstitue = true; essayerGPT = false;
        zones = [];
        photo = geo.fondCv; // même cadre que la photo : cadreMm inchangé
        geoTraits = traitsEnVecteurs(geo.formes, geo.k, cadreMm / geo.fondCv.width);
        geoCorrections = geo.corrections; geoActif = true;
        console.log("GEOMETRIE corrections", JSON.stringify(geo.corrections));
        img = { data: photo.getContext("2d")!.getImageData(0, 0, photo.width, photo.height).data, width: photo.width, height: photo.height };
        ({ carte, groupes, lab } = regrouper(img));
        choix = choixDepuisFils(groupes, geo.couleurs);
      } else if (rep === "photo") essayerGPT = false;
    }
  }
  if (valider && essayerGPT) {
    const d = await dessinValide(designId, photo0, principal.nom, valider, onEtape, 0.26, zones);
    if (d) {
      reconstitue = true;
      zones = []; // le dessin ne contient que la broderie
      cadreMm = largeurCm * 10 * 1.08;
      photo = aLaBonneTaille(d, cadreMm / 10);
      img = { data: photo.getContext("2d")!.getImageData(0, 0, photo.width, photo.height).data, width: photo.width, height: photo.height };
      ({ carte, groupes, lab } = regrouper(img));
      choix = filsIA.length ? choixDepuisFils(groupes, filsIA) : choixAuto(groupes);
      if (!Object.values(choix).some((v) => v !== "fond")) choix = choixAuto(groupes);
    }
  }

  // 2. Deux versions en parallèle : la mise au propre par l'IA (formes nettes) et le tracé direct du logiciel
  onEtape({ message: "Tracé fidèle des contours de la photo…", progression: 0.3 });
  const tissus = groupes.filter((g) => choix[g.index] === "fond" && g.part >= 0.05).map((g) => g.hex);
  // La géométrie vient TOUJOURS des pixels de la photo (fidélité). L'IA ne redessine plus le motif :
  // son dessin « au propre » s'écartait de l'original (test boubou bleu ciel). Elle guide seulement.
  const enCours: Promise<Plan | null> = MISE_AU_PROPRE_IA ? vectoriser(designId, photo0, largeurCm, tissus) : Promise.resolve(null);
  await pause();
  // dessin reconstitué (net) : seuil neutre fil/fond et pas de fermeture -> les doubles contours fins restent séparés
  // géométrique : les surfaces (disques, croissants) sont remplies d'un seul tenant jusqu'à 1,5 mm de large (pas de découpe en traits)
  let reglages: Reglages = reconstitue ? { symetrie: false, biais: 1, zones, net: true, ...(geoTraits.length || geoCorrections.length || geoActif ? { large: 1.5 } : {}) } : { symetrie: true, biais: BIAIS_FIL, zones };
  let planA = tracer(img, carte, choix, cadreMm, groupes, lab, reglages);
  if (geoTraits.length) planA = { ...planA, elements: [...planA.elements, ...geoTraits] };
  // Dessin net : l'IA écrit la fiche de numérisation (point par zone), le logiciel l'applique.
  // Mode comparatif (?comparatif=1) : fiche GPT et fiche Claude sur le même tracé, les deux résultats sont rendus.
  const comparatif = typeof location !== "undefined" && new URLSearchParams(location.search).get("comparatif") === "1";
  let planClaude: Plan | null = null;
  // Fiche de numérisation : seulement en mode comparatif (test du 9/12/2026 : sans fiche 7/10, fiche Claude 5/10, fiche GPT 4/10).
  if (reconstitue && comparatif) {
    onEtape({ message: comparatif ? "GPT et Claude écrivent la fiche de numérisation…" : "L'IA écrit la fiche de numérisation…", progression: 0.4 });
    const mmPx = cadreMm / photo.width;
    if (comparatif) {
      const [fg, fc] = await Promise.all([demanderFiche(designId, photo, photo0, "gpt", largeurCm), demanderFiche(designId, photo, photo0, "claude", largeurCm)]);
      console.log("COMPARATIF fiche GPT", JSON.stringify(fg));
      console.log("COMPARATIF fiche Claude", JSON.stringify(fc));
      planClaude = appliquerFiche(planA, fc, photo.width, photo.height, mmPx);
      planA = appliquerFiche(planA, fg, photo.width, photo.height, mmPx);
    } else {
      planA = appliquerFiche(planA, await demanderFiche(designId, photo, photo0, MODELE_FICHE, largeurCm), photo.width, photo.height, mmPx);
    }
  }
  const fA = planA.elements.length ? await fabriquer(planA, largeurCm, titre, tissu) : null;
  const planB = await enCours;
  const fB = planB ? await fabriquer(planB, largeurCm, titre, tissu).catch(() => null) : null;
  if (!fA && !fB) throw new Error("Aucune broderie trouvée sur la photo. Recadrez au plus près du motif.");

  // 3. L'IA compare chaque version à la photo et garde la plus fidèle
  onEtape({ message: "L'IA compare les versions à la photo…", progression: 0.55 });
  const [vA, vB] = await Promise.all([fA ? controler(designId, photo0, fA.cv) : null, fB ? controler(designId, photo0, fB.cv) : null]);
  const noteA = fA ? (vA?.note ?? 0) : -1, noteB = fB ? (vB?.note ?? 0) : -1;
  let methode: "ia" | "trace" = fB && noteB >= noteA ? "ia" : "trace";
  let plan = methode === "ia" ? planB! : planA;
  let { pattern, cv } = methode === "ia" ? fB! : fA!;
  let v = methode === "ia" ? vB : vA;
  let controle: Controle | null = v ? { ...v, passes: 1, corrige: geoCorrections.length ? [`dessin vérifié et corrigé par l'IA (${geoCorrections.length} correction${geoCorrections.length > 1 ? "s" : ""})`] : [], methode } : null;

  const compare: AutreEmplacement[] = [];
  if (planClaude) {
    const fC = await fabriquer(planClaude, largeurCm, titre, tissu);
    const vC = await controler(designId, photo0, fC.cv);
    console.log("COMPARATIF note GPT", v?.note, JSON.stringify(v?.defauts ?? []));
    console.log("COMPARATIF note Claude", vC?.note, JSON.stringify(vC?.defauts ?? []));
    compare.push({ nom: "methode_claude", largeurMm: largeurCm * 10, plan: planClaude, pattern: fC.pattern, stats: stats(fC.pattern), dst: new Blob([writeDST(fC.pattern) as BlobPart]), exp: new Blob([writeEXP(fC.pattern) as BlobPart]), apercu: await blob(fC.cv) });
  }
  if (planClaude) { /* comparaison équitable : pas de correction automatique */ }
  else if (methode === "ia" && v && (v.note ?? 0) < 9) {
    // 4a. l'IA corrige son propre plan en le voyant superposé à la photo
    onEtape({ message: "L'IA corrige les écarts avec la photo…", progression: 0.7 });
    const planC = await vectoriser(designId, photo0, largeurCm, tissus, plan, cv);
    const fC = planC ? await fabriquer(planC, largeurCm, titre, tissu).catch(() => null) : null;
    if (planC && fC) {
      const vC = await controler(designId, photo0, fC.cv);
      if (!vC || vC.note === null || v.note === null || vC.note >= v.note) {
        plan = planC; pattern = fC.pattern; cv = fC.cv;
        controle = { ...(vC ?? v), passes: 2, corrige: ["écarts avec la photo corrigés par l'IA"], methode };
      }
    }
  } else if (methode === "trace" && v && !reconstitue) {
    // 4b. tracé direct : l'IA règle le logiciel qui refait le tracé
    const biais = reglages.biais ?? BIAIS_FIL;
    const suivant: Reglages = { zones, symetrie: v.symetrie && !reconstitue, perles: v.rendu === "perles" && v.photo_suffisante !== false, biais: v.finesse === "plus_fin" ? biais * 1.7 : v.finesse === "plus_plein" ? biais / 1.5 : biais };
    const change = suivant.biais !== biais || suivant.symetrie !== reglages.symetrie || !!suivant.perles !== !!reglages.perles;
    if (change && (v.note ?? 0) < 9) {
      onEtape({ message: "Correction automatique du tracé…", progression: 0.72 });
      await pause();
      const plan2 = tracer(img, carte, choix, cadreMm, groupes, lab, suivant);
      if (plan2.elements.length) {
        const f2 = await fabriquer(plan2, largeurCm, titre, tissu);
        onEtape({ message: "Nouveau contrôle après correction…", progression: 0.82 });
        const v2 = await controler(designId, photo0, f2.cv);
        if (!v2 || v2.note === null || v.note === null || v2.note >= v.note) {
          const quoi: string[] = [];
          if (suivant.perles && !reglages.perles) quoi.push("rendu perlé comme l'original");
          if (v.finesse === "plus_fin") quoi.push("détails fins mieux séparés");
          if (v.finesse === "plus_plein") quoi.push("traits et perles manquants rajoutés");
          if (suivant.symetrie !== reglages.symetrie) quoi.push("symétrie ajustée");
          plan = plan2; pattern = f2.pattern; cv = f2.cv; reglages = suivant;
          controle = { ...(v2 ?? v), passes: 2, corrige: quoi, methode };
        }
      }
    }
  }
  void methode;

  // Autres emplacements (manches, dos…) : même méthode fidèle, mêmes réglages, même échelle
  const autres: AutreEmplacement[] = [...compare];
  for (const [k, e] of emplacements.slice(1).entries()) {
    onEtape({ message: `Broderie ${NOMS_EMPLACEMENTS[e.nom] ?? e.nom} (${k + 2}/${emplacements.length})…`, progression: 0.86 });
    await pause();
    try {
      let mmCadre = mmParPx * e.cadrePx;
      const mmMotif = mmParPx * e.largeurPx;
      let source = e.cv, zonesE = e.zones, netE = false;
      // même méthode que le motif principal : dessin géométrique de Claude (formes, motifs répétés), sinon dessin GPT
      let geoE: Plan["elements"] = [], geoOk = false, filsE: string[] | null = null;
      if (reconstitue && valider && geoActif) {
        const g = await dessinGeometrique(designId, e.cv, mmCadre, onEtape, 0.86);
        if (g && (await valider(e.cv, g.cv, e.nom)) === "dessin") {
          source = g.fondCv; zonesE = []; netE = true; geoOk = true;
          geoE = traitsEnVecteurs(g.formes, g.k, mmCadre / g.fondCv.width); filsE = g.couleurs;
        }
      }
      if (reconstitue && valider && !geoOk) {
        const d = await dessinValide(designId, e.cv, e.nom, valider, onEtape, 0.86, e.zones);
        if (d) { source = d; zonesE = []; mmCadre = mmMotif * 1.08; netE = true; }
      }
      const ph = aLaBonneTaille(source, mmCadre / 10);
      const im: Img = { data: ph.getContext("2d")!.getImageData(0, 0, ph.width, ph.height).data, width: ph.width, height: ph.height };
      const rg = regrouper(im);
      const filsPrincipaux = [...new Set(Object.values(choix).filter((v) => v !== "fond"))];
      const pl0 = tracer(im, rg.carte, filsE ? choixDepuisFils(rg.groupes, filsE) : filsPrincipaux.length ? choixDepuisFils(rg.groupes, filsPrincipaux) : choixAuto(rg.groupes), mmCadre, rg.groupes, rg.lab, netE ? { ...reglages, zones: zonesE, net: true, biais: 1, symetrie: false, ...(geoOk ? { large: 1.5 } : {}) } : { ...reglages, zones: zonesE, net: false, biais: reglages.net ? BIAIS_FIL : (reglages.biais ?? BIAIS_FIL), symetrie: reglages.net ? true : reglages.symetrie !== false });
      const pl: Plan = geoE.length ? { ...pl0, elements: [...pl0.elements, ...geoE] } : pl0;
      if (!pl.elements.length) continue;
      const f = await fabriquer(pl, mmMotif / 10, `${titre} ${NOMS_EMPLACEMENTS[e.nom] ?? e.nom}`, tissu);
      autres.push({ nom: e.nom, largeurMm: mmMotif, plan: pl, pattern: f.pattern, stats: stats(f.pattern), dst: new Blob([writeDST(f.pattern) as BlobPart]), exp: new Blob([writeEXP(f.pattern) as BlobPart]), apercu: await blob(f.cv) });
    } catch { /* un emplacement raté n'empêche pas les autres */ }
  }

  onEtape({ message: "Création du fichier machine…", progression: 0.9 });
  const st = stats(pattern);
  const dst = new Blob([writeDST(pattern) as BlobPart], { type: "application/octet-stream" });
  const exp = new Blob([writeEXP(pattern) as BlobPart], { type: "application/octet-stream" });
  const apercu = await blob(cv);
  const source = await blob(photo, "image/jpeg", 0.85);

  const fd = new FormData();
  fd.append("designId", designId);
  fd.append("dst", dst, "broderie.dst");
  fd.append("exp", exp, "broderie.exp");
  fd.append("preview", apercu, "apercu.png");
  fd.append("source", source, "photo.jpg");
  fd.append("stats", JSON.stringify(st));
  fd.append("plan", JSON.stringify(plan));
  if (controle) { controle.reconstitue = reconstitue; fd.append("controle", JSON.stringify({ ...controle, reglages })); }
  fd.append("emplacements", JSON.stringify([{ nom: principal.nom }, ...autres.map((a) => ({ nom: a.nom, stats: a.stats }))]));
  autres.forEach((a, i) => {
    fd.append(`dst_${i + 1}`, a.dst, `${a.nom}.dst`);
    fd.append(`exp_${i + 1}`, a.exp, `${a.nom}.exp`);
    fd.append(`preview_${i + 1}`, a.apercu, `${a.nom}.png`);
  });
  const res = await envoyerBroderie(fd);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Enregistrement impossible.");

  onEtape({ message: "Terminé", progression: 1 });
  return { designId, plan, pattern, stats: st, dst, exp, apercu, apercuUrl: URL.createObjectURL(apercu), controle, emplacement: compare.length ? "methode_gpt" : principal.nom, autres, largeurMm: largeurCm * 10 };
}

/** Le nouveau parcours ne repasse jamais par un tracé de pixels après validation. */
async function numeriserAtelier(designId: string, emplacements: Emplacement[], largeurCm: number, mmParPx: number, titre: string, onEtape: (e: Etape) => void, valider: Validation, tissu?: string): Promise<Resultat> {
  const fichiers: AutreEmplacement[] = [];
  let controle: Controle | null = null;
  const ignores:string[]=[];
  const palette:string[]=[];
  for (const [i, e] of emplacements.entries()) {
   // Une zone secondaire (poche, manche…) qui échoue ne fait jamais perdre la zone principale déjà validée.
   try {
    const W = e.cv.width, H = e.cv.height;
    const progression = 0.24 + 0.58 * i / emplacements.length;
    const largeurMm = mmParPx * e.largeurPx; // échelle commune, calée sur la plus grande pièce
    let plan: Plan | null = null;
    let methodePerles: InfoPerles | null = null;
    const images=vuesAtelier(e.cv);
    let indications="";
    // 0. Broderie sur grille (perles, point de croix) : reconstruction géométrique case par case,
    //    méthode BRD-030 (voir docs/WORKFLOW_RECONSTRUCTION_PERLES.md). Sans IA, contrôlée contre la photo.
    //    Si le client la refuse, on repasse par le dessin de l'IA.
    if(!plan){
      const rp=(()=>{try{const d=e.cv.getContext("2d")!.getImageData(0,0,W,H);return numeriserPerles(d.data,W,H);}catch(err){console.warn("Relevé sur grille indisponible",err);return null;}})();
      if(rp&&perlesFiables(rp.info)){
        onEtape({message:`Broderie perlée : ${rp.info.perles.toLocaleString("fr-FR")} perles relevées case par case…`,progression});
        await pause();
        const reponse=await valider(e.cv,dessinAtelier(rp.plan,W,H),e.nom);
        if(reponse==="dessin"){plan=rp.plan;methodePerles=rp.info;}
        else if(reponse==="photo")throw Error("Dessin refusé. Aucun fichier fabriqué.");
        else indications="Le client a refusé le relevé automatique des perles : dessine le motif fidèlement.";
      }
    }
    // Calque exact (briques, remplissages, satins, pétales) : relevé sur la photo, instantané, sans IA.
    // Sa fidélité est mesurée contre la photo ; s'il suffit, il est proposé directement (aucun appel IA).
    // Sinon l'IA dessine, et le plus fidèle des deux est proposé au tailleur.
    const mmCrop=mmParPx*e.cadrePx/W;
    const calque=plan?null:(()=>{try{const d=e.cv.getContext("2d")!.getImageData(0,0,W,H);return calquerUniversel(d.data,W,H,{mmParPx:mmCrop});}catch(err){console.warn("Calque indisponible",err);return null;}})();
    const masquePhoto=calque?Uint8Array.from(calque.etiquettes,v=>v?1:0):null;
    const fidelite=(pl:Plan)=>{if(!masquePhoto)return 0;try{const d=dessinAtelier(pl,W,H,true).getContext("2d")!.getImageData(0,0,W,H).data;const m=new Uint8Array(W*H);for(let k=0;k<m.length;k++)m[k]=d[k*4+3]!>=96?1:0;return recouvrement(masquePhoto,m).score;}catch{return 0;}};
    const scoreCalque=calque?fidelite(calque.plan):0;
    let calqueRefuse=false;
    if(calque&&scoreCalque>=CALQUE_SUFFISANT){
      onEtape({message:"Calque exact de la broderie sur la photo…",progression});
      await pause();
      let mimetisme:InfoMimetisme|undefined;
      try{mimetisme=ajusterMimetisme(e.cv,calque.plan).info;}catch{/* mesure facultative */}
      const reponse=await valider(e.cv,dessinAtelier(calque.plan,W,H),e.nom,mimetisme);
      if(reponse==="dessin")plan=calque.plan;
      else if(reponse==="photo")throw Error("Dessin refusé. Aucun fichier fabriqué.");
      else{calqueRefuse=true;indications="Le client a refusé le calque automatique : dessine le motif fidèlement.";}
    }
    if(!plan){
    // Étape « comprendre avant de dessiner » : inventaire écrit des éléments, transmis ensuite au dessin.
    // Facultatif : en cas d'échec, le dessin se fait sans inventaire, comme avant.
    onEtape({message:"L'IA fait l'inventaire des éléments du motif…",progression});
    let inventaire="";
    try{
      const ri=await fetch("/api/ia",{method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${await token()}`},
        body:JSON.stringify({kind:"inventaire",moteur:"atelier",designId,W,H,widthCm:mmParPx*e.cadrePx/10,images})});
      if(ri.ok){const x=JSON.parse((await ri.text()).trim()) as {inventaire?:unknown};if(x.inventaire)inventaire=JSON.stringify(x.inventaire).slice(0,6000);}
    }catch{/* inventaire facultatif */}
    // Autocorrection : jusqu'à 2 passes automatiques (contrôle IA, mesure zone par zone), le meilleur dessin
    // mesuré est gardé ; le client ne voit que le résultat.
    let meilleur:{candidat:Plan;dessin:HTMLCanvasElement;mimetisme:InfoMimetisme|undefined;f1:number}|null=null;
    const pixelsPhoto=e.cv.getContext("2d")!.getImageData(0,0,W,H).data;
    for (let essai = 0; essai < 3; essai++) {
      onEtape({message: essai?"L'IA corrige les zones où le dessin s'écarte de la photo…":"L'IA analyse et redessine chaque motif…", progression: progression + (essai ? 0.25 : 0.06) * 0.58 / emplacements.length});
      let j:{atelier?:unknown;erreur?:string;reprendre?:boolean};
      try{
        const r=await fetch("/api/ia",{
          method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${await token()}`},
          body:JSON.stringify({kind:"geometrie",moteur:"atelier",designId,W,H,widthCm:mmParPx*e.cadrePx/10,...(essai?{formes:[],consigne:indications}:{}),...(inventaire?{inventaire}:{}),images})
        });
        const raw=await r.text();
        if(!r.ok){let msg="Reconstruction temporairement indisponible ("+r.status+").";try{msg=JSON.parse(raw).error??msg;}catch{/* réponse non JSON */}throw Error(msg);}
        try{j=JSON.parse(raw.trim());}catch{throw Error("Connexion interrompue pendant la reconstruction. Vérifiez vos fichiers et vos crédits avant de réessayer.");}
      }catch(e){throw erreurEtape(e,"la reconstruction");}
      if(!j.atelier){if(!essai&&j.reprendre){indications="La première analyse n’a pas fourni de plan exploitable : utilise les contours, copies et symétries visibles.";continue;}throw Error(j.erreur || "La reconstruction n’a pas abouti.");}
      let candidat = lirePlanAtelier(j.atelier,W,H,mmParPx*e.cadrePx/W);
      // Mode trace (banc d'essai interne, activé seulement par localStorage « brodia_trace ») :
      // photo recadrée + dessin IA conservés pour travailler la correction hors ligne.
      try{if(typeof localStorage!=="undefined"&&localStorage.getItem("brodia_trace")==="1"){
        const im=e.cv.toDataURL("image/jpeg",0.95);
        void fetch("/api/ia",{method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${await token()}`},
          body:JSON.stringify({kind:"echec",moteur:"atelier",designId,erreur:`TRACE ${e.nom} essai ${essai}`,images:[{label:"trace",data:images[0]!.data}],plan:{W,H,mmCrop:mmParPx*e.cadrePx/W,nom:e.nom,plan:candidat,photo:im}})}).catch(()=>{});
      }}catch{/* trace facultative */}
      // Recalage : chaque forme de l'IA est recalée sur la photo (épaisseur, longueur, position), même
      // correction pour toutes les copies d'un motif. Aucune forme ajoutée ni retirée.
      onEtape({message:"Recalage du dessin sur la photo…",progression});
      await pause();
      try{const d=e.cv.getContext("2d")!.getImageData(0,0,W,H);const rc=recalerPlan(candidat,d.data,W,H);if(rc)candidat=rc.plan;}catch(err){console.warn("Recalage indisponible",err);}
      let mimetisme:InfoMimetisme|undefined;
      onEtape({message:"Calque intelligent : mesure des contours sur la photo…",progression});
      await pause();
      try {
        const ajuste=ajusterMimetisme(e.cv,candidat);
        candidat=ajuste.plan;mimetisme=ajuste.info;
      } catch(e) { console.warn("Mesure du calque indisponible",e); }
      let dessin=dessinAtelier(candidat,W,H);
      // Mesure objective zone par zone (grille 3 × 3) : où il manque du fil, où il y a des traits en trop
      let diag:Diagnostic|null=null;
      try{const d=dessinAtelier(candidat,W,H,true).getContext("2d")!.getImageData(0,0,W,H).data;const m=new Uint8Array(W*H);for(let k=0;k<m.length;k++)m[k]=d[k*4+3]!>=96?1:0;diag=diagnostiquerDessin(pixelsPhoto,W,H,m);}catch(err){console.warn("Diagnostic indisponible",err);}
      if(diag&&(!meilleur||diag.f1>meilleur.f1))meilleur={candidat,dessin,mimetisme,f1:diag.f1};
      // Audit de fidélité du premier plan, avant validation humaine.
      if(!essai){
        onEtape({message:"Vérification de la fidélité du dessin…",progression});
        const audit=await controler(designId,e.cv,dessin,true,true);
        if(correctionUtile(audit?.note,audit?.photo_suffisante)){indications=(audit?.defauts??[]).join("; ").slice(0,800)||"Vérifie les contours et motifs répétés dans les zones moins lisibles.";continue;}
        // Mesure objective : trop de fil visible sur la photo n'est pas recouvert par le dessin.
        if(typeof mimetisme?.couverture==="number"&&mimetisme.couverture<COUVERTURE_MIN){
          indications=`Le dessin ne recouvre que ${Math.round(mimetisme.couverture*100)} % du fil visible sur la photo. Les zones PLEINES de la photo (remplissages, point de croix, motifs faits de petits carrés en escalier, bandes larges) doivent être des surfaces tatami fermées qui couvrent toute la zone, en suivant exactement ses marches, avec des trous pour les vides ; jamais un simple contour. Vérifie aussi qu'aucun motif n'a été oublié et que le cadre est à sa vraie position.`;
          continue;
        }
      }
      if(essai<2&&diag&&diag.f1<0.7&&diag.consignes.length){
        indications=("Mesure objective du dessin comparé au fil de la photo, zone par zone : "+diag.consignes.join(" ; ")+". Corrige uniquement ces zones, garde le reste à l'identique.").slice(0,1200);
        continue;
      }
      // le meilleur dessin mesuré des passes est proposé
      if(meilleur&&meilleur.candidat!==candidat){candidat=meilleur.candidat;dessin=meilleur.dessin;mimetisme=meilleur.mimetisme;}
      // le plus fidèle des deux (dessin IA ou calque exact) est proposé
      let aValider=dessin;
      if(CALQUE_EN_CONCURRENCE&&calque&&!calqueRefuse&&scoreCalque>fidelite(candidat)+0.03){candidat=calque.plan;aValider=dessinAtelier(candidat,W,H);try{mimetisme=ajusterMimetisme(e.cv,candidat).info;}catch{/* facultatif */}}
      onEtape({message:"Validez la reconstruction du motif…",progression});
      const reponse = await valider(e.cv,aValider,e.nom,mimetisme);
      if(reponse === "dessin"){ plan = candidat; break; }
      if(calque&&candidat===calque.plan)calqueRefuse=true;
      if(reponse === "photo") throw Error("Dessin refusé. Aucun fichier fabriqué.");
      indications="Le client souhaite un dessin plus fidèle. Vérifie la forme exacte, les épaisseurs, les courbures, les écarts entre contours et le nombre des détails, notamment les répétitions. Ne stylise pas le motif.";
    }
    }
    if(!plan) throw Error("Le dessin n'a pas été validé. Aucun fichier fabriqué.");
    onEtape({message:"Calcul du satin, des remplissages et des points d'arrêt…",progression:progression+0.03});
    await pause();
    // Mêmes bobines pour toutes les pièces d'un vêtement : la patte et la poche doivent être assorties.
    const valide=assortirFils(plan,palette);
    for(const el of valide.elements){const c=el.color.toLowerCase();if(!palette.includes(c))palette.push(c);}
    let f:Awaited<ReturnType<typeof fabriquer>>;
    try{
      // perles : l'échelle vient de la photo (mm par pixel), le plan va de centre à centre des perles
      const largeurPlan=methodePerles?(()=>{const [x0,,x1]=planBounds(valide);return (x1-x0)*mmCrop;})():largeurMm;
      f = await fabriquer(valide,largeurPlan/10,titre,tissu);
      const d = diagnostiquer(f.pattern);
      if(!d.points || d.pointMaxMm > 7.5 || d.pointsTropLongs || d.pointsFlottants || d.empilements > 20) throw Error(`Contrôle machine : motif trop dense ou points trop longs (point max ${d.pointMaxMm} mm, ${d.pointsTropLongs} trop longs, ${d.pointsFlottants} flottants, ${d.empilements} empilements). Recadrez ou changez la taille.`);
    }catch(err){
      // Dessin validé mais fichier impossible : journalisé avec le dessin pour être reproduit et corrigé.
      const erreur=err instanceof Error?(err.message+"\n"+(err.stack??"")).slice(0,500):String(err);
      void fetch("/api/ia",{method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${await token()}`},body:JSON.stringify({moteur:"atelier",kind:"echec",designId,erreur,plan:valide,images:[]})}).catch(()=>{});
      throw err;
    }
    // Ne jamais confondre l'audit du dessin avec le contrôle du fichier machine.
    // Contrôle qualité par l'IA retiré (décision du fondateur du 27/12/2026 : notes peu fiables) ;
    // on garde une mesure objective du fichier comparé à la photo, sans appel IA.
    if(i===0){
      let mesure:Mesure|undefined;
      try{mesure=mesurerRendu(pixelsCrop(e.cv),W,H,f.pattern);}catch{/* mesure facultative */}
      controle={note:null,defauts:[],finesse:"ok",symetrie:true,passes:1,corrige:[],reconstitue:true,methode:methodePerles?"perles":"ia",...(mesure?{mesure}:{}),...(methodePerles?{perles:{pas:methodePerles.pas,perles:methodePerles.perles,lignes:methodePerles.lignes,formes:methodePerles.formes,score:methodePerles.score}}:{})};
    }
    fichiers.push({nom:e.nom,largeurMm,plan,pattern:f.pattern,stats:stats(f.pattern),dst:new Blob([writeDST(f.pattern) as BlobPart],{type:"application/octet-stream"}),exp:new Blob([writeEXP(f.pattern) as BlobPart],{type:"application/octet-stream"}),apercu:await blob(apercuLeger(f.cv))});
   } catch (err) {
    if (i === 0 || /refusé/i.test(err instanceof Error ? err.message : "")) throw err;
    ignores.push(e.nom);
    console.warn("Zone secondaire ignorée", e.nom, err);
   }
  }
  if (ignores.length) onEtape({ message: `Zone(s) secondaire(s) non reconstruites, ignorées : ${ignores.join(", ")}.`, progression: 0.92 });
  const premier=fichiers[0]!, autres=fichiers.slice(1);
  const fd=new FormData();
  fd.append("designId",designId);
  fd.append("dst",premier.dst,"broderie.dst");fd.append("exp",premier.exp,"broderie.exp");
  fd.append("preview",premier.apercu,"apercu.png");fd.append("source",await blob(apercuLeger(emplacements[0]!.cv,1600),"image/jpeg",0.85),"photo.jpg");
  fd.append("stats",JSON.stringify(premier.stats));fd.append("plan",JSON.stringify(premier.plan));
  if(controle)fd.append("controle",JSON.stringify(controle));
  fd.append("emplacements",JSON.stringify([{nom:premier.nom},...autres.map(a=>({nom:a.nom,stats:a.stats}))]));
  autres.forEach((a,i)=>{fd.append(`dst_${i+1}`,a.dst,`${a.nom}.dst`);fd.append(`exp_${i+1}`,a.exp,`${a.nom}.exp`);fd.append(`preview_${i+1}`,a.apercu,`${a.nom}.png`);});
  onEtape({message:"Enregistrement des fichiers machine…",progression:0.94});
  const res=await envoyerBroderie(fd);
  if(!res.ok)throw Error((await res.json().catch(()=>({}))).error??"Enregistrement impossible.");
  onEtape({message:"Terminé",progression:1});
  return {designId,plan:premier.plan,pattern:premier.pattern,stats:premier.stats,dst:premier.dst,exp:premier.exp,apercu:premier.apercu,apercuUrl:URL.createObjectURL(premier.apercu),controle,emplacement:premier.nom,autres,largeurMm:premier.largeurMm};
}

export function telecharger(b: Blob, nom: string) {
  const url = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ---------------------------------------------------------------- Admin : ajout direct à la bibliothèque (sans IA, sans crédit)
export type Analyse = { img: Img; carte: Int16Array; groupes: ReturnType<typeof regrouper>["groupes"]; lab: Float32Array; choix: Choix };

export async function analyserCouleurs(photo0: HTMLCanvasElement, largeurCm = 15): Promise<Analyse> {
  await pause();
  const photo = aLaBonneTaille(photo0, largeurCm);
  const img: Img = { data: photo.getContext("2d")!.getImageData(0, 0, photo.width, photo.height).data, width: photo.width, height: photo.height };
  const { carte, groupes, lab } = regrouper(img);
  return { img, carte, groupes, lab, choix: choixAuto(groupes) };
}

export async function tracerModele(a: Analyse, choix: Choix, largeurCm: number, titre: string, tissu?: string, reglages: Reglages = {}) {
  await pause();
  const plan = tracer(a.img, a.carte, choix, largeurCm * 10, a.groupes, a.lab, reglages);
  if (!plan.elements.length) throw new Error("Aucune zone brodée : vérifiez les couleurs marquées « tissu ».");
  const { pattern, cv } = await fabriquer(plan, largeurCm, titre, tissu);
  return { plan, pattern, stats: stats(pattern), cv };
}

// ---------------------------------------------------------------- Retouches après numérisation (sans IA, sans crédit)
/** Refabrique le fichier d'un plan retouché, vérifie qu'il reste brodable et remplace les fichiers enregistrés. */
export async function enregistrerRetouche(designId: string, plan: Plan, largeurMm: number, titre: string, tissu?: string) {
  const f = await fabriquer(plan, largeurMm / 10, titre, tissu);
  const d = diagnostiquer(f.pattern);
  if (!d.points || d.pointMaxMm > 7.5 || d.pointsTropLongs || d.pointsFlottants || d.empilements > 20) throw Error("Contrôle machine : après retouche, le motif a des points trop longs ou empilés. Essayez une autre taille ou moins d'allègement.");
  const st = stats(f.pattern);
  const dst = new Blob([writeDST(f.pattern) as BlobPart], { type: "application/octet-stream" });
  const exp = new Blob([writeEXP(f.pattern) as BlobPart], { type: "application/octet-stream" });
  const apercu = await blob(f.cv);
  const fd = new FormData();
  fd.append("designId", designId); fd.append("retouche", "1");
  fd.append("dst", dst, "broderie.dst"); fd.append("exp", exp, "broderie.exp"); fd.append("preview", apercu, "apercu.png");
  fd.append("stats", JSON.stringify(st)); fd.append("plan", JSON.stringify(plan));
  const res = await envoyerBroderie(fd);
  if (!res.ok) throw Error((await res.json().catch(() => ({}))).error ?? "Enregistrement impossible.");
  return { plan, pattern: f.pattern, stats: st, dst, exp, apercu, apercuUrl: URL.createObjectURL(apercu), largeurMm };
}
