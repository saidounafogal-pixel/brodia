import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Copy, QrCode, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { BRODIA_ORIGIN } from "@/lib/site-url";

/** Lien court d'enrôlement : inscription atelier directe, l'atelier est marqué « inscrit sur le terrain ». */
export const LIEN_ENROLEMENT = BRODIA_ORIGIN + "/pro";
const LIEN_AFFICHE = LIEN_ENROLEMENT.replace(/^https?:\/\//, "");

/** Bouton toujours visible dans la barre du haut de l'administrateur. */
export function BoutonEnrolement() {
  const [ouvert, setOuvert] = useState(false);
  return <>
    <button type="button" onClick={() => setOuvert(true)} aria-label="Enrôler un atelier : afficher le QR code"
      className="flex h-10 items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-bold text-primary-foreground shadow-[0_0_22px_-4px_var(--primary)] transition active:scale-95">
      <QrCode className="h-[18px] w-[18px]" /><span className="hidden min-[380px]:inline">Enrôler</span>
    </button>
    {ouvert && typeof document !== "undefined" && createPortal(<EcranEnrolement onFermer={() => setOuvert(false)} />, document.body)}
  </>;
}

/** Grande carte en tête du tableau de bord admin. */
export function CarteEnrolement() {
  const [ouvert, setOuvert] = useState(false);
  return <>
    <button type="button" onClick={() => setOuvert(true)} className="braise group flex w-full items-center gap-4 rounded-[1.6rem] p-4 text-left sm:p-5">
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white text-black shadow-[0_0_30px_-6px_var(--primary)] transition group-active:scale-95"><QrCode className="h-9 w-9" /></span>
      <span className="min-w-0 flex-1"><span className="block font-display text-lg font-bold">Enrôler un atelier</span><span className="block text-sm text-muted-foreground">Montrez le QR code : l’atelier crée son compte en 1 minute, sans rien taper comme adresse.</span></span>
      <span className="hidden rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground sm:block">Afficher</span>
    </button>
    {ouvert && typeof document !== "undefined" && createPortal(<EcranEnrolement onFermer={() => setOuvert(false)} />, document.body)}
  </>;
}

/** Plein écran pensé pour être montré sur le téléphone : QR très grand sur fond blanc, écran maintenu allumé. */
function EcranEnrolement({ onFermer }: { onFermer: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    void QRCode.toDataURL(LIEN_ENROLEMENT, { errorCorrectionLevel: "M", margin: 4, width: 900, color: { dark: "#000000", light: "#FFFFFF" } }).then(setQr);
    // Garder l'écran allumé pendant que l'atelier scanne.
    let verrou: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then(v => { verrou = v; }).catch(() => {});
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", echap);
    document.body.style.overflow = "hidden";
    return () => { void verrou?.release().catch(() => {}); window.removeEventListener("keydown", echap); document.body.style.overflow = ""; };
  }, [onFermer]);

  async function partager() {
    const texte = "Créez votre atelier sur BrodIA en 1 minute (3 crédits offerts) : " + LIEN_ENROLEMENT;
    if (navigator.share) { try { await navigator.share({ title: "BrodIA pour les ateliers", text: texte, url: LIEN_ENROLEMENT }); } catch { /* annulé */ } return; }
    window.open("https://wa.me/?text=" + encodeURIComponent(texte), "_blank", "noopener");
  }
  async function copier() { try { await navigator.clipboard.writeText(LIEN_ENROLEMENT); toast.success("Lien copié"); } catch { toast.error("Copie impossible"); } }

  return <div role="dialog" aria-modal="true" aria-label="QR code d’enrôlement des ateliers" className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-y-auto bg-[oklch(0.09_0.006_45)] px-5 py-[max(20px,env(safe-area-inset-top))]">
    <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_45%_at_50%_0%,oklch(0.66_0.2_45/0.35),transparent_70%),radial-gradient(60%_40%_at_50%_100%,oklch(0.62_0.21_40/0.3),transparent_70%)]" />
    <button type="button" onClick={onFermer} aria-label="Fermer" className="absolute right-4 top-[max(16px,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5"><X className="h-5 w-5" /></button>
    <div className="relative flex w-full max-w-md flex-col items-center text-center">
      <p className="text-xs font-bold uppercase tracking-[.25em] text-primary">Espace atelier</p>
      <h2 className="mt-2 font-display text-[1.9rem] font-extrabold leading-tight">Créez votre atelier<br /><span className="neon-text">en un scan</span></h2>
      <div className="relative mt-6 w-full max-w-[min(82vw,420px)] rounded-[2rem] bg-white p-3 shadow-[0_0_70px_-10px_var(--primary)] ring-4 ring-primary">
        <span className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-primary px-5 py-1.5 text-sm font-extrabold tracking-wider text-primary-foreground">SCANNEZ-MOI</span>
        {qr ? <img src={qr} alt={"QR code vers " + LIEN_AFFICHE} className="block aspect-square w-full [image-rendering:pixelated]" /> : <div className="aspect-square w-full animate-pulse rounded-2xl bg-black/10" />}
      </div>
      <p className="mt-5 text-base font-semibold">Appareil photo → visez le code</p>
      <p className="mt-1 text-sm text-muted-foreground">Un seul formulaire, 1 minute · 3 crédits offerts</p>
      <p className="mt-3 rounded-full border border-white/15 px-4 py-1.5 font-mono text-sm text-white/80">{LIEN_AFFICHE}</p>
      <div className="mt-5 grid w-full grid-cols-2 gap-2">
        <button type="button" onClick={() => void partager()} className="btn-or py-3 text-sm"><Share2 className="h-4 w-4" />Envoyer le lien</button>
        <button type="button" onClick={() => void copier()} className="btn-ligne py-3 text-sm"><Copy className="h-4 w-4" />Copier</button>
      </div>
    </div>
  </div>;
}
