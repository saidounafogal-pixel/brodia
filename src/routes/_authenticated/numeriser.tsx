import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Check, Sparkles, Download, RotateCcw, Ruler, Wand2, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Recadrage } from "@/components/Recadrage";
import { Visionneuse } from "@/components/Visionneuse";
import { Retouche } from "@/components/Retouche";
import { ChoixTissu, tissuMemorise } from "@/components/ChoixTissu";
import { useProfile } from "@/lib/profile";
import { numeriser, telecharger, NOMS_EMPLACEMENTS, type Resultat, type Etape, type Validation } from "@/lib/broderie/numeriser";
import { toCanvas } from "@/lib/broderie/render";
import type { InfoMimetisme } from "@/lib/broderie/mimetisme";
import { moteurDepuisAdresse, type MoteurNumerisation } from "@/lib/broderie/import-test";
import { CADRES, tenue, decouper, fabriquerMorceaux } from "@/lib/broderie/decoupe";
import { writeDST, writeEXP } from "@/lib/broderie/formats";
import { stats as statsPattern } from "@/lib/broderie/design";
import { PageTitle, Stat, Fils, nomFichier } from "@/components/ui-brodia";
import { ReglementNumerisation } from "@/components/ReglementNumerisation";

export const Route = createFileRoute("/_authenticated/numeriser")({ component: Numeriser });

