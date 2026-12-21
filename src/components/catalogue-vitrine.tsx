import { ArrowRight, ChevronRight, Grid2X2, ScanLine, ShieldCheck, Download, FolderOpen } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { CATEGORIES } from "@/components/ui-brodia";

/** Vitrine responsive : une seule carte, avec une composition dédiée à chaque écran.
 * Le texte et le bouton restent en HTML, jamais incrustés dans les visuels. */
export function VitrineCouture({onExplorer}:{onExplorer:()=>void;photos?:string[]}){
  return <section aria-label="La collection BrodIA" className="relative isolate overflow-hidden rounded-2xl border border-[#f97316]/25 bg-[#0c0908] shadow-[0_8px_30px_-20px_#f97316] sm:rounded-[1.5rem]">
    <picture aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20 block">
      <source media="(min-width: 640px)" srcSet="/catalogue/prestige-desktop-v2.webp" />
      <img src="/catalogue/prestige-mobile-v2.webp" alt="" width={960} height={584} fetchPriority="high" decoding="async" className="h-full w-full object-cover object-[right_15%] sm:object-right" />
    </picture>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(8,6,5,.94)_0%,rgba(8,6,5,.66)_34%,rgba(8,6,5,.20)_58%,transparent_77%)] sm:bg-[linear-gradient(90deg,rgba(8,6,5,.85)_0%,rgba(8,6,5,.28)_40%,transparent_62%)]" />
    <div className="relative flex min-h-[clamp(188px,56vw,236px)] flex-col justify-center px-3.5 py-4 sm:aspect-[3/1] sm:min-h-[220px] sm:px-[5%] sm:py-6">
      <div className="flex w-[62%] min-w-0 flex-col items-start sm:w-[47%]">
        <p className="mb-2 text-[9px] font-bold uppercase leading-tight tracking-[.12em] text-[#ff8a46] sm:mb-3 sm:text-[clamp(10px,1.1vw,13px)] sm:tracking-[.2em]">Collection prestige</p>
        <h1 className="font-display text-[clamp(19px,5.9vw,31px)] font-extrabold leading-[1.08] tracking-[-.04em] text-[#fff8f3] sm:text-[clamp(27px,4.35vw,58px)] sm:leading-[1.08]">L’élégance<br/><span className="whitespace-nowrap text-[#ff751f]">prend forme.</span></h1>
        <p className="mt-2 max-w-[23rem] text-[11px] leading-[1.35] text-white/90 sm:mt-3 sm:text-[clamp(12px,1.3vw,17px)]">Des modèles brodés pour sublimer vos créations.</p>
        <button type="button" onClick={onExplorer} aria-label="Découvrir le catalogue" className="mt-3 inline-flex min-h-10 max-w-full items-center justify-center gap-1.5 rounded-lg bg-[#ff751f] px-3 text-[12px] font-extrabold whitespace-nowrap text-[#100a05] transition-colors hover:bg-[#ff984f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:mt-5 sm:min-h-11 sm:px-5 sm:text-sm">
          <span className="sm:hidden">Découvrir</span><span className="hidden sm:inline">Découvrir le catalogue</span><ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
        </button>
      </div>
    </div>
  </section>;
}

