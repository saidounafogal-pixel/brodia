/** Orchestration côté navigateur : photo -> tracé direct (IA pour les fils) -> points -> DST/EXP -> enregistrement. */
import { supabase } from "@/integrations/supabase/client";
import { extractJson } from "./prompts";
import { regrouper, choixAuto, tracer, carteFils, palette, BIAIS_FIL, type Img, type Choix, type Reglages } from "./tracer";
import { sanitize, buildDesign, policesDuPlan, type Plan } from "./plan";
import { chargerPolices } from "./fonts";
import { stats, type Pattern } from "./design";
import { writeDST, writeEXP } from "./formats";
import { renderPattern, jpegBase64 } from "./render";

export type Etape = { message: string; progression: number };
export type Resultat = {
  designId: string; plan: Plan; pattern: Pattern; stats: ReturnType<typeof stats>;
  dst: Blob; exp: Blob; apercu: Blob; apercuUrl: string;
  controle: Controle | null;
};
/** Verdict du contrôle qualité par l'IA (elle règle le logiciel, elle ne dessine pas). */
export type Controle = { note: number | null; defauts: string[]; finesse: "plus_fin" | "plus_plein" | "ok"; symetrie: boolean; rendu?: "perles" | "plein"; passes: number; corrige: string[]; reglages?: Reglages };

async function controler(designId: string, photo: HTMLCanvasElement, rendu: HTMLCanvasElement): Promise<Omit<Controle, "passes" | "corrige"> | null> {
  try {
    const r = await fetch("/api/ia", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ kind: "controle", designId, images: [
        { label: "1) Photo de la broderie d'origine :", data: jpegBase64(photo, 0.85) },
        { label: "2) Simulation des points produits par le logiciel :", data: jpegBase64(rendu, 0.85) },
      ] }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j.note === "number" ? j : null;
  } catch { return null; }
}

async function token() {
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

async function fabriquer(plan: Plan, largeurCm: number, titre: string, tissu?: string) {
  await chargerPolices(policesDuPlan(plan));
  const pattern = buildDesign(plan, largeurCm * 10, titre, tissu).build();
  const cv = renderPattern(pattern, 4);
  return { pattern, cv };
}

const blob = (cv: HTMLCanvasElement, type = "image/png", q?: number) =>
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

export async function numeriser(photo0: HTMLCanvasElement, largeurCm: number, titre: string, onEtape: (e: Etape) => void, tissu?: string): Promise<Resultat> {
  onEtape({ message: "Lecture des couleurs de la photo…", progression: 0.08 });
  await pause();
  const photo = aLaBonneTaille(photo0, largeurCm);
  const img: Img = { data: photo.getContext("2d")!.getImageData(0, 0, photo.width, photo.height).data, width: photo.width, height: photo.height };
  const { carte, groupes, lab } = regrouper(img);
  let choix = choixAuto(groupes);

  onEtape({ message: "L'IA choisit les fils et écarte le tissu…", progression: 0.3 });
  const a = await appelIA({
    kind: "fils", title: titre, widthCm: largeurCm, groupes: palette(groupes), proposition: choix,
    images: [
      { label: "Photo de la broderie :", data: jpegBase64(photo0, 0.85) },
      { label: "Carte des fils proposée (blanc = tissu) :", data: jpegBase64(imageCarte(img, carte, choix), 0.85) },
    ],
  });
  const designId = a.designId;
  try {
    const j = extractJson(a.text) as { fils?: Record<string, string> };
    const ia: Choix = {};
    for (const g of groupes) {
      const v = String(j.fils?.[g.index] ?? "").toLowerCase();
      ia[g.index] = v === "fond" || /^#[0-9a-f]{6}$/.test(v) ? v : choix[g.index]!;
    }
    if (Object.values(ia).some((v) => v !== "fond")) choix = ia;
  } catch { /* réponse IA inexploitable : on garde la proposition automatique */ }

  onEtape({ message: "Tracé des contours, point par point…", progression: 0.5 });
  await pause();
  let reglages: Reglages = { symetrie: true, biais: BIAIS_FIL };
  let plan = tracer(img, carte, choix, largeurCm * 10, groupes, lab, reglages);
  if (!plan.elements.length) throw new Error("Aucune zone brodée trouvée sur la photo. Recadre au plus près de la broderie.");
  onEtape({ message: "Calcul des points de broderie…", progression: 0.62 });
  await pause();
  let { pattern, cv } = await fabriquer(plan, largeurCm, titre, tissu);

  // Contrôle qualité : l'IA compare la photo et la simulation, puis règle le logiciel qui refait le tracé (2 tours au plus).
  let controle: Controle | null = null;
  onEtape({ message: "L'IA contrôle le résultat…", progression: 0.72 });
  const v = await controler(designId, photo0, cv);
  if (v) {
    controle = { ...v, passes: 1, corrige: [] };
    const biais = reglages.biais ?? BIAIS_FIL;
    const suivant: Reglages = { symetrie: v.symetrie, perles: v.rendu === "perles", biais: v.finesse === "plus_fin" ? biais * 1.7 : v.finesse === "plus_plein" ? biais / 1.5 : biais };
    const change = suivant.biais !== biais || suivant.symetrie !== reglages.symetrie || !!suivant.perles !== !!reglages.perles;
    if (change && (v.note ?? 0) < 9) {
      onEtape({ message: "Correction automatique du tracé…", progression: 0.78 });
      await pause();
      const plan2 = tracer(img, carte, choix, largeurCm * 10, groupes, lab, suivant);
      if (plan2.elements.length) {
        const f2 = await fabriquer(plan2, largeurCm, titre, tissu);
        onEtape({ message: "Nouveau contrôle après correction…", progression: 0.84 });
        const v2 = await controler(designId, photo0, f2.cv);
        // on ne garde la correction que si elle est au moins aussi bonne
        if (!v2 || v2.note === null || v.note === null || v2.note >= v.note) {
          const quoi: string[] = [];
          if (suivant.perles && !reglages.perles) quoi.push("rendu perlé comme l'original");
          if (v.finesse === "plus_fin") quoi.push("détails fins mieux séparés");
          if (v.finesse === "plus_plein") quoi.push("traits et perles manquants rajoutés");
          if (suivant.symetrie !== reglages.symetrie) quoi.push("symétrie ajustée");
          plan = plan2; pattern = f2.pattern; cv = f2.cv; reglages = suivant;
          controle = { ...(v2 ?? v), passes: 2, corrige: quoi };
        }
      }
    }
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
  if (controle) fd.append("controle", JSON.stringify({ ...controle, reglages }));
  const res = await fetch("/api/broderie", { method: "POST", headers: { authorization: `Bearer ${await token()}` }, body: fd });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Enregistrement impossible.");

  onEtape({ message: "Terminé", progression: 1 });
  return { designId, plan, pattern, stats: st, dst, exp, apercu, apercuUrl: URL.createObjectURL(apercu), controle };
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