function Numeriser() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const getCanvas = useRef<(() => HTMLCanvasElement) | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const moteur: MoteurNumerisation = moteurDepuisAdresse("");
  useEffect(()=>()=>{if(src?.startsWith("blob:"))URL.revokeObjectURL(src);},[src]);
  const [largeur, setLargeur] = useState(15);
  const [titre, setTitre] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [tissu, setTissu] = useState(tissuMemorise);
  const [pochesCote, setPochesCote] = useState(false);
  const [etape, setEtape] = useState<Etape | null>(null);
  const [res, setRes] = useState<Resultat | null>(null);
  const [aValider, setAValider] = useState<{ photo: string; dessin: string; nom: string; mimetisme?: InfoMimetisme; repondre: (r: "dessin" | "photo" | "refaire") => void } | null>(null);
  // le client compare sa photo et le dessin reconstitué par l'IA avant le tracé
  const valider: Validation = (photo, dessin, nom, mimetisme) => new Promise((repondre) => {
    setAValider({ photo: photo.toDataURL("image/jpeg", 0.9), dessin: dessin.toDataURL("image/png"), nom, ...(mimetisme?{mimetisme}:{}), repondre: (r) => { setAValider(null); repondre(r); } });
  });

  const choisir = (f?: File) => {
    if (!f) return;
    setRes(null);
    getCanvas.current=null;
    setSrc(URL.createObjectURL(f));
  };

  async function lancer() {
    if (!getCanvas.current) return;
    if (profile && !profile.illimite && profile.credits < 1) { toast.error("Plus de crédits : rechargez votre compte."); return; }
    if (profile?.test && !profile.admin && (profile.test.numerisations_restantes ?? 0) <= 0) { toast.error("Phase de test : limite de numérisations atteinte pour aujourd'hui. Revenez demain."); return; }
    const photo = toCanvas(getCanvas.current(), 1600);
    setEtape({ message: "Préparation…", progression: 0.03 });
    setErreur(null);
    try {
      const nomAuto = `Broderie du ${new Date().toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
      if (!titre.trim()) setTitre(nomAuto);
      const r = await numeriser(photo, largeur, titre.trim() || nomAuto, setEtape, tissu, valider, moteur, pochesCote);
      setRes(r);
      toast.success("Votre fichier est prêt !");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      const msg = e instanceof Error && !/^(failed|failed to fetch|load failed|networkerror|network error)$/i.test(e.message.trim()) ? e.message : "La connexion a été interrompue. Vérifiez vos fichiers et vos crédits avant de réessayer.";
      toast.error(msg);
      setErreur(msg);
    } finally {
      setEtape(null);
      void qc.invalidateQueries({ queryKey: ["profil"] });
      void qc.invalidateQueries({ queryKey: ["broderies"] });
    }
  }

  if (aValider) return <ValiderDessin {...aValider} moteur={moteur} />;
  if (etape) return <EnCours etape={etape} />;
  if (res) return <ResultatVue res={res} moteur={moteur} titre={titre || "broderie"} tissu={tissu} onAutre={() => { setRes(null); setSrc(null); setTitre(""); }} onRetouche={(r) => setRes((x) => x ? { ...x, ...r } : x)} />;

  return (
    <div className="space-y-4 animate-float-in">
      <PageTitle eyebrow="Sur mesure par l'IA" title="Numériser une broderie" sub="Ajoutez une photo de la broderie à reproduire." />

      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => choisir(e.target.files?.[0])} />
      {!src ? (
        <button onClick={() => input.current?.click()} className="group relative w-full overflow-hidden rounded-[1.8rem] dashed-gold bg-white/[0.03] px-6 py-12 text-center transition active:scale-[0.99]">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/15 blur-3xl" />
          <div className="btn-or mx-auto h-16 w-16 !rounded-2xl"><Camera className="h-7 w-7" /></div>
          <p className="mt-4 font-display text-xl font-semibold">Choisir ou prendre une photo</p>
          <p className="mt-1 text-sm text-muted-foreground">Depuis votre galerie ou votre appareil photo</p>
        </button>
      ) : (
        <div className="space-y-3">
          <Recadrage src={src} onReady={(g) => { getCanvas.current = g; }} />
          <button onClick={() => input.current?.click()} className="btn-ligne w-full py-3 text-sm"><RotateCcw className="h-4 w-4" />Changer de photo</button>
        </div>
      )}

      {src && <>
      <div className="card-atelier space-y-4 p-5">
        <label className="block">
          <span className="text-sm font-semibold">Nom de la broderie</span>
          <input className="field mt-2" placeholder="Ex. Boubou mariage Moussa" value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={80} />
        </label>
        <div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold"><Ruler className="h-4 w-4 text-primary" />Largeur de la plus grande pièce brodée</span>
            <span className="rounded-lg bg-primary/15 px-2.5 py-1 font-display text-lg font-bold text-primary">{largeur} cm</span>
          </div>
          <input type="range" min={3} max={35} step={0.5} value={largeur} onChange={(e) => setLargeur(Number(e.target.value))} className="mt-3 w-full accent-[var(--gold)]" />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>Poche ≈ 12 cm</span><span>Plastron ≈ 30 cm</span></div>
        </div>
        <ChoixTissu valeur={tissu} onChange={setTissu} />
        <label className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
          <input type="checkbox" checked={pochesCote} onChange={(e) => setPochesCote(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--gold)]" />
          <span><span className="font-semibold">Broder aussi les poches de côté</span><span className="mt-0.5 block text-xs text-muted-foreground">La poche poitrine brodée est toujours numérisée, dans son propre fichier.</span></span>
        </label>
      </div>

      {erreur && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">Le fichier n'a pas pu être créé : {erreur}</p>}
      <button disabled={!src} onClick={lancer} className="btn-or w-full py-4 text-lg">
        <Wand2 className="h-5 w-5" /> Numériser · {profile?.admin ? "illimité (admin)" : profile?.test ? `gratuit (${profile.test.numerisations_restantes} restante${(profile.test.numerisations_restantes??0)>1?"s":""} aujourd'hui)` : "1 crédit d'acompte"}
      </button>
      {profile && !profile.illimite && profile.credits < 1 && (
        <p className="text-center text-sm text-destructive">Plus de crédits. <Link to="/compte" className="font-bold underline">Recharger</Link></p>
      )}
      <p className="text-center text-xs text-muted-foreground">Vérifiez le dessin avant de créer votre fichier. Le prix final dépend de la complexité du fichier obtenu (points, fils, coupes) ; il est affiché avant le téléchargement et l'acompte est déduit.</p>
      </>}
      {!src && (
        <div className="card-atelier p-5">
          <p className="font-display text-lg font-semibold">Conseils pour une bonne photo</p>
          <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
            {["Photo de face, sans angle ni pli sur le motif", "Bonne lumière, sans reflet ni flou", "Recadrez au plus près de la broderie", "Indiquez la largeur réelle voulue sur le vêtement"].map((t) => (
              <li key={t} className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-3 shrink-0 rounded-full bg-primary" />{t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Écran d'attente : pourcentage qui avance en continu, étape en cours et étapes déjà faites.
 *  Pendant les longs appels à l'IA (1 à 2 min), l'avancement progresse doucement vers l'étape suivante
 *  sans jamais l'atteindre : la personne voit que le travail continue, et 100 % veut dire « terminé ». */
function EnCours({ etape }: { etape: Etape }) {
  const [aff, setAff] = useState(etape.progression);
  const [depuis, setDepuis] = useState(() => Date.now());
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [faites, setFaites] = useState<string[]>([]);
  const precedente = useRef(etape);
  useEffect(() => {
    const avant = precedente.current;
    if (avant.message !== etape.message) {
      if (avant.message && !/^Préparation/.test(avant.message)) setFaites((f) => [...f.filter((m) => m !== avant.message), avant.message].slice(-4));
      setDepuis(Date.now());
      setMaintenant(Date.now());
    }
    precedente.current = etape;
    setAff((a) => Math.max(a, etape.progression));
  }, [etape]);
  useEffect(() => {
    const t = window.setInterval(() => {
      setMaintenant(Date.now());
      // plafond : à mi-chemin vers 0,97, jamais au-delà ; approche douce (constante de 45 s)
      setAff((a) => {
        if (etape.progression >= 1) return 1;
        const plafond = Math.min(0.97, etape.progression + Math.max(0.06, (0.97 - etape.progression) * 0.5));
        return Math.max(a, a + (plafond - a) * (1 - Math.exp(-0.5 / 45)));
      });
    }, 500);
    return () => window.clearInterval(t);
  }, [etape.progression]);
  const pct = Math.min(100, Math.floor(aff * 100));
  const secondes = Math.max(0, Math.floor((maintenant - depuis) / 1000));
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center text-center animate-float-in" role="status" aria-live="polite">
      <div className="relative h-40 w-40">
        <div className="absolute inset-0 rounded-full border-4 border-primary/15" />
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--gold)" strokeWidth="4" strokeLinecap="round"
            pathLength={100} style={{ strokeDasharray: `${aff * 100} 100`, transition: "stroke-dasharray .5s linear" }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <Sparkles className="mb-1 h-5 w-5 text-primary" style={{ animation: "spin-slow 6s linear infinite" }} aria-hidden />
          <span className="font-display text-4xl font-bold tabular-nums">{pct}<span className="text-xl text-muted-foreground">%</span></span>
        </div>
      </div>
      <p className="mt-7 font-display text-xl font-semibold">{etape.message}</p>
      <p className="mt-1 text-xs tabular-nums text-muted-foreground">en cours depuis {secondes < 60 ? `${secondes} s` : `${Math.floor(secondes / 60)} min ${String(secondes % 60).padStart(2, "0")} s`}</p>
      {faites.length > 0 && <ul className="mt-5 w-full max-w-xs space-y-1.5 text-left text-sm text-muted-foreground">
        {faites.map((m) => <li key={m} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden /><span>{m.replace(/…$/, "")}</span></li>)}
      </ul>}
      <p className="mt-6 max-w-xs text-sm text-muted-foreground">Comptez 2 à 4 minutes : l'IA analyse le motif, le redessine puis vérifie chaque détail. Gardez l'écran allumé.</p>
    </div>
  );
}

function ResultatVue({ res, titre, tissu, onAutre, onRetouche }: { res: Resultat; titre: string; tissu: string; onAutre: () => void; moteur: MoteurNumerisation; onRetouche: (r: Partial<Resultat>) => void }) {
  const [retouche, setRetouche] = useState(false);
  // un fichier par emplacement du vêtement (devant, manches…), chacun pour son propre cadre de machine
  const fichiers = [{ nom: res.emplacement, pattern: res.pattern, dst: res.dst, exp: res.exp, plan: res.plan, largeurMm: res.largeurMm, stats: res.stats }, ...res.autres.map((a) => ({ nom: a.nom, pattern: a.pattern, dst: a.dst, exp: a.exp, plan: a.plan, largeurMm: a.largeurMm, stats: a.stats }))];
  const [sel, setSel] = useState(0);
  const f = fichiers[sel] ?? fichiers[0]!;
  const nom = nomFichier(titre) + (fichiers.length > 1 ? `_${f.nom}` : "");
  if (retouche) return <Retouche designId={res.designId} plan={res.plan} largeurMm={res.largeurMm} titre={titre} tissu={tissu} onAnnuler={() => setRetouche(false)} onFin={(r) => { onRetouche(r); setRetouche(false); window.scrollTo({ top: 0 }); }} />;
  return (
    <div className="space-y-4 animate-float-in">
      <div>
        <p className="eyebrow">Fichier prêt · Atelier (GPT)</p>
        <h1 className="font-display text-[1.9rem] font-bold leading-tight">{titre}</h1>
      </div>
      {fichiers.length > 1 && (
        <div className="card-atelier p-3">
          <p className="px-1 text-sm font-semibold">{fichiers.length} emplacements : un fichier par cadre de machine</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {fichiers.map((x, i) => (
              <button key={x.nom + i} onClick={() => setSel(i)} className={`chip ${i === sel ? "!border-primary !bg-primary !text-primary-foreground" : ""}`}>{i + 1}. {NOMS_EMPLACEMENTS[x.nom] ?? x.nom}</button>
            ))}
          </div>
          <p className="mt-2 px-1 text-xs text-muted-foreground">Brodez dans l'ordre : quand un emplacement est fini, changez de cadre et lancez le suivant.</p>
        </div>
      )}
      <Visionneuse key={sel} pattern={f.pattern} hauteur="h-[55vh]" tissu={tissu} titre={titre} />
      {res.controle && res.controle.note !== null && (
        <div className="card-atelier p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-primary" />Contrôle qualité IA</span>
            <span className="rounded-lg bg-primary/15 px-2.5 py-1 font-display text-lg font-bold text-primary">{res.controle.note}/10</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{res.controle.reconstitue ? "Tracé du dessin reconstitué que vous avez validé" : res.controle.methode === "perles" ? "Broderie perlée relevée case par case sur la grille de la photo" : res.controle.methode === "ia" ? "Version retenue : mise au propre par l'IA (formes nettes)" : "Version retenue : tracé direct de la photo"}</p>
          {res.controle.corrige.length > 0 && <p className="mt-2 text-sm text-emerald-400">Corrigé automatiquement : {res.controle.corrige.join(", ")}.</p>}
          {res.controle.defauts.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
              {res.controle.defauts.map((d) => <li key={d} className="flex gap-2"><span className="mt-2 h-1 w-2 shrink-0 rounded-full bg-primary" />{d}</li>)}
            </ul>
          )}
          {res.controle.photo_suffisante === false && !res.controle.reconstitue ? (
            <p className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">Photo trop éloignée : le dessin fin de cette broderie n'est pas lisible, le fichier ne peut pas être fidèle. Prenez un gros plan de la broderie seule, bien de face (le crédit de cette numérisation vous sera rendu sur demande).</p>
          ) : res.controle.note < 7 && <p className="mt-2 text-xs text-muted-foreground">Pour un meilleur résultat : une photo plus nette, prise de près et bien de face.</p>}
        </div>
      )}
      {fichiers.length === 1 && (
        <button onClick={() => setRetouche(true)} className="card-atelier flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.99]">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><SlidersHorizontal className="h-5 w-5" /></span>
          <span><span className="block font-semibold">Retoucher le fichier</span><span className="block text-xs text-muted-foreground">Supprimer un élément, alléger les points, changer la taille. Gratuit.</span></span>
        </button>
      )}
      <ReglementNumerisation designId={res.designId} version={res.stats.points}>
        <CadreMachine f={f} titre={titre} tissu={tissu} nom={nom} />
        <button onClick={() => telecharger(f.dst, `${nom}.dst`)} className="btn-or w-full py-4 text-lg">
          <Download className="h-5 w-5" /> Télécharger le .DST
        </button>
        <button onClick={() => telecharger(f.exp, `${nom}.exp`)} className="btn-ligne w-full py-3">Format .EXP (Melco)</button>
      </ReglementNumerisation>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">Faites toujours un essai sur une chute du même tissu, avec un entoilage adapté.</p>
      <button onClick={onAutre} className="w-full rounded-2xl py-3 font-semibold text-primary">Numériser une autre broderie</button>
    </div>
  );
}

/** Taille du cadre de la machine : si le motif ne tient pas, il est découpé en plusieurs fichiers à la même échelle,
 *  avec des croix de repère identiques de part et d'autre de chaque coupe. */
function CadreMachine({ f, titre, tissu, nom }: { f: { plan: Resultat["plan"]; largeurMm: number; stats: Resultat["stats"] }; titre: string; tissu: string; nom: string }) {
  const [id, setId] = useState(() => { try { return localStorage.getItem("brodia_cadre") ?? "20x30"; } catch { return "20x30"; } });
  const cadre = CADRES.find((c) => c.id === id) ?? CADRES[2]!;
  const t = tenue(f.stats.largeur_mm, f.stats.hauteur_mm, cadre);
  const morceaux = useMemo(() => {
    if (t.etat !== "decouper" || t.morceaux < 2) return [];
    try { return fabriquerMorceaux(decouper(f.plan, f.largeurMm, cadre), titre, tissu); } catch { return []; }
  }, [f.plan, f.largeurMm, cadre, titre, tissu, t.etat, t.morceaux]);
  const choisir = (v: string) => { setId(v); try { localStorage.setItem("brodia_cadre", v); } catch { /* stockage indisponible */ } };
  return (
    <div className="card-atelier p-4">
      <label className="flex items-center justify-between gap-3 text-sm font-semibold">
        Cadre de ma machine
        <select value={id} onChange={(e) => choisir(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm">
          {CADRES.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
      </label>
      {t.etat === "ok" && <p className="mt-2 text-sm text-emerald-400">Le motif ({(f.stats.largeur_mm / 10).toFixed(1)} × {(f.stats.hauteur_mm / 10).toFixed(1)} cm) tient dans ce cadre.</p>}
      {t.etat === "pivoter" && <p className="mt-2 text-sm text-amber-200">Le motif tient si vous le faites pivoter de 90° sur la machine.</p>}
      {t.etat === "decouper" && !morceaux.length && <p className="mt-2 text-sm text-amber-200">Le motif ({(f.stats.largeur_mm / 10).toFixed(1)} × {(f.stats.hauteur_mm / 10).toFixed(1)} cm) est trop large pour ce cadre, même découpé. Choisissez un cadre plus grand ou une largeur plus petite.</p>}
      {morceaux.length > 1 && (
        <div className="mt-2 space-y-2">
          <p className="text-sm text-amber-200">Trop grand pour ce cadre : le motif est découpé en {morceaux.length} fichiers, à la même taille.</p>
          <p className="text-xs leading-relaxed text-muted-foreground">Chaque fichier commence par des petites croix de repère (fil de couleur à retirer ensuite). Brodez le morceau 1, puis recadrez le tissu et placez l'aiguille sur les croix du morceau 1 avant de lancer le morceau 2.</p>
          {morceaux.map((m) => {
            const st = statsPattern(m.pattern);
            return (
              <div key={m.index} className="flex items-center justify-between gap-2 rounded-xl border border-border p-2">
                <span className="text-sm">Morceau {m.index + 1} · {(st.largeur_mm / 10).toFixed(1)} × {(st.hauteur_mm / 10).toFixed(1)} cm</span>
                <span className="flex gap-2">
                  <button onClick={() => telecharger(new Blob([writeDST(m.pattern) as BlobPart]), `${nom}_morceau${m.index + 1}.dst`)} className="btn-or px-3 py-1.5 text-sm">.DST</button>
                  <button onClick={() => telecharger(new Blob([writeEXP(m.pattern) as BlobPart]), `${nom}_morceau${m.index + 1}.exp`)} className="btn-ligne px-3 py-1.5 text-sm">.EXP</button>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Le client vérifie que le dessin reconstitué par l'IA est bien son motif, avant tout tracé. */
function ValiderDessin({ photo, dessin, nom, repondre, mimetisme }: { photo: string; dessin: string; nom: string; repondre: (r: "dessin" | "photo" | "refaire") => void; moteur: MoteurNumerisation; mimetisme?: InfoMimetisme }) {
  type Vue="cote"|"calque"|"photo"|"dessin"|"ecarts"|"clignoter";
  const [vue,setVue]=useState<Vue>("cote");
  const [opacite,setOpacite]=useState(65);
  const [alterne,setAlterne]=useState(false);
  useEffect(()=>{
    if(vue!=="clignoter")return;
    const timer=window.setInterval(()=>setAlterne(v=>!v),900);
    return ()=>window.clearInterval(timer);
  },[vue]);
  const vues:{id:Vue;nom:string}[]=[
    {id:"cote",nom:"Côte à côte"},{id:"calque",nom:"Calque"},{id:"photo",nom:"Original"},
    {id:"dessin",nom:"Dessin"},{id:"clignoter",nom:"Alternance"},
    ...(mimetisme?.ecarts?[{id:"ecarts" as const,nom:"Écarts"}]:[])
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Vérification · {NOMS_EMPLACEMENTS[nom] ?? nom}</p>
        <h1 className="mt-1 font-display text-2xl font-bold">Est-ce bien votre motif ?</h1>
        <p className="mt-1 text-sm text-muted-foreground">L'IA a remis la broderie au propre, à plat et en haute définition. Comparez avec votre photo : chaque élément doit être le même, à la même place.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Modes de comparaison">
        {vues.map(v=><button key={v.id} aria-pressed={vue===v.id} onClick={()=>setVue(v.id)} className={`chip ${vue===v.id?"!border-primary !bg-primary !text-primary-foreground":""}`}>{v.nom}</button>)}
      </div>
      {vue==="cote"?(
        <div className="grid grid-cols-2 gap-3">
          <figure className="card-atelier overflow-hidden p-2"><img src={photo} alt="Votre photo" className="h-72 w-full object-contain" /><figcaption className="mt-1 text-center text-xs text-muted-foreground">Votre photo</figcaption></figure>
          <figure className="card-atelier overflow-hidden p-2"><img src={dessin} alt="Dessin reconstitué" className="h-72 w-full object-contain" /><figcaption className="mt-1 text-center text-xs text-muted-foreground">Dessin reconstitué</figcaption></figure>
        </div>
      ):(
        <div className="card-atelier overflow-hidden p-2">
          <div className="relative h-[52vh] min-h-64 overflow-hidden rounded-xl">
            <img src={vue==="dessin"||(vue==="clignoter"&&alterne)?dessin:vue==="ecarts"&&mimetisme?.ecarts?mimetisme.ecarts:photo} alt={vue==="ecarts"?"Carte indicative des écarts":"Comparaison du motif"} className="absolute inset-0 h-full w-full object-contain"/>
            {vue==="calque"&&<img src={mimetisme?.calque??dessin} alt="Tracé superposé" className="pointer-events-none absolute inset-0 h-full w-full object-contain" style={{opacity:opacite/100}}/>}
          </div>
          {vue==="calque"&&<label className="block px-3 py-2 text-sm">Opacité du calque : {opacite}%<input aria-label="Opacité du calque" type="range" min={0} max={100} value={opacite} onChange={e=>setOpacite(Number(e.target.value))} className="mt-2 w-full accent-[var(--gold)]"/></label>}
          {vue==="ecarts"&&<p className="px-2 py-2 text-xs">Cyan : fil détecté manquant près du tracé. Orange : tracé sans fil détecté. Les ombres et reflets peuvent tromper la mesure ; vérifiez aussi les zones éloignées du dessin.</p>}
          {vue==="clignoter"&&<p className="px-2 py-2 text-xs">Alternance entre les deux images dans le même repère.</p>}
        </div>
      )}
      {mimetisme&&<div className="card-atelier space-y-1 p-3 text-sm">
        <p className="font-semibold">Contrôle géométrique local</p>
        {mimetisme.fiable&&mimetisme.avant!==undefined&&mimetisme.apres!==undefined?<><p>Recouvrement local des pixels détectés : {Math.round(mimetisme.avant*100)}% → {Math.round(mimetisme.apres*100)}% · {mimetisme.ajustements} ajustement(s) retenu(s).</p>{typeof mimetisme.couverture==="number"&&<p>Fil de la photo couvert par le dessin : {Math.round(mimetisme.couverture*100)}%</p>}<p className="text-xs text-muted-foreground">Indicateur visuel, pas une note de qualité de broderie. Vérifiez les petits détails avant d'accepter.</p></>:<p className="text-xs text-muted-foreground">{typeof mimetisme.couverture==="number"?`Fil de la photo couvert par le dessin : ${Math.round(mimetisme.couverture*100)}%. `:""}Mesure automatique incertaine sur cette photo. Le dessin reste inchangé : utilisez le calque pour vérifier.</p>}
      </div>}
      <button onClick={() => repondre("dessin")} className="btn-or w-full py-4 text-lg">Oui, c'est mon motif</button>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => repondre("refaire")} className="btn-ligne py-3 text-sm">Refaire le dessin</button>
        <button onClick={() => repondre("photo")} className="btn-ligne py-3 text-sm">Refuser le dessin</button>
      </div>
    </div>
  );
}
