import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Sparkles, Download, RotateCcw, Ruler, Wand2 } from "lucide-react";
import { Recadrage } from "@/components/Recadrage";
import { useProfile } from "@/lib/profile";
import { numeriser, telecharger, type Resultat, type Etape } from "@/lib/broderie/numeriser";
import { toCanvas } from "@/lib/broderie/render";

export const Route = createFileRoute("/_authenticated/numeriser")({ component: Numeriser });

function Numeriser() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const getCanvas = useRef<(() => HTMLCanvasElement) | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [largeur, setLargeur] = useState(15);
  const [titre, setTitre] = useState("");
  const [etape, setEtape] = useState<Etape | null>(null);
  const [res, setRes] = useState<Resultat | null>(null);

  const choisir = (f?: File) => {
    if (!f) return;
    setRes(null);
    setSrc(URL.createObjectURL(f));
  };

  async function lancer() {
    if (!getCanvas.current) return;
    if (profile && profile.credits < 1) { toast.error("Plus de crédits : rechargez votre compte."); return; }
    const photo = toCanvas(getCanvas.current(), 1000);
    setEtape({ message: "Préparation…", progression: 0.03 });
    try {
      const r = await numeriser(photo, largeur, titre.trim() || "Broderie", setEtape);
      setRes(r);
      toast.success("Votre fichier est prêt !");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "La numérisation a échoué.");
    } finally {
      setEtape(null);
      void qc.invalidateQueries({ queryKey: ["profil"] });
      void qc.invalidateQueries({ queryKey: ["broderies"] });
    }
  }

  if (etape) return <EnCours etape={etape} />;
  if (res) return <ResultatVue res={res} titre={titre || "broderie"} onAutre={() => { setRes(null); setSrc(null); setTitre(""); }} />;

  return (
    <div className="space-y-4 animate-float-in">
      <div>
        <h1 className="font-display text-[1.9rem] font-bold leading-tight">Numériser une broderie</h1>
        <p className="mt-1 text-muted-foreground">Une photo nette, recadrée sur le motif, donne le meilleur fichier.</p>
      </div>

      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => choisir(e.target.files?.[0])} />
      {!src ? (
        <button onClick={() => input.current?.click()} className="group relative w-full overflow-hidden rounded-3xl dashed-gold bg-card/60 px-6 py-12 text-center transition active:scale-[0.99]">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/15 blur-3xl" />
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30"><Camera className="h-7 w-7" /></div>
          <p className="mt-4 font-display text-xl font-semibold">Choisir ou prendre une photo</p>
          <p className="mt-1 text-sm text-muted-foreground">Capture Pinterest, boubou, chemise… JPG ou PNG</p>
        </button>
      ) : (
        <div className="space-y-3">
          <Recadrage src={src} onReady={(g) => { getCanvas.current = g; }} />
          <button onClick={() => input.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border py-3 text-sm font-semibold"><RotateCcw className="h-4 w-4" />Changer de photo</button>
        </div>
      )}

      <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
        <label className="block">
          <span className="text-sm font-semibold">Nom de la broderie</span>
          <input className="field mt-2" placeholder="Ex. Boubou mariage Moussa" value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={80} />
        </label>
        <div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold"><Ruler className="h-4 w-4 text-primary" />Largeur sur le vêtement</span>
            <span className="rounded-lg bg-primary/15 px-2.5 py-1 font-display text-lg font-bold text-primary">{largeur} cm</span>
          </div>
          <input type="range" min={4} max={35} step={0.5} value={largeur} onChange={(e) => setLargeur(Number(e.target.value))} className="mt-3 w-full accent-[var(--gold)]" />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>Poche 4 cm</span><span>Plastron 35 cm</span></div>
        </div>
      </div>

      <button disabled={!src} onClick={lancer} className="relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-primary py-4 text-lg font-bold text-primary-foreground shadow-xl shadow-primary/25 transition active:scale-[0.99] disabled:opacity-40">
        <Wand2 className="h-5 w-5" /> Numériser · 1 crédit
      </button>
      {profile && profile.credits < 1 && (
        <p className="text-center text-sm text-destructive">Plus de crédits. <Link to="/compte" className="underline">Recharger</Link></p>
      )}
      <p className="pb-4 text-center text-xs text-muted-foreground">Si l'IA échoue, le crédit est rendu automatiquement.</p>
    </div>
  );
}

