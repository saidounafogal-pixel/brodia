import QRCode from "qrcode";
import { atelierUrl } from "@/lib/site-url";

export const AFFICHE_LARGEUR = 2480;
export const AFFICHE_HAUTEUR = 3508;
export const APERCU_LARGEUR = 740;
const DESIGN_W = 1000;
const DESIGN_H = AFFICHE_HAUTEUR / AFFICHE_LARGEUR * DESIGN_W;
const ENCRE = "#191814";
const PAPIER = "#FFFFFF";

export type IdentiteAffiche = { slug: string; nom: string; logo?: string | null | undefined; ville?: string | null | undefined };

export function donneesQr(slug: string) {
  const url = atelierUrl(slug);
  // Q: correction d'erreurs renforcée, sans logo ni décoration dans le code.
  return { url, modules: QRCode.create(url, { errorCorrectionLevel: "Q" }).modules };
}

/** Géométrie en pixels entiers, quatre modules de silence sur chacun des côtés. */
export function cadreQr(modules: number, taille: number) {
  const silence = 4;
  const pas = Math.floor(taille / (modules + silence * 2));
  if (pas < 1) throw new Error("Le QR code ne tient pas sur l'affiche.");
  const carre = pas * (modules + silence * 2);
  return { pas, carre, silence: silence * pas, modules };
}

export function nomFichierAffiche(nom: string, extension: "png" | "pdf") {
  const safe = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 65);
  return "affiche-" + (safe || "atelier") + "." + extension;
}

function initiales(nom: string) {
  return nom.trim().split(/\s+/).slice(0, 2).map(s => Array.from(s)[0]?.toUpperCase() ?? "").join("") || "A";
}

function texte(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, weight: string, color: string = ENCRE, font: string = "Arial, sans-serif") {
  ctx.font = weight + " " + size + "px " + font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

export type ThemeAffiche = "nuit" | "clair";
const THEMES = {
  nuit: { fond: "#0D0B0A", texte: "#FFFFFF", doux: "#C9BFB6", accent: "#FF7A1A", accent2: "#FFB35C", cadre: "rgba(255,122,26,0.55)", pastille: "#1B1512" },
  clair: { fond: "#FFFDF9", texte: "#191814", doux: "#5C554D", accent: "#E8600C", accent2: "#F28C28", cadre: "#E9C9A8", pastille: "#FCEBDD" },
} as const;
const POLICE = "Sora, 'Segoe UI', Arial, sans-serif";

function lignesNom(ctx: CanvasRenderingContext2D, nom: string, max = 840) {
  const words = nom.trim().replace(/\s+/g, " ").split(" ");
  for (let size = 84; size >= 34; size -= 2) {
    ctx.font = "800 " + size + "px " + POLICE;
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? line + " " + word : word;
      if (line && ctx.measureText(candidate).width > max) { lines.push(line); line = word; }
      else line = candidate;
    }
    if (line) lines.push(line);
    if (lines.length <= 2 && lines.every(l => ctx.measureText(l).width <= max)) return { lines, size };
  }
  const complete = nom.trim().replace(/\s+/g, " ") || "Mon atelier";
  ctx.font = "800 34px " + POLICE;
  return { lines: [complete], size: Math.min(34, Math.floor(34 * max / Math.max(1, ctx.measureText(complete).width))) };
}

function rectArrondi(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
}

/** Charge une seule image publique. Un échec CORS/réseau ne bloque jamais la production. */
export async function chargerLogoAffiche(url?: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol !== "https:" && parsed.origin !== window.location.origin) return null;
    const img = new Image();
    img.crossOrigin = "anonymous";
    return await new Promise(resolve => {
      let fini = false;
      const finish = (result: HTMLImageElement | null) => {
        if (fini) return;
        fini = true;
        window.clearTimeout(timer);
        img.onload = null; img.onerror = null;
        resolve(result);
      };
      const timer = window.setTimeout(() => finish(null), 6500);
      img.onload = () => finish(img.naturalWidth && img.naturalHeight ? img : null);
      img.onerror = () => finish(null);
      img.src = parsed.href;
    });
  } catch { return null; }
}

/** S'assure que la police de la marque est chargée avant de dessiner (sinon le canvas prend une police de secours). */
export async function chargerPolicesAffiche() {
  try { await Promise.all(["800 90px Sora", "700 40px Sora", "500 28px Sora"].map(f => document.fonts.load(f))); } catch { /* police de secours */ }
}

