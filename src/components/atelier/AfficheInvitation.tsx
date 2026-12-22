import { useEffect, useState } from "react";
import { Download, FileImage, FileText, LoaderCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { APERCU_LARGEUR, canvasBlob, chargerLogoAffiche, chargerPolicesAffiche, type ThemeAffiche, dessinerAffiche, nomFichierAffiche, pdfA4, telechargerAffiche, type IdentiteAffiche } from "@/lib/atelier/affiche-invitation";

export function AfficheInvitation({ ouvert, onFermer, identite }: { ouvert: boolean; onFermer: () => void; identite: IdentiteAffiche }) {
  const [apercu, setApercu] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [pret, setPret] = useState(false);
  const [erreur, setErreur] = useState(false);
  const [busy, setBusy] = useState<"pdf" | "png" | null>(null);
  const [theme, setTheme] = useState<ThemeAffiche>("nuit");
  const {slug,nom,logo:adresseLogo,ville}=identite;
  useEffect(() => {
    if (!ouvert) return;
    let annule = false, url: string | null = null;
    setPret(false);setApercu(null);setErreur(false);
    void (async () => {
      try {
        const [img] = await Promise.all([chargerLogoAffiche(adresseLogo), chargerPolicesAffiche()]);
        if (annule) return;
        const cv = dessinerAffiche({slug,nom,logo:adresseLogo,ville}, img, APERCU_LARGEUR, theme);
        const b = await canvasBlob(cv,"image/png");
        if (annule) return;
        url = URL.createObjectURL(b);
        setLogo(img);setApercu(url);setPret(true);
      } catch { if (!annule) setErreur(true); }
    })();
    return () => { annule=true;if(url)URL.revokeObjectURL(url); };
  }, [ouvert, slug, nom, adresseLogo, ville, theme]);

  async function exporter(format: "pdf" | "png") {
    if (!pret || busy) return;
    setBusy(format);
    try {
      // Donner au navigateur le temps d'afficher l'état de chargement.
      await new Promise<void>(r => window.setTimeout(r, 25));
      const cv=dessinerAffiche(identite,logo,undefined,theme);
      let blob: Blob;
      if (format === "pdf") {
        const jpeg=await canvasBlob(cv,"image/jpeg",0.99);
        const pdf=pdfA4(new Uint8Array(await jpeg.arrayBuffer()),cv.width,cv.height);
        blob=new Blob([pdf.buffer as ArrayBuffer],{type:"application/pdf"});
      } else blob=await canvasBlob(cv,"image/png");
      telechargerAffiche(blob,nomFichierAffiche(nom,format));
      cv.width=1;cv.height=1;
      toast.success("Affiche prête à télécharger");
    } catch { toast.error("Impossible d'exporter l'affiche. Réessayez."); }
    finally {setBusy(null);}
  }

  return <Dialog open={ouvert} onOpenChange={v=>{if(!v)onFermer();}}>
    <DialogContent className="max-h-[94dvh] w-[calc(100%-24px)] max-w-[850px] overflow-y-auto rounded-[22px] border-white/10 bg-[#171615] p-4 sm:p-6">
      <DialogHeader className="pr-8 text-left">
        <DialogTitle className="flex items-center gap-2 font-display text-xl"><Printer className="size-5 text-primary"/>Votre affiche d’invitation</DialogTitle>
        <DialogDescription className="text-sm">Imprimez-la et affichez-la à l’entrée de votre atelier.</DialogDescription>
      </DialogHeader>
      <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,.82fr)]">
        <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl bg-[#282623] p-3 sm:p-4">
          {erreur?<p role="alert" className="text-center text-sm text-rose-300">L’aperçu n’a pas pu être généré. Fermez cette fenêtre et réessayez.</p>:apercu?<img src={apercu} alt={"Affiche à imprimer de "+nom+", QR code pour rejoindre son application"} className="max-h-[48dvh] max-w-full object-contain shadow-2xl sm:max-h-[65dvh]"/>:<div className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-5 animate-spin"/>Préparation de l’affiche…</div>}
        </div>
        <div className="space-y-4">
          <div><h3 className="font-display text-lg font-bold">{nom}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Votre nom, votre logo et votre lien personnel. Aucune marque BrodIA sur l’affiche : vos clients rejoignent la plateforme de votre atelier.</p></div>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Style de l’affiche">{([["nuit","Nuit","Noir et orangé, premium"],["clair","Clair","Économise l’encre"]] as const).map(([v,t,d])=><button key={v} type="button" role="radio" aria-checked={theme===v} onClick={()=>setTheme(v)} className={"rounded-xl border p-3 text-left transition "+(theme===v?"border-primary bg-primary/10":"border-white/15 hover:bg-white/5")}><p className="text-sm font-bold">{t}</p><p className="text-[11px] text-muted-foreground">{d}</p></button>)}</div>
          {adresseLogo&&pret&&!logo&&<p className="rounded-lg border border-amber-500/25 p-2 text-xs text-amber-200">Le logo n’a pas pu être chargé. Les initiales de l’atelier sont affichées à sa place.</p>}
          <button type="button" disabled={!pret||!!busy} onClick={()=>void exporter("pdf")} className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-primary px-4 text-left text-primary-foreground disabled:opacity-50">
            {busy==="pdf"?<LoaderCircle className="size-5 animate-spin"/>:<FileText className="size-5 shrink-0"/>}
            <div className="flex-1"><p className="text-sm font-bold">Télécharger le PDF</p><p className="text-xs opacity-80">A4 · prêt à imprimer</p></div><Download className="size-4"/>
          </button>
          <button type="button" disabled={!pret||!!busy} onClick={()=>void exporter("png")} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-white/15 px-4 text-left hover:bg-white/5 disabled:opacity-50">
            {busy==="png"?<LoaderCircle className="size-5 animate-spin"/>:<FileImage className="size-5 shrink-0 text-primary"/>}
            <div className="flex-1"><p className="text-sm font-semibold">Télécharger l’image HD</p><p className="text-xs text-muted-foreground">PNG · 2480 × 3508 px</p></div><Download className="size-4"/>
          </button>
          <p className="text-xs leading-relaxed text-muted-foreground">Imprimez en A4, puis placez l’affiche à hauteur des yeux. Testez le QR code avec l’appareil photo avant de l’afficher.</p>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