function Pictogramme({code}:{code:string}){
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-9 w-9 sm:h-11 sm:w-11" aria-hidden="true">
    {code==="plastron"?<><path d="M13 5 V24 M35 5 V24 M24 5 V12"/>{[17,27,37].map(y=><path key={y} d={`M24 ${y-5} l5 5 -5 5 -5 -5 Z`}/>)}</>:code==="col"?<><path d="M9 7 Q9 27 24 27 Q39 27 39 7 M14 7 Q14 22 24 22 Q34 22 34 7 M24 27 V40 M20 40 H28"/></>:code==="motif"?<>{[0,90,180,270].map(a=><path key={a} transform={`rotate(${a} 24 24)`} d="M24 24 C11 14 15 5 24 5 C33 5 37 14 24 24"/>)}<circle cx="24" cy="24" r="3"/></>:code==="bordure"?<><path d="M8 12 H40 M8 36 H40 M8 16 H40 M8 32 H40"/>{[12,20,28,36].map(x=><path key={x} d={`M${x} 18 l4 6 -4 6 -4 -6 Z`}/>)}</>:code==="manche"?<><path d="M13 5 L36 5 31 42 H17 Z M16 27 H33 M17 31 H32 M17 37 H31 M19 34 l4 3 4 -3 4 3"/></>:code==="ensemble"?<><path d="M18 6 H30 L43 13 39 25 34 22 V42 H14 V22 L9 25 5 13 Z M19 6 Q24 16 29 6 M24 12 V30 M19 17 V34 M29 17 V34"/></>:<><rect x="7" y="7" width="14" height="14" rx="3"/><rect x="27" y="7" width="14" height="14" rx="3"/><rect x="7" y="27" width="14" height="14" rx="3"/><rect x="27" y="27" width="14" height="14" rx="3"/></>}
  </svg>;
}

export function CategoriesCouture({cat,onSelect}:{cat:string;onSelect:(cat:string)=>void}){
  return <section aria-label="Collections de broderie" className="space-y-3">
    <div className="flex items-center justify-between"><h2 className="font-display text-lg font-semibold sm:text-xl">Explorer par collection</h2><button onClick={()=>onSelect("tous")} className="flex items-center gap-1 text-xs font-semibold text-primary">Tout voir <ChevronRight className="h-3.5 w-3.5"/></button></div>
    <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar sm:grid sm:grid-cols-7 sm:gap-4">
      {CATEGORIES.map(c=><button key={c.code} aria-pressed={cat===c.code} onClick={()=>onSelect(c.code)} className="group flex min-w-[59px] shrink-0 flex-col items-center gap-1.5 text-center sm:min-w-0">
        <span className={`grid h-14 w-14 place-items-center rounded-[1.1rem] border transition sm:h-[72px] sm:w-[72px] ${cat===c.code?"icone-braise border-transparent":"border-[oklch(0.72_0.19_45/0.22)] bg-[oklch(0.14_0.01_45)] text-primary shadow-[0_0_22px_-12px_oklch(0.7_0.19_45/0.7)] group-hover:border-primary/60"}`}><Pictogramme code={c.code}/></span>
        <span className={`text-[10px] font-medium sm:text-xs ${cat===c.code?"text-primary":"text-muted-foreground"}`}>{c.label}</span>
      </button>)}
    </div>
  </section>;
}

export function ReassuranceCatalogue(){
  return <div className="grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-white/[.025] py-3">
    {[{Icon:ShieldCheck,t:"Achat sécurisé"},{Icon:Download,t:"Fichiers machine"},{Icon:FolderOpen,t:"Accès permanent"}].map(({Icon,t})=><div key={t} className="flex flex-col items-center justify-center gap-1 px-1 text-center sm:flex-row sm:gap-2"><Icon className="h-4 w-4 text-primary"/><span className="text-[9px] font-medium text-muted-foreground sm:text-xs">{t}</span></div>)}
  </div>;
}
export function AccesCatalogue(){return <div className="grid grid-cols-2 gap-2">
  <Link to="/fichiers" className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-card p-3"><Grid2X2 className="h-5 w-5 shrink-0 text-primary"/><div className="min-w-0"><p className="text-xs font-semibold">Ma bibliothèque</p><p className="text-[10px] text-muted-foreground">Mes acquisitions</p></div><ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground"/></Link>
  <Link to="/numeriser" className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-card p-3"><ScanLine className="h-5 w-5 shrink-0 text-primary"/><div className="min-w-0"><p className="text-xs font-semibold">Numériser</p><p className="text-[10px] text-muted-foreground">Mon propre motif</p></div><ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground"/></Link>
</div>;}
