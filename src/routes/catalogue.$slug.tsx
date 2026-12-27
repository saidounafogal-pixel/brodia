import {Decouvrir} from "@/components/atelier/decouvrir";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { TailleModele } from "@/components/taille-modele";
import { redimensionnerDST } from "@/lib/broderie/redimensionner-dst";
import { ChoixTissu, tissuMemorise } from "@/components/ChoixTissu";
import { tissuPar } from "@/lib/broderie/tissus";
import { toast } from "sonner";
import { ArrowLeft, Download, ShieldCheck, Clock, Layers, Check, Loader2, Maximize2, ImageOff, Eye } from "lucide-react";
import { VisionneuseFichier, decoderPoints } from "@/components/VisionneuseFichier";
import { CoutureAssociee, useTenues } from "@/components/catalogue-tenues";
import { CarteModele } from "@/components/carte-modele";
import { AppShell } from "@/components/AppShell";
import { Prix, Fils, Stat, nomFichier } from "@/components/ui-brodia";
import { supabase } from "@/integrations/supabase/client";
import { useCatalogue, useAchats, apercuUrl, dureeMin, type Modele } from "@/lib/catalogue";
import { useProfile } from "@/lib/profile";
import { useSession } from "@/hooks/use-session";
import { estMaitre, formatsModele, MARQUES, type FormatMaitre } from "@/lib/catalogue-maitres";
import { acheterModele, planModele, lienMaitre, ficheAchetee, visionneuseModele } from "@/lib/catalogue.functions";
import { sanitize, buildDesign, policesDuPlan } from "@/lib/broderie/plan";
import { chargerPolices } from "@/lib/broderie/fonts";
import { writeDST, writeEXP } from "@/lib/broderie/formats";
import { telecharger } from "@/lib/broderie/numeriser";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ListePacks, PaiementPack, type Pack } from "@/components/recharge";

export const Route = createFileRoute("/catalogue/$slug")({ component: FicheRoute });

const CAT: Record<string, string> = { plastron: "Plastron", motif: "Motif", col: "Col", bordure: "Bordure", manche: "Manche", ensemble: "Ensemble" };

function FicheRoute(){const {slug}=Route.useParams();return <AppShell large><Fiche key={slug}/></AppShell>;}