/** Une seule maquette, utilisée pour l'aperçu, le PNG et le PDF. Aucune mention de BrodIA : c'est la plateforme de l'atelier. */
export function dessinerAffiche(identite: IdentiteAffiche, logo: HTMLImageElement | null, largeur = AFFICHE_LARGEUR, theme: ThemeAffiche = "nuit") {
  const T = THEMES[theme];
  const cv = document.createElement("canvas");
  cv.width = largeur;
  cv.height = Math.round(largeur * AFFICHE_HAUTEUR / AFFICHE_LARGEUR);
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("Impossible de dessiner l'affiche sur ce navigateur.");
  const k = cv.width / DESIGN_W;
  ctx.scale(k, k);
  const W = DESIGN_W, H = DESIGN_H, cx = W / 2;

  // Fond et halos
  ctx.fillStyle = T.fond; ctx.fillRect(0, 0, W, H);
  if (theme === "nuit") {
    for (const [x, y, r, a] of [[cx, -80, 700, 0.4], [cx, H + 120, 820, 0.45], [cx, 820, 620, 0.16]] as const) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,110,20," + a + ")"); g.addColorStop(1, "rgba(255,110,20,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, "rgba(242,140,40,0.16)"); g.addColorStop(1, "rgba(242,140,40,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 260);
  }
  // Double cadre
  ctx.strokeStyle = T.cadre; ctx.lineWidth = 2.5; rectArrondi(ctx, 34, 34, W - 68, H - 68, 30); ctx.stroke();
  ctx.strokeStyle = theme === "nuit" ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)"; ctx.lineWidth = 1.2; rectArrondi(ctx, 48, 48, W - 96, H - 96, 22); ctx.stroke();

  // Logo dans un médaillon
  const ly = 126, lr = 64;
  ctx.save(); ctx.shadowColor = "rgba(255,110,20,0.7)"; ctx.shadowBlur = theme === "nuit" ? 40 : 0;
  ctx.beginPath(); ctx.arc(cx, ly, lr + 6, 0, Math.PI * 2); ctx.fillStyle = T.accent; ctx.fill(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, ly, lr, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = theme === "nuit" ? "#FFFFFF" : "#FFFFFF"; ctx.fill(); ctx.clip();
  if (logo) {
    const f = Math.max((lr * 2) / logo.naturalWidth, (lr * 2) / logo.naturalHeight);
    ctx.drawImage(logo, cx - logo.naturalWidth * f / 2, ly - logo.naturalHeight * f / 2, logo.naturalWidth * f, logo.naturalHeight * f);
  } else {
    ctx.fillStyle = T.pastille; ctx.fillRect(cx - lr, ly - lr, lr * 2, lr * 2);
    texte(ctx, initiales(identite.nom), cx, ly + 4, 60, "800", T.accent, POLICE);
  }
  ctx.restore();

  // Sur-titre, nom, ville
  ctx.save(); (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "6px";
  texte(ctx, "LA PLATEFORME DE", cx, 236, 23, "700", T.accent, POLICE); ctx.restore();
  const name = lignesNom(ctx, identite.nom);
  const pitch = name.size * 1.05;
  const nomY = 298 + (name.lines.length - 1) * pitch / 2;
  name.lines.forEach((line, i) => texte(ctx, line, cx, nomY + (i - (name.lines.length - 1) / 2) * pitch, name.size, "800", T.texte, POLICE));
  let y = nomY + (name.lines.length - 1) * pitch / 2 + name.size * 0.5 + 28;
  if (identite.ville) { ctx.save(); (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "4px"; texte(ctx, identite.ville.toUpperCase(), cx, y, 21, "600", T.doux, POLICE); ctx.restore(); y += 34; }
  ctx.fillStyle = T.accent; rectArrondi(ctx, cx - 50, y, 100, 6, 3); ctx.fill();

  // Accroche
  y += 62;
  texte(ctx, "Rejoignez-nous", cx, y, 46, "800", T.texte, POLICE);
  texte(ctx, "en un seul scan", cx, y + 52, 46, "800", T.accent, POLICE);
  y += 112;

  // Trois avantages
  const items = ["Choisissez votre modèle brodé", "Suivez votre commande en direct", "Écrivez à votre couturier"];
  ctx.font = "600 25px " + POLICE;
  const larg = Math.max(...items.map(t => ctx.measureText(t).width)) + 62;
  const x0 = cx - larg / 2;
  items.forEach((t, i) => {
    const yy = y + i * 44;
    ctx.beginPath(); ctx.arc(x0 + 16, yy, 16, 0, Math.PI * 2); ctx.fillStyle = T.accent; ctx.fill();
    ctx.strokeStyle = theme === "nuit" ? "#0D0B0A" : "#FFFFFF"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(x0 + 9, yy); ctx.lineTo(x0 + 14, yy + 5); ctx.lineTo(x0 + 24, yy - 5); ctx.stroke();
    ctx.font = "600 25px " + POLICE; ctx.fillStyle = T.texte; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(t, x0 + 46, yy + 1);
  });
  y += 2 * 44 + 72;

  // Carte du QR code (toujours sur fond blanc, avec zone de silence)
  const boxS = Math.min(600, H - y - 150), boxX = cx - boxS / 2, boxY = y;
  ctx.save(); ctx.shadowColor = theme === "nuit" ? "rgba(255,110,20,0.65)" : "rgba(0,0,0,0.12)"; ctx.shadowBlur = theme === "nuit" ? 60 : 30;
  ctx.fillStyle = "#FFFFFF"; rectArrondi(ctx, boxX, boxY, boxS, boxS, 32); ctx.fill(); ctx.restore();
  ctx.strokeStyle = T.accent; ctx.lineWidth = 4; rectArrondi(ctx, boxX - 10, boxY - 10, boxS + 20, boxS + 20, 40); ctx.stroke();
  // Pastille « Scannez-moi »
  ctx.font = "800 26px " + POLICE; const pw = ctx.measureText("SCANNEZ-MOI").width + 64;
  ctx.fillStyle = T.accent; rectArrondi(ctx, cx - pw / 2, boxY - 34, pw, 50, 25); ctx.fill();
  ctx.save(); (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "3px"; texte(ctx, "SCANNEZ-MOI", cx, boxY - 8, 24, "800", "#FFFFFF", POLICE); ctx.restore();

  const { modules } = donneesQr(identite.slug);
  const qr = cadreQr(modules.size, Math.floor((boxS - 36) * k));
  // Le QR est rendu dans l'espace pixel réel, sans interpolation.
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const left = Math.round(cx * k - qr.carre / 2), top = Math.round((boxY + boxS / 2) * k - qr.carre / 2);
  ctx.fillStyle = PAPIER; ctx.fillRect(left, top, qr.carre, qr.carre);
  ctx.fillStyle = "#000000";
  for (let row = 0; row < modules.size; row++) for (let col = 0; col < modules.size; col++) {
    if (modules.get(row, col)) ctx.fillRect(left + qr.silence + col * qr.pas, top + qr.silence + row * qr.pas, qr.pas, qr.pas);
  }
  ctx.restore();

  const by = boxY + boxS + 56;
  texte(ctx, "Ouvrez l'appareil photo de votre téléphone", cx, by, 25, "500", T.doux, POLICE);
  texte(ctx, "et visez le code. C'est gratuit.", cx, by + 36, 25, "500", T.doux, POLICE);
  return cv;
}

export function canvasBlob(canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number) {
  return new Promise<Blob>((resolve,reject) => {
    try { canvas.toBlob(b => b ? resolve(b) : reject(new Error("Export image impossible.")), type, quality); }
    catch(e) { reject(e); }
  });
}

/** Construit une page PDF A4, image HD embarquée, sans serveur ni dépendance de plus. */
export function pdfA4(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || width < 1 || height < 1) throw new Error("Image PDF invalide.");
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets = [0];
  let length = 0;
  const add = (data: string | Uint8Array) => {
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    parts.push(bytes); length += bytes.byteLength;
  };
  const object = (id: number, body: string | Uint8Array, before = "", after = "") => {
    offsets[id] = length; add(id+" 0 obj\n"); add(before); add(body); add(after); add("\nendobj\n");
  };
  add("%PDF-1.4\n");
  object(1,"<< /Type /Catalog /Pages 2 0 R >>");
  object(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(3,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Affiche 4 0 R >> >> /Contents 5 0 R >>");
  object(4,jpeg,"<< /Type /XObject /Subtype /Image /Width "+width+" /Height "+height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpeg.length+" >>\nstream\n","\nendstream");
  const command = "q\n595.28 0 0 841.89 0 0 cm\n/Affiche Do\nQ\n";
  object(5,command,"<< /Length "+enc.encode(command).length+" >>\nstream\n","endstream");
  const xref=length;
  add("xref\n0 6\n0000000000 65535 f \n");
  for(let i=1;i<=5;i++) add(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
  add("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  const all = new Uint8Array(length);let at=0;
  for(const part of parts){all.set(part,at);at+=part.byteLength;}
  return all;
}

export function telechargerAffiche(blob: Blob, nom: string) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a"); a.href=url;a.download=nom;a.style.display="none";
  document.body.appendChild(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