function EnCours({ etape }: { etape: Etape }) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center text-center animate-float-in">
      <div className="relative h-36 w-36">
        <div className="absolute inset-0 rounded-full border-4 border-primary/15" />
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--gold)" strokeWidth="4" strokeLinecap="round" strokeDasharray="3 5"
            pathLength={100} strokeDashoffset={0} style={{ strokeDasharray: `${etape.progression * 100} 100`, transition: "stroke-dasharray .6s ease" }} />
        </svg>
        <div className="absolute inset-0 grid place-items-center"><Sparkles className="h-10 w-10 text-primary" style={{ animation: "spin-slow 6s linear infinite" }} /></div>
      </div>
      <p className="mt-8 font-display text-2xl font-semibold">{etape.message}</p>
      <p className="mt-2 max-w-xs text-sm text-muted-foreground">Comptez 1 à 3 minutes. L'IA relève les formes, puis vérifie et corrige elle-même son travail.</p>
      <div className="stitch-line stitch-run mt-8 w-48 rounded-full" />
    </div>
  );
}

function ResultatVue({ res, titre, onAutre }: { res: Resultat; titre: string; onAutre: () => void }) {
  const s = res.stats;
  const nom = titre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w\-]+/g, "_").slice(0, 40) || "broderie";
  return (
    <div className="space-y-4 animate-float-in">
      <div>
        <p className="text-sm font-bold uppercase tracking-wider text-primary">Fichier prêt</p>
        <h1 className="font-display text-[1.9rem] font-bold leading-tight">{titre}</h1>
      </div>
      <div className="overflow-hidden rounded-3xl border border-border bg-card p-3">
        <img src={res.apercuUrl} alt="Aperçu simulé" className="mx-auto max-h-[60vh] rounded-2xl" />
        <p className="mt-2 text-center text-xs text-muted-foreground">Simulation point par point, calculée à partir du fichier machine</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Taille" value={`${(s.largeur_mm / 10).toFixed(1)} × ${(s.hauteur_mm / 10).toFixed(1)} cm`} />
        <Stat label="Points" value={s.points.toLocaleString("fr-FR")} />
        <Stat label="Durée machine" value={`≈ ${s.duree_min} min`} />
        <Stat label="Changements de fil" value={String(s.changements_couleur)} />
      </div>
      <Fils fils={s.fils} ordre={s.ordre_aiguilles} />
      <button onClick={() => telecharger(res.dst, `${nom}.dst`)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-lg font-bold text-primary-foreground shadow-xl shadow-primary/25">
        <Download className="h-5 w-5" /> Télécharger le .DST
      </button>
      <button onClick={() => telecharger(res.exp, `${nom}.exp`)} className="w-full rounded-2xl border border-border py-3 font-semibold">Format .EXP (Melco)</button>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">Faites toujours un essai sur une chute du même tissu, avec un entoilage adapté.</p>
      <button onClick={onAutre} className="w-full rounded-2xl py-3 font-semibold text-primary">Numériser une autre broderie</button>
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-display text-lg font-semibold">{value}</p>
    </div>
  );
}

export function Fils({ fils, ordre }: { fils: string[]; ordre: string[] }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">{fils.length} fil{fils.length > 1 ? "s" : ""} · aiguilles</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {fils.map((c, i) => (
          <span key={c} className="flex items-center gap-2 rounded-full bg-secondary py-1 pl-1 pr-3 text-xs font-semibold">
            <i className="h-6 w-6 rounded-full border border-white/20" style={{ background: c }} />Aiguille {i + 1}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Ordre de passage : {ordre.map((c) => fils.indexOf(c) + 1).join(" → ")}</p>
    </div>
  );
}