function Fiche() {
  const { slug } = Route.useParams();
  const session = useSession();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const { data: achats } = useAchats(!!session);
  const {data:collection}=useCatalogue();
  const {data:tenues}=useTenues();
  const { data: m, isLoading, isError, refetch } = useQuery({
    queryKey: ["modele", slug, session?.user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("catalogue_items").select("*").eq("slug", slug).eq("published",true).maybeSingle();
      if (error) throw error;
      return (data ?? (session ? await ficheAchetee({data:{slug}}) : null)) as unknown as Modele | null;
    },
  });
  const [zoom,setZoom]=useState(1);
  const [pleinEcran,setPleinEcran]=useState(false);
  const [vue,setVue]=useState(false);
  const [exacte,setExacte]=useState(true);
  const [imageErreur,setImageErreur]=useState(false);
  const [echelle, setEchelle] = useState(1);
  const [visuel,setVisuel]=useState<"tenue"|"broderie">("tenue");
  const [confirmer, setConfirmer] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tissu, setTissu] = useState(tissuMemorise);
  const [pack, setPack] = useState<Pack | null>(null);

  if (isLoading) return <div className="skeleton-or aspect-[4/5] rounded-3xl" />;
  if (isError) return <div className="card-atelier p-4">Fiche indisponible. <button className="text-primary underline" onClick={()=>void refetch()}>Réessayer</button></div>;
  if (!m) return <p className="py-16 text-center text-muted-foreground">Modèle introuvable.</p>;

  // Espace client final : ni crédits, ni fichiers machine, uniquement la confection auprès de son atelier.
  // Le client final commande depuis l'espace de son atelier, sans crédits ni fichiers machine.
  if (!session || profile?.espace==="client" || profile?.espace==="visiteur") return <Decouvrir initialModele={m.id}/>;
  if(!profile)return <p>Chargement…</p>;
  const base = Number(m.width_mm ?? 100) / 10;
  const fixe=estMaitre(m.stats),formats=formatsModele(m.stats);
  if(vue&&m)return <VisionneuseFichier titre={m.title} note={exacte?undefined:"Simulation de démonstration : mêmes points, fils et coupes que le fichier réel, piqûres légèrement décalées. Le fichier exact s'obtient à l'achat."} chargerPattern={async()=>{const r=await visionneuseModele({data:{itemId:m.id}});setExacte(r.exact);return decoderPoints(r.points,r.titre,r.threads);}} onFermer={()=>setVue(false)}/>;
  const ajustable = !fixe || formats.includes("dst");
  const ratio = ajustable ? echelle : 1;
  const L = base * ratio;
  const possede = !!session && (achats ?? []).some((a) => a.item_id === m.id);
  const fils = (m.threads ?? []) as string[];
  const photos=new Map((tenues??[]).map(t=>[t.broderie.id,t.photo]));
  const similaires=(collection??[]).filter(v=>v.id!==m.id&&v.category===m.category).slice(0,6);

  async function acheter() {
    setBusy("achat");
    try {
      const r = await acheterModele({ data: { itemId: m!.id } });
      if (!r.ok) {
        toast.error(r.message);
        if (r.code === "credits" || r.code === "limite") await qc.invalidateQueries({ queryKey: ["profil"] });
        return;
      }
      toast.success("Modèle acheté ! Il est dans « Mes fichiers ».");
      setConfirmer(false);
      await Promise.all([qc.invalidateQueries({ queryKey: ["achats"] }), qc.invalidateQueries({ queryKey: ["profil"] }),qc.invalidateQueries({queryKey:["achats-detail"]})]);
    } catch(e){toast.error(e instanceof Error?e.message:"Achat impossible.");} finally { setBusy(null); }
  }

  async function fichier(format: FormatMaitre) {
    setBusy(format);
    try {
      if(fixe){
        const {url}=await lienMaitre({data:{itemId:m!.id,format}});
        if(format!=="dst"||ratio===1){window.location.assign(url);return;}
        const response=await fetch(url,{cache:"no-store"});
        if(!response.ok)throw Error("Fichier maître indisponible. Réessayez.");
        const {bytes,widthMm,heightMm}=redimensionnerDST(new Uint8Array(await response.arrayBuffer()),ratio);
        const taille=`${(widthMm/10).toFixed(1)}x${(heightMm/10).toFixed(1)}cm`;
        telecharger(new Blob([bytes as BlobPart],{type:"application/octet-stream"}),`${m!.slug}_${taille}.dst`);
        toast.success(`DST adapté : ${taille.replace("x"," × ")}`);
        return;
      }
      if(format!=="dst"&&format!=="exp")throw Error("Format indisponible.");
      const src = await planModele({ data: { itemId: m!.id } });
      const plan = sanitize(JSON.parse(src.plan));
      await chargerPolices(policesDuPlan(plan));
      const p = buildDesign(plan, L * 10, src.slug.slice(0, 16), tissu).build();
      const bytes = format === "dst" ? writeDST(p) : writeEXP(p);
      telecharger(new Blob([bytes as BlobPart]), `${nomFichier(m!.title)}_${L.toFixed(1)}cm.${format}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Téléchargement impossible.");
    } finally { setBusy(null); }
  }

  return (
    <div className="space-y-5 pb-6 animate-float-in">
      <Link to="/catalogue" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground"><ArrowLeft className="h-4 w-4" />Catalogue</Link>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1fr] lg:gap-10">
      <div className="space-y-2 lg:sticky lg:top-24">
       {photos.get(m.id)&&<div className="grid grid-cols-2 gap-1 rounded-full border border-white/10 bg-white/[.04] p-1 text-sm font-semibold">{(["tenue","broderie"] as const).map(v=><button key={v} onClick={()=>setVisuel(v)} aria-pressed={visuel===v} className={"rounded-full py-2 transition "+(visuel===v?"bg-primary text-primary-foreground":"text-muted-foreground")}>{v==="tenue"?"Tenue portée":"Broderie seule"}</button>)}</div>}
       {photos.get(m.id)&&visuel==="tenue"?<div className="overflow-hidden rounded-[1.5rem] border border-white/10 shadow-xl shadow-black/20"><img src={photos.get(m.id)} alt={"Tenue portée : "+m.title} className="max-h-[72vh] w-full object-cover object-top"/></div>:
      <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#0d0b0a] p-3 shadow-xl shadow-black/20">
        <div className="mb-2 flex justify-between px-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground"><span>Aperçu du motif</span><span className="text-primary">{Math.round(zoom*100)} %</span></div>
        <div className="relative rounded-xl bg-[#0c101d]">
          {m.preview_path&&!imageErreur?<><div className="max-h-[65vh] overflow-auto rounded-xl"><img src={apercuUrl(m)} onError={()=>setImageErreur(true)} alt={m.title} style={{width:zoom*100+"%",maxWidth:"none",maxHeight:zoom===1?"60vh":undefined}} className="mx-auto h-auto object-contain"/></div>
          <button type="button" aria-label="Afficher l’aperçu en grand" onClick={()=>setPleinEcran(true)} className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-black/60 text-white"><Maximize2 className="h-4 w-4"/></button></>:<div className="grid min-h-52 place-items-center text-center text-sm text-muted-foreground"><div><ImageOff className="mx-auto mb-2 h-7 w-7"/>Aperçu indisponible</div></div>}
        </div>
        <div className="mt-2 flex items-center gap-3 px-2 py-1"><span className="text-xs text-muted-foreground">Zoom</span><input aria-label="Zoom de l'aperçu" disabled={!m.preview_path||imageErreur} type="range" min={1} max={3} step={.25} value={zoom} onChange={e=>setZoom(Number(e.target.value))} className="min-w-0 flex-1 accent-[var(--gold)]"/><button className="chip text-xs" onClick={()=>setZoom(1)}>Réinitialiser</button></div>
      </div>}
      {fixe&&<button onClick={()=>setVue(true)} className="btn-ligne flex w-full items-center justify-center gap-2 py-3"><Eye className="h-4 w-4"/>Ouvrir dans la visionneuse</button>}
      </div>
      <div className="space-y-5">
      <div>
        <p className="eyebrow">{CAT[m.category] ?? "Modèle"}{m.featured ? " · Coup de cœur" : ""}</p>
        <h1 className="mt-1 font-display text-[2.1rem] font-bold leading-tight lg:text-[2.7rem]">{m.title}</h1>
        <div className="mt-3 flex items-center gap-3"><Prix n={m.price_credits} className="text-lg text-primary"/>{possede&&<span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">Dans ma bibliothèque</span>}</div>
        {m.description && <p className="mt-2 leading-relaxed text-muted-foreground">{m.description}</p>}
        <div className="mt-3 flex flex-wrap gap-2">{m.tags.map((t) => <span key={t} className="chip text-xs">{t}</span>)}</div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Taille" value={`${L.toFixed(1)} × ${((Number(m.height_mm ?? 0) / 10) * ratio).toFixed(1)} cm`} />
        <Stat label="Points" value={m.points ? `${fixe&&ratio===1?"":"≈ "}${Math.round(m.points * (fixe?1:ratio * ratio)).toLocaleString("fr-FR")}` : "—"} />
        <Stat label="Durée machine" value={m.points ? `≈ ${dureeMin(Math.round(m.points * (fixe?1:ratio * ratio)))} min` : "—"} />
        <Stat label="Fils" value={String(fils.length)} />
      </div>

      {ajustable&&base>0&&Number(m.height_mm)>0&&<TailleModele width={base} height={Number(m.height_mm)/10} ratio={ratio} onChange={setEchelle} maitre={fixe} disabled={!!busy}/>}
      {!fixe&&<details className="card-atelier group px-4 py-3"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm [&::-webkit-details-marker]:hidden"><span className="text-muted-foreground">Tissu : <b className="text-foreground">{tissuPar(tissu).nom}</b></span><span className="font-semibold text-primary group-open:hidden">Changer</span><span className="hidden font-semibold text-primary group-open:inline">Fermer</span></summary><div className="mt-3"><ChoixTissu valeur={tissu} onChange={setTissu} /></div></details>}
      {fixe&&ratio!==1&&formats.some(f=>f!=="dst")&&<p className="text-xs text-muted-foreground">Le réglage s'applique au DST. Les autres formats restent à leur taille originale.</p>}
      <div className="card-atelier p-4"><p className="font-semibold">Formats disponibles</p><div className="mt-2 grid grid-cols-2 gap-2">{formats.map(f=><div key={f} className="rounded-xl border border-white/10 p-2"><p className="font-bold text-primary">.{f.toUpperCase()}</p><p className="text-xs text-muted-foreground">{MARQUES[f]}</p></div>)}</div><p className="mt-2 text-xs text-muted-foreground">Compatibilité selon le modèle et le cadre de votre machine.</p></div>

      {fils.length > 0 && <Fils fils={fils} />}

      <div className="sticky bottom-[6.2rem] z-20 -mx-3 bg-gradient-to-t lg:static lg:mx-0 lg:bg-none lg:px-0 from-[oklch(0.13_0.012_45)] via-[oklch(0.13_0.012_45/0.96)] to-transparent px-4 pb-3 pt-6">
        {!session ? (
          <Link to="/auth" search={{ mode: "signup" }} className="btn-or w-full py-4 text-lg">Créer un compte pour acheter</Link>
        ) : possede ? (
          <div className="space-y-2">
            {formats.map((f,i)=><button key={f} onClick={()=>fichier(f)} disabled={!!busy} className={`${i===0?"btn-or":"btn-ligne"} w-full py-3`}>{busy===f?<Loader2 className="h-4 w-4 animate-spin"/>:<Download className="h-4 w-4"/>} Télécharger .{f.toUpperCase()}{fixe&&f!=="dst"&&ratio!==1?" (original)":ratio!==1?" · "+L.toFixed(1)+" cm":""}</button>)}
          </div>
        ) : (
          <button onClick={() => setConfirmer(true)} className="btn-or w-full py-4 text-lg">{profile?.test&&!profile.admin?"Obtenir gratuitement":<>Acheter · <Prix n={m.price_credits} /></>}</button>
        )}
      </div>

      <div className="space-y-2 pb-2 text-sm text-muted-foreground">
        <p className="flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" />Achat définitif : retrouvez ce modèle dans Mes fichiers et retéléchargez les formats disponibles.</p>
        <p className="flex gap-2"><Layers className="h-4 w-4 shrink-0 text-primary" />Vérifiez le format accepté par votre machine.</p>
        <p className="flex gap-2"><Clock className="h-4 w-4 shrink-0 text-primary" />Faites un essai sur une chute du même tissu avec un entoilage adapté.</p>
      </div>

      </div></div>
      <CoutureAssociee broderieId={m.id}/>
      {similaires.length>0&&<section className="space-y-3"><h2 className="font-display text-xl font-semibold">Dans la même collection</h2><div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 no-scrollbar sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 lg:grid-cols-6">{similaires.map(v=><Link key={v.id} to="/catalogue/$slug" params={{slug:v.slug}} className="group block w-[42%] shrink-0 snap-start sm:w-auto"><CarteModele titre={v.title} tenue={photos.get(v.id)} broderie={apercuUrl(v)} bas={<span className="text-xs font-bold text-[#ffb37a]">{v.price_credits} crédit{v.price_credits>1?"s":""}</span>}/></Link>)}</div></section>}
      <Dialog open={pleinEcran} onOpenChange={setPleinEcran}>
        <DialogContent className="max-w-[95vw] rounded-2xl border-white/10 bg-[#0c101d] p-3 sm:max-w-4xl">
          <DialogHeader><DialogTitle className="pr-8 text-base">{m.title}</DialogTitle><DialogDescription className="text-xs">Aperçu du motif • taille réelle indiquée sur la fiche</DialogDescription></DialogHeader>
          <img src={apercuUrl(m)} alt={m.title} className="mx-auto max-h-[76vh] w-full object-contain"/>
        </DialogContent>
      </Dialog>
      <PaiementPack pack={pack} onClose={() => setPack(null)} email={profile?.email} telephone={profile?.phone} retour={m.slug} />
      <Dialog open={confirmer} onOpenChange={setConfirmer}>
        <DialogContent className="max-w-sm rounded-3xl border-white/10 bg-[oklch(0.18_0.012_45)]">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Acheter « {m.title} » ?</DialogTitle>
            <DialogDescription>
              {profile?.admin ? "Compte administrateur : accès gratuit, aucun crédit débité, vente non comptée." : profile?.test ? ((profile.test.dst_restants??0)>0 ? `Gratuit pendant la phase de test. Il vous reste ${profile.test.dst_restants} nouveau${(profile.test.dst_restants??0)>1?"x":""} modèle${(profile.test.dst_restants??0)>1?"s":""} aujourd'hui.` : "Phase de test : limite du jour atteinte. Revenez demain.") : `${m.price_credits} crédit${m.price_credits > 1 ? "s" : ""} seront utilisés. Il vous en reste ${profile?.credits ?? "…"}.`}
            </DialogDescription>
          </DialogHeader>
          {profile && !profile.illimite && profile.credits < m.price_credits ? (
            <div className="space-y-2">
              <p className="text-sm font-semibold">Crédits insuffisants : choisissez un pack, vous reviendrez ici après le paiement.</p>
              <ListePacks minimum={m.price_credits - profile.credits} onChoisir={(k) => { setConfirmer(false); setPack(k); }} />
            </div>
          ) : (
            <button onClick={acheter} disabled={busy === "achat" || (!!profile?.test && !profile.admin && (profile.test.dst_restants??0) <= 0)} className="btn-or w-full py-3.5">
              {busy === "achat" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />} Confirmer l'achat
            </button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
