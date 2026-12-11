import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { Search, Sparkles, Check, ImageOff, SlidersHorizontal, ArrowUpRight, X } from "lucide-react";
import { VitrineCouture, CategoriesCouture, ReassuranceCatalogue, AccesCatalogue } from "@/components/catalogue-vitrine";
import { CatalogueTenues, UniversCatalogue } from "@/components/catalogue-tenues";
import { AppShell } from "@/components/AppShell";
import { CATEGORIES, Piece } from "@/components/ui-brodia";
import { useCatalogue, useAchats, apercuUrl, type Modele } from "@/lib/catalogue";
import { formatsModele } from "@/lib/catalogue-maitres";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/catalogue/")({
  head: () => ({ meta: [{ title: "Bibliothèque de broderies — BrodIA" }, { name: "description", content: "Découvrez les modèles de broderie prêts à télécharger aux formats DST et EXP." }] }),
  component: () => <AppShell large><CatalogueDouble /></AppShell>,
});
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
type Tri = "selection" | "recent" | "populaire" | "prix";
const GRILLE = "grid grid-cols-2 gap-2.5 min-[360px]:grid-cols-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-5 xl:grid-cols-6";
const taille = (m: Modele) => m.width_mm && m.height_mm ? `${(Number(m.width_mm)/10).toFixed(1)} × ${(Number(m.height_mm)/10).toFixed(1)} cm` : "";
const ETAPE = 36;

