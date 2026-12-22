import QRCode from "qrcode";
import { atelierUrl } from "@/lib/site-url";

export const AFFICHE_LARGEUR = 2480;
export const AFFICHE_HAUTEUR = 3508;
export const APERCU_LARGEUR = 740;
const DESIGN_W = 1000;
const DESIGN_H = AFFICHE_HAUTEUR / AFFICHE_LARGEUR * DESIGN_W;
const ENCRE = "#191814";
const OR = "#9B6538";
const PAPIER = "#FFFFFF";

export type IdentiteAffiche = { slug: string; nom: string; logo?: string | null | undefined };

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

function lignesNom(ctx: CanvasRenderingContext2D, nom: string) {
  const words = nom.trim().replace(/\s+/g, " ").split(" ");
  for (let size = 74; size >= 30; size -= 2) {
    ctx.font = "700 " + size + "px Georgia, serif";
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? line + " " + word : word;
      if (line && ctx.measureText(candidate).width > 814) { lines.push(line); line = word; }
      else line = candidate;
    }
    if (line) lines.push(line);
    if (lines.length <= 2 && lines.every(l => ctx.measureText(l).width <= 814)) return { lines, size };
  }
  // Noms inhabituellement longs : conserver le texte plutôt que couper les caractères.
  const complete = nom.trim().replace(/\s+/g, " ") || "Mon atelier";
  ctx.font = "700 30px Georgia, serif";
  return { lines: [complete], size: Math.min(30, Math.floor(30 * 814 / Math.max(1, ctx.measureText(complete).width))) };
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

/** Une seule maquette, utilisée pour l'aperçu, le PNG et le PDF. Aucun appel IA. */
export function dessinerAffiche(identite: IdentiteAffiche, logo: HTMLImageElement | null, largeur = AFFICHE_LARGEUR) {
  const cv = document.createElement("canvas");
  cv.width = largeur;
  cv.height = Math.round(largeur * AFFICHE_HAUTEUR / AFFICHE_LARGEUR);
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("Impossible de dessiner l'affiche sur ce navigateur.");
  const k = cv.width / DESIGN_W;
  ctx.scale(k, k);
  ctx.fillStyle = PAPIER; ctx.fillRect(0,0,DESIGN_W,DESIGN_H);
  // Cadre discret et marges compatibles avec une imprimante de bureau.
  ctx.strokeStyle = "#DDD5CB"; ctx.lineWidth = 1.7;
  rectArrondi(ctx, 36, 36, 928, DESIGN_H-72, 22); ctx.stroke();
  ctx.fillStyle = OR; ctx.fillRect(430, 37, 140, 5);

  if (logo) {
    const bound = 142, factor = Math.min(bound / logo.naturalWidth, bound / logo.naturalHeight);
    const w = logo.naturalWidth * factor, h = logo.naturalHeight * factor;
    ctx.drawImage(logo, 500-w/2, 153-h/2, w,h);
  } else {
    ctx.fillStyle = "#F2EADF"; rectArrondi(ctx, 435, 88, 130, 130, 22); ctx.fill();
    texte(ctx, initiales(identite.nom), 500, 155, 54, "700", ENCRE, "Georgia, serif");
  }

  const name = lignesNom(ctx, identite.nom);
  const pitch = name.size * 1.1;
  name.lines.forEach((line, i) => texte(ctx, line, 500, 293 + (i-(name.lines.length-1)/2)*pitch, name.size, "700", ENCRE, "Georgia, serif"));

  ctx.fillStyle = OR; ctx.fillRect(456, 376, 88, 3);
  texte(ctx, "Rejoignez notre", 500, 438, 55, "700");
  texte(ctx, "application", 500, 507, 78, "700");
  texte(ctx, "Découvrez nos modèles et suivez vos commandes", 500, 591, 27, "400", "#514C45");
  texte(ctx, "directement sur votre téléphone.", 500, 631, 27, "400", "#514C45");

  // Zone QR intégralement blanche, quatre repères extérieurs seulement.
  const boxX=228, boxY=680, boxS=544;
  ctx.strokeStyle="#C6B7A5";ctx.lineWidth=2;
  rectArrondi(ctx,boxX,boxY,boxS,boxS,26);ctx.stroke();
  ctx.strokeStyle=OR; ctx.lineWidth=5;ctx.lineCap="round";ctx.lineJoin="round";
  for (const [x,y,dx,dy] of [[boxX,boxY,1,1],[boxX+boxS,boxY,-1,1],[boxX,boxY+boxS,1,-1],[boxX+boxS,boxY+boxS,-1,-1]] as const) {
    ctx.beginPath(); ctx.moveTo(x,y+dy*47);ctx.lineTo(x,y+dy*16);ctx.quadraticCurveTo(x,y,x+dx*16,y);ctx.lineTo(x+dx*47,y);ctx.stroke();
  }
  const { modules } = donneesQr(identite.slug);
  const qr = cadreQr(modules.size, Math.floor(502*k));
  // Le QR est rendu dans l'espace pixel réel, sans interpolation.
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  const left = Math.round((500*k)-qr.carre/2), top = Math.round(((boxY+boxS/2)*k)-qr.carre/2);
  ctx.fillStyle=PAPIER;ctx.fillRect(left,top,qr.carre,qr.carre);
  ctx.fillStyle="#000000";
  for (let row=0;row<modules.size;row++) for (let col=0;col<modules.size;col++) {
    if (modules.get(row,col)) ctx.fillRect(left+qr.silence+col*qr.pas,top+qr.silence+row*qr.pas,qr.pas,qr.pas);
  }
  ctx.restore();

  texte(ctx, "Scannez ici", 500, 1270, 45, "700");
  texte(ctx, "Ouvrez l'appareil photo de votre téléphone.", 500, 1325, 24, "400", "#514C45");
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
