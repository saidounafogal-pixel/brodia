/** Orchestration côté navigateur : photo -> IA (analyse + auto-correction) -> points -> DST/EXP -> enregistrement. */
import { supabase } from "@/integrations/supabase/client";
import { extractJson } from "./prompts";
import { sanitize, buildDesign, policesDuPlan, type Plan } from "./plan";
import { chargerPolices } from "./fonts";
import { stats, type Pattern } from "./design";
import { writeDST, writeEXP } from "./formats";
import { renderPattern, gridded, overlay, jpegBase64, zoomGradue } from "./render";

export type Etape = { message: string; progression: number };
export type Resultat = {
  designId: string; plan: Plan; pattern: Pattern; stats: ReturnType<typeof stats>;
  dst: Blob; exp: Blob; apercu: Blob; apercuUrl: string;
};

const PASSES = 2;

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

async function fabriquer(plan: Plan, largeurCm: number, titre: string) {
  await chargerPolices(policesDuPlan(plan));
  const pattern = buildDesign(plan, largeurCm * 10, titre).build();
  const cv = renderPattern(pattern, 4);
  return { pattern, cv };
}

const blob = (cv: HTMLCanvasElement, type = "image/png", q?: number) =>
  new Promise<Blob>((r) => cv.toBlob((b) => r(b!), type, q));

/** Deux zooms gradués (moitiés haute/basse ou gauche/droite) pour mesurer les détails fins. */
function zooms(photo: HTMLCanvasElement) {
  const W = photo.width, H = photo.height, m = 0.06;
  const parts: [number, number, number, number, string][] = H >= W
    ? [[0, 0, W, Math.round(H * (0.5 + m)), "moitié haute"], [0, Math.round(H * (0.5 - m)), W, H, "moitié basse"]]
    : [[0, 0, Math.round(W * (0.5 + m)), H, "moitié gauche"], [Math.round(W * (0.5 - m)), 0, W, H, "moitié droite"]];
  return parts.map(([x0, y0, x1, y1, nom]) => ({
    label: `Zoom sur la ${nom} (graduations = coordonnées de la photo entière) :`,
    data: jpegBase64(zoomGradue(photo, x0, y0, x1, y1), 0.85),
  }));
}

export async function numeriser(photo: HTMLCanvasElement, largeurCm: number, titre: string, onEtape: (e: Etape) => void): Promise<Resultat> {
  const W = photo.width, H = photo.height;
  const photo64 = jpegBase64(photo, 0.88);
  const grille64 = jpegBase64(gridded(photo), 0.85);

  onEtape({ message: "L'IA étudie votre broderie…", progression: 0.08 });
  const a = await appelIA(
    { kind: "analyse", title: titre, widthCm: largeurCm, W, H, images: [
      { label: `Photo originale (${W}×${H} px) :`, data: photo64 },
      { label: "Même photo avec quadrillage gradué en pixels :", data: grille64 },
      ...zooms(photo),
    ] },
    (n) => onEtape({ message: "L'IA relève les formes et les couleurs…", progression: Math.min(0.45, 0.1 + n / 40000) }),
  );
  const designId = a.designId;
  let plan = sanitize(extractJson(a.text));
  let { pattern, cv } = await fabriquer(plan, largeurCm, titre);

  for (let i = 0; i < PASSES; i++) {
    onEtape({ message: `Auto-correction ${i + 1}/${PASSES} : l'IA vérifie son travail…`, progression: 0.5 + i * 0.2 });
    try {
      const c = await appelIA({ kind: "correction", designId, plan, images: [
        { label: `Photo originale avec quadrillage (${W}×${H} px) :`, data: grille64 },
        { label: "Ton plan actuel dessiné sur la photo (magenta = surfaces, vert = traits) :", data: jpegBase64(overlay(photo, plan), 0.85) },
        { label: "Simulation de la broderie produite par ton plan :", data: jpegBase64(cv, 0.85) },
      ] });
      if (/"ok"\s*:\s*true/.test(c.text) && !c.text.includes('"elements"')) break;
      const corrige = sanitize(extractJson(c.text));
      const r = await fabriquer(corrige, largeurCm, titre);
      plan = corrige; pattern = r.pattern; cv = r.cv;
    } catch {
      break; // une correction ratée n'annule pas le travail : on garde le dernier plan valide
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
  const res = await fetch("/api/broderie", { method: "POST", headers: { authorization: `Bearer ${await token()}` }, body: fd });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Enregistrement impossible.");

  onEtape({ message: "Terminé", progression: 1 });
  return { designId, plan, pattern, stats: st, dst, exp, apercu, apercuUrl: URL.createObjectURL(apercu) };
}

export function telecharger(b: Blob, nom: string) {
  const url = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