function CatalogueDouble(){
 const [univers,setUnivers]=useState<"broderies"|"tenues">("broderies");
 return <div className="space-y-4"><UniversCatalogue value={univers} onChange={setUnivers}/>{univers==="broderies"?<Catalogue/>:<CatalogueTenues/>}</div>;
}
function Catalogue() {
  const session = useSession();
  const { data, isLoading, isError, refetch } = useCatalogue();
  const { data: achats } = useAchats(!!session);
  const [cat, setCat] = useState("tous");
  const [q, setQ] = useState("");
  const [tri, setTri] = useState<Tri>("selection");
  const [format,setFormat]=useState("tous");
  const [mesModeles, setMesModeles] = useState(false);
  const [limite, setLimite] = useState(ETAPE);
  const possedes = useMemo(() => new Set((session?achats??[]:[]).map(a => a.item_id)), [achats,session]);
  const grilleRef=useRef<HTMLElement>(null);
  const allerCollection=()=>grilleRef.current?.scrollIntoView({behavior:"smooth",block:"start"});
  const liste = useMemo(() => {
    const termes = norm(q.trim()).split(/\s+/).filter(Boolean);
    const items = (data ?? []).filter(m => {
      const texte = norm([m.title, m.category, CATEGORIES.find(c => c.code === m.category)?.label ?? "", ...(m.tags ?? []), m.description ?? ""].join(" "));
      return (cat === "tous" || m.category === cat) && (!mesModeles || possedes.has(m.id)) && (format==="tous"||formatsModele(m.stats).some(f=>f===format)) && termes.every(t => texte.includes(t));
    });
    if (tri === "recent") items.sort((a,b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    if (tri === "populaire") items.sort((a,b) => b.sales_count-a.sales_count);
    if (tri === "prix") items.sort((a,b) => a.price_credits-b.price_credits);
    return items;
  }, [data, q, cat, mesModeles, possedes, tri,format]);
  const vedettes = (data ?? []).filter(m => m.featured).slice(0,6);
  const accueil=!q.trim()&&cat==="tous"&&tri==="selection"&&format==="tous"&&!mesModeles;
  const nouveautes=[...(data??[])].sort((a,b)=>(b.created_at??"").localeCompare(a.created_at??"")).slice(0,6);
  const populaires=[...(data??[])].filter(m=>m.sales_count>0).sort((a,b)=>b.sales_count-a.sales_count).slice(0,6);
  const reset = () => {setQ("");setCat("tous");setFormat("tous");setMesModeles(false);setTri("selection");setLimite(ETAPE);};

  return <div className="space-y-5 pb-5 sm:space-y-7">
    <div className="flex items-end justify-between gap-2"><div><p className="eyebrow">BrodIA · La collection</p><h2 className="mt-1 font-display text-xl font-semibold sm:text-2xl">Votre prochain chef-d'œuvre</h2></div>{data&&<span className="shrink-0 text-[10px] text-muted-foreground sm:text-xs">{data.length.toLocaleString("fr-FR")} modèles</span>}</div>
    <label className="relative block">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-primary"/>
      <input aria-label="Rechercher une broderie" className="field !rounded-full pl-11 pr-10" placeholder="Rechercher un motif, un col, une collection…" value={q} onChange={e=>{setQ(e.target.value);setLimite(ETAPE);}}/>
      {q&&<button type="button" onClick={()=>{setQ("");setLimite(ETAPE);}} aria-label="Effacer la recherche" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground"><X className="h-4 w-4"/></button>}
    </label>
    {accueil&&<VitrineCouture onExplorer={allerCollection}/>}
    <CategoriesCouture cat={cat} onSelect={c=>{setCat(c);setLimite(ETAPE);if(c!=="tous")requestAnimationFrame(allerCollection);}}/>
    {accueil&&<ReassuranceCatalogue/>}
    {accueil&&nouveautes.length>0&&<section className="space-y-2.5"><div className="flex items-center justify-between gap-2"><h2 className="font-display text-lg font-semibold sm:text-xl">Les nouveautés</h2><button onClick={()=>{setTri("recent");setLimite(ETAPE);requestAnimationFrame(allerCollection);}} className="text-xs font-semibold text-primary">Tout voir</button></div><div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">{nouveautes.map(m=><div key={m.id} className="w-[126px] shrink-0 sm:w-40"><Carte m={m} possede={possedes.has(m.id)}/></div>)}</div></section>}
    {accueil&&vedettes.length>0&&<section className="space-y-2.5"><h2 className="flex items-center gap-2 font-display text-lg font-semibold sm:text-xl"><Sparkles className="h-4 w-4 text-primary"/> La sélection BrodIA</h2><div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">{vedettes.map(m=><div key={m.id} className="w-[126px] shrink-0 sm:w-40"><Carte m={m} possede={possedes.has(m.id)}/></div>)}</div></section>}
    {accueil&&populaires.length>0&&<section className="space-y-2.5"><div className="flex items-center justify-between gap-2"><h2 className="font-display text-lg font-semibold sm:text-xl">Les plus appréciés</h2><button onClick={()=>{setTri("populaire");setLimite(ETAPE);requestAnimationFrame(allerCollection);}} className="text-xs font-semibold text-primary">Tout voir</button></div><div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">{populaires.map(m=><div key={m.id} className="w-[126px] shrink-0 sm:w-40"><Carte m={m} possede={possedes.has(m.id)}/></div>)}</div></section>}
    <section ref={grilleRef} className="scroll-mt-24 space-y-3">
      <div className="flex items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold">{mesModeles?"Mes modèles":"Tous les modèles"}</h2>{data&&<span className="text-xs text-muted-foreground">{liste.length} résultat{liste.length>1?"s":""}</span>}</div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><SlidersHorizontal className="h-3.5 w-3.5"/><select aria-label="Trier les modèles" className="rounded-lg border border-white/10 bg-card px-2 py-2 text-xs text-foreground" value={tri} onChange={e=>{setTri(e.target.value as Tri);setLimite(ETAPE);}}><option value="selection">Sélection BrodIA</option><option value="recent">Nouveautés</option><option value="populaire">Populaires</option><option value="prix">Prix croissant</option></select></label>
      <select aria-label="Format de machine" className="rounded-lg border border-white/10 bg-card px-2 py-2 text-xs" value={format} onChange={e=>{setFormat(e.target.value);setLimite(ETAPE);}}><option value="tous">Tous formats</option>{["dst","exp","pes","jef","vp3"].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select>
      {session && <button aria-pressed={mesModeles} className={`chip text-xs ${mesModeles?"!border-primary !text-primary":""}`} onClick={()=>{setMesModeles(v=>!v);setLimite(ETAPE);}}>Mes achats</button>}
    </div>
      {isLoading && <div className={GRILLE}>{Array.from({length:12},(_,i)=><div key={i} className="skeleton-or aspect-[3/4] rounded-xl"/>)}</div>}
      {isError && <div className="card-atelier p-4 text-sm">Impossible de charger le catalogue. <button onClick={()=>void refetch()} className="text-primary underline">Réessayer</button></div>}
      <div className={GRILLE}>{liste.slice(0,limite).map(m=><Carte key={m.id} m={m} possede={possedes.has(m.id)}/>)}</div>
      {liste.length>limite && <button className="btn-ligne w-full py-3 text-sm" onClick={()=>setLimite(v=>v+ETAPE)}>Afficher plus de modèles · {Math.min(limite,liste.length)}/{liste.length}</button>}
      {data && !liste.length && <div className="card-atelier p-5 text-center text-sm text-muted-foreground"><p>{data.length?"Aucun modèle ne correspond à ces critères.":"La collection est en préparation."}</p>{data.length>0 && <button className="mt-2 text-primary underline" onClick={reset}>Réinitialiser les filtres</button>}</div>}
    </section>
    <AccesCatalogue/>
  </div>;
}

function Carte({m,possede}: {m: Modele; possede: boolean}){
  const [erreur,setErreur]=useState(false);
  const src=apercuUrl(m);
  return <Link to="/catalogue/$slug" params={{slug:m.slug}} className="group block min-w-0 overflow-hidden rounded-[1rem] border border-white/10 bg-[#1a2031] shadow-sm transition motion-safe:hover:-translate-y-0.5 hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary">
    <div className="relative aspect-square overflow-hidden bg-[#111726]">
      {src&&!erreur?<img src={src} alt={m.title} loading="lazy" decoding="async" onError={()=>setErreur(true)} className="h-full w-full object-contain p-2 transition-transform motion-safe:group-hover:scale-[1.04]"/>:<div className="grid h-full place-items-center text-muted-foreground"><ImageOff className="h-6 w-6"/></div>}
      {m.featured&&!possede&&<span className="absolute left-1.5 top-1.5 rounded-md bg-[#e8c587] px-1.5 py-0.5 text-[8px] font-bold text-[#182033]">Sélection</span>}
      {possede&&<span className="absolute right-1 top-1 rounded-full bg-emerald-700 p-1 text-white" aria-label="Acheté"><Check className="h-3 w-3"/></span>}
    </div>
    <div className="space-y-1.5 p-2 sm:p-3">
      <p className="line-clamp-2 min-h-[2.1em] text-xs font-semibold leading-tight text-[#f5efdf] sm:text-sm" title={m.title}>{m.title}</p>
      {taille(m)&&<p className="truncate text-[10px] text-muted-foreground" title={taille(m)}>{taille(m)}</p>}
      {m.points!==null&&m.points>0&&<p className="text-[10px] tabular-nums text-muted-foreground">{m.points.toLocaleString("fr-FR")} pts</p>}
      <div className="flex flex-wrap gap-0.5">{formatsModele(m.stats).map(f=><span key={f} className="rounded border border-white/10 px-1 py-0.5 text-[8px] font-semibold leading-none text-[#c7c8d0]">{f.toUpperCase()}</span>)}</div>
      <div className="flex items-center justify-between gap-1 border-t border-white/[.07] pt-1.5"><span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-bold text-primary">{!possede&&m.price_credits>0&&<Piece className="h-3 w-3"/>}{possede?"Acquis":m.price_credits===0?"Gratuit":m.price_credits+" cr."}</span><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><ArrowUpRight className="h-3.5 w-3.5"/></span></div>
    </div>
  </Link>;
}
