import { useState } from "react";
import { ArrowUpRight, ChevronRight, Grid2X2, ScanLine, ShieldCheck, Download, FolderOpen } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { CATEGORIES } from "@/components/ui-brodia";

export function VitrineCouture({onExplorer}:{onExplorer:()=>void}){
  const [photo,setPhoto]=useState(true);
  return <section aria-label="La collection BrodIA" className="relative isolate overflow-hidden rounded-[1.5rem] border border-[#c7a66a]/25 bg-[#131b30] shadow-[0_12px_35px_-20px_#000]">
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,#63503a_0%,#222b42_40%,#101827_80%)]"/>
    {photo?<picture className="absolute inset-y-0 right-0 w-[59%] sm:inset-0 sm:w-full" aria-hidden="true">
      <source media="(max-width: 639px)" srcSet="/catalogue/hero-couture-mobile.webp"/>
      <img src="/catalogue/hero-couture.webp" onError={()=>setPhoto(false)} alt="" fetchPriority="high" decoding="async" className="h-full w-full object-cover object-[center_25%] sm:object-right"/>
    </picture>:<div className="absolute inset-y-0 right-0 w-[54%] opacity-80"><svg viewBox="0 0 220 220" className="h-full w-full" aria-hidden="true"><g stroke="#d7ad6c" strokeWidth="1.8" fill="none">{[32,43,54,65].map(r=><circle key={r} cx="115" cy="110" r={r}/>)}{Array.from({length:8},(_,i)=><path key={i} transform={`rotate(${i*45} 115 110)`} d="M115 110 Q79 74 115 38 Q151 74 115 110 M115 96 Q96 75 115 55 Q134 75 115 96"/>)}<path d="M115 8 V25 M115 195 V212 M13 110 H30 M200 110 H217"/></g></svg></div>}
    <div className="absolute inset-0 bg-gradient-to-r from-[#0b1324] from-25% via-[#0b1324]/85 via-44% to-transparent sm:from-15% sm:via-40%"/>
    <div className="relative flex min-h-[226px] max-w-[62%] flex-col items-start justify-center px-4 py-5 sm:min-h-[300px] sm:max-w-[56%] sm:px-8 lg:min-h-[345px] lg:px-12">
      <p className="mb-2 flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[.22em] text-[#e8c587] sm:text-xs"><span className="h-px w-5 bg-[#e8c587]"/> Collection Prestige</p>
      <h1 className="font-display text-[1.85rem] font-bold leading-[1.04] tracking-tight text-[#fff8e9] sm:text-4xl lg:text-5xl">L’élégance<br/><span className="text-[#edc77e]">prend forme.</span></h1>
      <p className="mt-2 max-w-[18rem] text-[11px] leading-relaxed text-[#e4e0d8] sm:text-sm">Des modèles de broderie prêts à sublimer vos créations.</p>
      <button type="button" onClick={onExplorer} className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#edc77e] px-3.5 text-[11px] font-bold text-[#192031] transition hover:bg-[#ffe0a4] focus-visible:outline-2 focus-visible:outline-white sm:px-5 sm:text-sm">Découvrir <ArrowUpRight className="h-3.5 w-3.5"/></button>
    </div>
    <span className="absolute bottom-2 right-3 rounded-full bg-black/40 px-2 py-1 text-[9px] text-white/90">Visuel d’inspiration</span>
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
        <span className={`grid h-14 w-14 place-items-center rounded-[1.1rem] border transition sm:h-[72px] sm:w-[72px] ${cat===c.code?"border-[#edc77e] bg-[#edc77e] text-[#192031]":"border-white/10 bg-[#202638] text-[#d6bd92] group-hover:border-primary/60"}`}><Pictogramme code={c.code}/></span>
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
