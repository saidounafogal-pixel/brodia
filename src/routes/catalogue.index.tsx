import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, Sparkles, Check, ImageOff, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CATEGORIES } from "@/components/ui-brodia";
import { useCatalogue, useAchats, apercuUrl, type Modele } from "@/lib/catalogue";
import { formatsModele } from "@/lib/catalogue-maitres";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/catalogue/")({
  head: () => ({ meta: [{ title: "Bibliothèque de broderies — BrodIA" }, { name: "description", content: "Découvrez les modèles de broderie prêts à télécharger aux formats DST et EXP." }] }),
  component: () => <AppShell large><Catalogue /></AppShell>,
});
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
type Tri = "selection" | "recent" | "populaire" | "prix";
const GRILLE = "grid grid-cols-2 gap-2 min-[360px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";
const taille = (m: Modele) => m.width_mm && m.height_mm ? `${(Number(m.width_mm)/10).toFixed(1)} × ${(Number(m.height_mm)/10).toFixed(1)} cm` : "";
const ETAPE = 36;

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
  const possedes = useMemo(() => new Set((achats ?? []).map(a => a.item_id)), [achats]);
  const cats = useMemo(() => CATEGORIES.filter(c => c.code === "tous" || data?.some(m => m.category === c.code)), [data]);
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
  const reset = () => {setQ("");setCat("tous");setFormat("tous");setMesModeles(false);setTri("selection");setLimite(ETAPE);};

  return <div className="space-y-4 pb-4">
    <section className="rounded-2xl border border-primary/20 bg-primary/[0.05] px-4 py-4 sm:px-6">
      <p className="eyebrow">Collection BrodIA</p>
      <h1 className="mt-1 font-display text-2xl font-bold leading-tight sm:text-3xl">Bibliothèque de broderies</h1>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">Choisissez votre motif, téléchargez le fichier machine et brodez.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-muted-foreground">
        {data && <span className="text-primary">{data.length.toLocaleString("fr-FR")} modèle{data.length>1?"s":""}</span>}
        <span className="rounded-md border border-white/10 px-2 py-1">DST · Tajima</span>
        <span className="rounded-md border border-white/10 px-2 py-1">EXP · Melco</span>
      </div>
    </section>
    <label className="relative block">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/>
      <input aria-label="Rechercher une broderie" className="field pl-10" placeholder="Motif, col, boubou, fleur…" value={q} onChange={e=>{setQ(e.target.value);setLimite(ETAPE);}}/>
    </label>
    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar" aria-label="Catégories">
      {cats.map(c=><button key={c.code} aria-pressed={cat===c.code} onClick={()=>{setCat(c.code);setLimite(ETAPE);}} className={`chip shrink-0 ${cat===c.code?"!border-primary !bg-primary !text-primary-foreground":""}`}>{c.label}</button>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><SlidersHorizontal className="h-3.5 w-3.5"/><select aria-label="Trier les modèles" className="rounded-lg border border-white/10 bg-card px-2 py-2 text-xs text-foreground" value={tri} onChange={e=>{setTri(e.target.value as Tri);setLimite(ETAPE);}}><option value="selection">Sélection BrodIA</option><option value="recent">Nouveautés</option><option value="populaire">Populaires</option><option value="prix">Prix croissant</option></select></label>
      <select aria-label="Format de machine" className="rounded-lg border border-white/10 bg-card px-2 py-2 text-xs" value={format} onChange={e=>{setFormat(e.target.value);setLimite(ETAPE);}}><option value="tous">Tous formats</option>{["dst","exp","pes","jef","vp3"].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select>
      {session && <button aria-pressed={mesModeles} className={`chip text-xs ${mesModeles?"!border-primary !text-primary":""}`} onClick={()=>{setMesModeles(v=>!v);setLimite(ETAPE);}}>Mes achats</button>}
    </div>
    {!q.trim() && cat==="tous" && tri==="selection" && format==="tous" && !mesModeles && vedettes.length>0 && <section className="space-y-2">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="h-4 w-4 text-primary"/> À découvrir</h2>
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">{vedettes.map(m=><div key={m.id} className="w-28 shrink-0 sm:w-36"><Carte m={m} possede={possedes.has(m.id)}/></div>)}</div>
    </section>}
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2"><h2 className="font-display text-lg font-semibold">{mesModeles?"Mes modèles":"Tous les modèles"}</h2>{data && <span className="text-xs text-muted-foreground">{liste.length} résultat{liste.length>1?"s":""}</span>}</div>
      {isLoading && <div className={GRILLE}>{Array.from({length:12},(_,i)=><div key={i} className="skeleton-or aspect-[3/4] rounded-xl"/>)}</div>}
      {isError && <div className="card-atelier p-4 text-sm">Impossible de charger le catalogue. <button onClick={()=>void refetch()} className="text-primary underline">Réessayer</button></div>}
      <div className={GRILLE}>{liste.slice(0,limite).map(m=><Carte key={m.id} m={m} possede={possedes.has(m.id)}/>)}</div>
      {liste.length>limite && <button className="btn-ligne w-full py-3 text-sm" onClick={()=>setLimite(v=>v+ETAPE)}>Afficher plus de modèles · {Math.min(limite,liste.length)}/{liste.length}</button>}
      {data && !liste.length && <div className="card-atelier p-5 text-center text-sm text-muted-foreground"><p>{data.length?"Aucun modèle ne correspond à ces critères.":"La collection est en préparation."}</p>{data.length>0 && <button className="mt-2 text-primary underline" onClick={reset}>Réinitialiser les filtres</button>}</div>}
    </section>
    <Link to="/numeriser" className="card-atelier flex items-center gap-3 p-3">
      <Sparkles className="h-5 w-5 shrink-0 text-primary"/><div><p className="text-sm font-semibold">Vous avez un autre modèle ?</p><p className="text-xs text-muted-foreground">Numérisez votre propre photographie.</p></div>
    </Link>
  </div>;
}

function Carte({m,possede}: {m: Modele; possede: boolean}){
  const [erreur,setErreur]=useState(false);
  const src=apercuUrl(m);
  return <Link to="/catalogue/$slug" params={{slug:m.slug}} className="group block min-w-0 overflow-hidden rounded-xl border border-white/10 bg-card transition hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary">
    <div className="relative aspect-square overflow-hidden bg-[#101422]">
      {src&&!erreur?<img src={src} alt={m.title} loading="lazy" decoding="async" onError={()=>setErreur(true)} className="h-full w-full object-contain p-1.5 transition-transform group-hover:scale-[1.04]"/>:<div className="grid h-full place-items-center text-muted-foreground"><ImageOff className="h-6 w-6"/></div>}
      {possede&&<span className="absolute right-1 top-1 rounded-full bg-emerald-700 p-1 text-white" aria-label="Acheté"><Check className="h-3 w-3"/></span>}
    </div>
    <div className="space-y-1 p-2">
      <p className="line-clamp-2 min-h-[2.1em] text-xs font-semibold leading-tight sm:text-sm" title={m.title}>{m.title}</p>
      {taille(m)&&<p className="truncate text-[10px] text-muted-foreground" title={taille(m)}>{taille(m)}</p>}
      <div className="flex items-center justify-between gap-1"><span className="truncate text-[9px] font-semibold text-muted-foreground">{formatsModele(m.stats).map(f=>f.toUpperCase()).join(" · ")}</span><span className="whitespace-nowrap text-[11px] font-bold text-primary">{possede?"Acquis":m.price_credits===0?"Gratuit":m.price_credits+" cr."}</span></div>
    </div>
  </Link>;
}
