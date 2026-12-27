import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { NOMS_EMPLACEMENTS } from "@/lib/broderie/numeriser";
import { useState } from "react";
import { toast } from "sonner";
import { Download, Store, ScanLine, Loader2, Pencil, Ruler, SlidersHorizontal, Eye } from "lucide-react";
import { VisionneuseFichier } from "@/components/VisionneuseFichier";
import { Retouche } from "@/components/Retouche";
import { tissuMemorise } from "@/components/ChoixTissu";
import type { Plan } from "@/lib/broderie/plan";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle, Vide, nomFichier } from "@/components/ui-brodia";
import { useSession } from "@/hooks/use-session";
import { lienFichier, lienMaitre, mesModelesCatalogue, renommerNumerisation } from "@/lib/catalogue.functions";
import { apercuUrl } from "@/lib/catalogue";
import { BoutonReglement } from "@/components/ReglementNumerisation";

export const Route = createFileRoute("/_authenticated/fichiers")({ component: Fichiers });

function Fichiers() {
  const [onglet, setOnglet] = useState<"achats" | "numerisations">("achats");
  return (
    <div className="space-y-5">
      <PageTitle eyebrow="Ma bibliothèque" title="Mes fichiers" sub="Tout ce que vous avez acheté ou numérisé, prêt à retélécharger." />
      <div className="grid grid-cols-2 rounded-2xl border border-white/10 bg-white/[0.03] p-1">
        {(["achats", "numerisations"] as const).map((o) => (
          <button key={o} onClick={() => setOnglet(o)} className={`rounded-xl py-2.5 text-sm font-bold transition ${onglet === o ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
            {o === "achats" ? "Achats du catalogue" : "Mes numérisations"}
          </button>
        ))}
      </div>
      {onglet === "achats" ? <Achats /> : <Numerisations />}
    </div>
  );
}

function Achats() {
  const session=useSession();
  const [q,setQ]=useState(""),[limite,setLimite]=useState(30);
  const {data,isLoading,isError,refetch}=useQuery({queryKey:["achats-detail",session?.user.id],queryFn:()=>mesModelesCatalogue(),enabled:!!session});
  const [vue,setVue]=useState<{id:string;titre:string;threads:string[]}|null>(null);
  const normaliser=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const liste=(data??[]).filter(({item})=>normaliser(item.title+" "+(item.tags??[]).join(" ")).includes(normaliser(q)));
  if(vue)return <VisionneuseFichier titre={vue.titre} threads={vue.threads} charger={()=>lienMaitre({data:{itemId:vue.id,format:"dst"}})} onFermer={()=>setVue(null)}/>;
  if(isLoading)return <Grille/>;
  if(isError)return <div className="card-atelier p-4">Achats indisponibles. <button className="text-primary underline" onClick={()=>void refetch()}>Réessayer</button></div>;
  if(!data?.length)return <Vide icon={<Store className="h-7 w-7"/>} titre="Aucun achat pour l'instant" texte="Parcourez la collection de modèles prêts à broder." action={{to:"/catalogue",label:"Voir le catalogue"}}/>;
  return <div className="space-y-3">
    <div className="flex items-center justify-between"><p className="font-semibold">{data.length} modèle(s) acquis</p><Link to="/catalogue" className="text-xs text-primary">Explorer le catalogue</Link></div>
    <input className="field" placeholder="Rechercher dans mes achats…" value={q} onChange={e=>{setQ(e.target.value);setLimite(30);}}/>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{liste.slice(0,limite).map(({item,created_at})=><div key={item.id} className="overflow-hidden rounded-xl border border-white/10 bg-card">
      <Link to="/catalogue/$slug" params={{slug:item.slug}}><img src={apercuUrl(item)} alt={item.title} loading="lazy" className="aspect-square w-full object-contain bg-[#0d0b0a] p-1"/><div className="p-2"><p className="line-clamp-2 text-sm font-bold">{item.title}</p><p className="text-[10px] text-muted-foreground">Acheté le {new Date(created_at).toLocaleDateString("fr-FR")}</p></div></Link>
      <div className="p-2 pt-0"><Link to="/catalogue/$slug" params={{slug:item.slug}} className="btn-or w-full py-2 text-xs"><Ruler className="h-3.5 w-3.5"/> Ajuster et télécharger</Link><button onClick={()=>setVue({id:item.id,titre:item.title,threads:Array.isArray(item.threads)?(item.threads as unknown[]).map(String):[]})} className="btn-ligne mt-1.5 w-full py-1.5 text-xs"><Eye className="h-3.5 w-3.5"/> Visionner</button></div>
    </div>)}</div>
    {!liste.length&&<p className="text-sm text-muted-foreground">Aucun achat correspondant.</p>}
    {liste.length>limite&&<button onClick={()=>setLimite(v=>v+30)} className="btn-ligne w-full py-2">Afficher plus</button>}
  </div>;
}

function Numerisations() {
  const [busy, setBusy] = useState<string | null>(null);
  const qc = useQueryClient();
  const [aRetoucher, setARetoucher] = useState<{ id: string; titre: string; plan: Plan; largeurMm: number } | null>(null);
  const [vue, setVue] = useState<{ id: string; titre: string; threads: string[] } | null>(null);
  const ouvrirRetouche = async (id: string, titre: string) => {
    setBusy(id + "retouche");
    try {
      const { data: d, error } = await supabase.from("designs").select("plan,width_mm").eq("id", id).maybeSingle();
      const plan = d?.plan as Plan | null;
      if (error || !plan || !Array.isArray(plan.elements) || !plan.elements.length) throw Error("Ce fichier ne peut pas être retouché.");
      setARetoucher({ id, titre, plan, largeurMm: Number(d!.width_mm) || 150 });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Retouche indisponible."); }
    finally { setBusy(null); }
  };
  const { data, isLoading } = useQuery({
    queryKey: ["broderies"],
    queryFn: async () => {
      const { data, error } = await supabase.from("designs").select("id,title,status,width_mm,height_mm,preview_path,exp_path,created_at,stats,threads").eq("status", "pret").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return Promise.all(data.map(async (d) => {
        const { data: s } = d.preview_path ? await supabase.storage.from("designs").createSignedUrl(d.preview_path, 3600) : { data: null };
        return { ...d, apercu: s?.signedUrl ?? null };
      }));
    },
  });
  const dl = async (id: string, format: "dst" | "exp", emplacement?: number) => {
    setBusy(id + format + (emplacement ?? ""));
    try {
      const { url } = await lienFichier({ data: { designId: id, format, ...(emplacement ? { emplacement } : {}) } });
      window.location.href = url;
    } catch (e) { toast.error(e instanceof Error ? e.message : "Fichier indisponible."); }
    finally { setBusy(null); }
  };
  if (vue) return <VisionneuseFichier titre={vue.titre} threads={vue.threads} charger={() => lienFichier({ data: { designId: vue.id, format: "dst" } })} onFermer={() => setVue(null)} />;
  if (aRetoucher) return <Retouche designId={aRetoucher.id} plan={aRetoucher.plan} largeurMm={aRetoucher.largeurMm} titre={aRetoucher.titre} tissu={tissuMemorise()} onAnnuler={() => setARetoucher(null)} onFin={() => { setARetoucher(null); void qc.invalidateQueries({ queryKey: ["broderies"] }); }} />;
  if (isLoading) return <Grille />;
  if (!data?.length) return <Vide icon={<ScanLine className="h-7 w-7" />} titre="Aucune numérisation" texte="Une broderie vous plaît ? Prenez-la en photo, l'IA en fait un fichier machine." action={{ to: "/numeriser", label: "Numériser une broderie" }} />;
  return (
    <div className="grid grid-cols-2 gap-3">
      {data.map((d) => (
        <div key={d.id} className="overflow-hidden rounded-[1.3rem] border border-white/[0.08] bg-[oklch(0.18_0.012_45)]">
          <div className="aspect-[4/5] bg-[oklch(0.95_0.025_85)]">{d.apercu && <img src={d.apercu} alt={d.title} className="h-full w-full object-contain p-2" loading="lazy" />}</div>
          <div className="p-3">
            <Titre id={d.id} titre={d.title} />
            <p className="text-xs text-muted-foreground">{d.width_mm ? `${(Number(d.width_mm) / 10).toFixed(1)} × ${(Number(d.height_mm) / 10).toFixed(1)} cm` : ""} · {new Date(d.created_at).toLocaleDateString("fr-FR")}</p>
            <BoutonReglement designId={d.id}>
            <button onClick={() => dl(d.id, "dst")} className="btn-or mt-2 w-full py-2 text-sm">{busy === d.id + "dst" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}DST</button>
            <button onClick={() => setVue({ id: d.id, titre: d.title, threads: Array.isArray(d.threads) ? (d.threads as unknown[]).map(String) : [] })} className="btn-ligne mt-1.5 flex w-full items-center justify-center gap-1.5 py-1.5 text-xs"><Eye className="h-3.5 w-3.5" />Visionner</button>
            {d.exp_path && <button onClick={() => dl(d.id, "exp")} className="btn-ligne mt-1.5 w-full py-1.5 text-xs">EXP</button>}
            {((d.stats as { emplacements?: { nom: string; dst?: string }[] } | null)?.emplacements ?? []).slice(1).map((e, i) => e.dst && (
              <button key={i} onClick={() => dl(d.id, "dst", i + 1)} className="btn-ligne mt-1.5 w-full py-1.5 text-xs">DST {NOMS_EMPLACEMENTS[e.nom] ?? e.nom}</button>
            ))}
            </BoutonReglement>
            {!((d.stats as { emplacements?: unknown[] } | null)?.emplacements?.length) && (
              <button onClick={() => ouvrirRetouche(d.id, d.title)} className="btn-ligne mt-1.5 flex w-full items-center justify-center gap-1.5 py-1.5 text-xs">{busy === d.id + "retouche" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <SlidersHorizontal className="h-3.5 w-3.5" />}Retoucher</button>
            )}
            <Retour designId={d.id} />
          </div>
        </div>
      ))}
    </div>
  );
}

const DEFAUTS: [string, string][] = [["fil_casse", "Fil cassé, nœuds"], ["discontinu", "Trous, traits coupés"], ["trop_rempli", "Trop rempli, trop épais"], ["different", "Ne ressemble pas"], ["autre", "Autre"]];

/** Après la vraie broderie : le couturier dit si c'est réussi. Ces retours forment la mémoire d'atelier du logiciel. */
function Retour({ designId }: { designId: string }) {
  const [etat, setEtat] = useState<"rien" | "defaut" | "merci">("rien");
  const envoyer = async (reussi: boolean, defaut?: string) => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { error } = await supabase.from("design_retours" as never).upsert({ design_id: designId, user_id: u.user.id, reussi, defaut: defaut ?? null, updated_at: new Date().toISOString() } as never);
    if (error) return void toast.error("Avis non enregistré.");
    setEtat("merci");
  };
  if (etat === "merci") return <p className="mt-2 text-center text-xs text-emerald-400">Merci, le logiciel apprend de votre avis.</p>;
  if (etat === "defaut") return (
    <div className="mt-2 flex flex-wrap gap-1">
      {DEFAUTS.map(([k, l]) => <button key={k} onClick={() => envoyer(false, k)} className="chip !px-2 !py-1 text-[11px]">{l}</button>)}
    </div>
  );
  return (
    <div className="mt-2">
      <p className="text-center text-[11px] text-muted-foreground">Une fois brodé :</p>
      <div className="mt-1 flex gap-1.5">
        <button onClick={() => envoyer(true)} className="btn-ligne flex-1 py-1 text-xs">Réussi</button>
        <button onClick={() => setEtat("defaut")} className="btn-ligne flex-1 py-1 text-xs">Raté</button>
      </div>
    </div>
  );
}

const Grille = () => <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton-or aspect-[4/5] rounded-2xl" />)}</div>;
export { nomFichier };

/** Nom de la numérisation, modifiable d'un geste. */
function Titre({ id, titre }: { id: string; titre: string }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(titre);
  async function ok() {
    setEdit(false);
    if (v.trim() === titre || v.trim().length < 2) { setV(titre); return; }
    try { await renommerNumerisation({ data: { designId: id, titre: v.trim() } }); await qc.invalidateQueries(); }
    catch { toast.error("Renommage impossible."); setV(titre); }
  }
  return edit ? (
    <input autoFocus className="field h-8 px-2 py-1 text-sm" value={v} maxLength={80} onChange={(e) => setV(e.target.value)} onBlur={() => void ok()} onKeyDown={(e) => { if (e.key === "Enter") void ok(); if (e.key === "Escape") { setV(titre); setEdit(false); } }} />
  ) : (
    <button onClick={() => setEdit(true)} className="group flex w-full items-center gap-1.5 text-left" aria-label="Renommer">
      <span className="truncate font-display font-semibold">{v}</span><Pencil className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100" />
    </button>
  );
}
