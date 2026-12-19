import { ArrowUpRight, ChevronRight, Grid2X2, ScanLine, ShieldCheck, Download, FolderOpen } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { CATEGORIES } from "@/components/ui-brodia";

/** Bannière du catalogue : noir profond, brasier orangé, rosace néon et vraies tenues portées si disponibles. */
export function VitrineCouture({onExplorer,photos=[]}:{onExplorer:()=>void;photos?:string[]}){
  const [a,b]=photos;
  return <section aria-label="La collection BrodIA" className="relative isolate overflow-hidden rounded-[1.75rem] border border-[oklch(0.72_0.19_45/0.35)] bg-[oklch(0.1_0.006_45)] shadow-[0_0_50px_-16px_oklch(0.7_0.19_45/0.6)]">
    <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_90%_at_85%_110%,oklch(0.62_0.21_40/0.55),transparent_60%),radial-gradient(50%_70%_at_70%_-10%,oklch(0.66_0.2_45/0.25),transparent_65%)]"/>
    <div aria-hidden className="absolute inset-0 bg-[radial-gradient(oklch(1_0_0/0.05)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(90deg,transparent,black_60%)]"/>
    <div aria-hidden className="absolute inset-y-0 right-0 w-[52%]">
      <svg viewBox="0 0 220 220" className="absolute right-[-8%] top-1/2 h-[125%] -translate-y-1/2 opacity-70 drop-shadow-[0_0_10px_oklch(0.7_0.19_45/0.8)]"><g stroke="oklch(0.74 0.19 48)" strokeWidth="1.4" fill="none">{[32,43,54,65].map(r=><circle key={r} cx="115" cy="110" r={r}/>)}{Array.from({length:8},(_,i)=><path key={i} transform={`rotate(${i*45} 115 110)`} d="M115 110 Q79 74 115 38 Q151 74 115 110 M115 96 Q96 75 115 55 Q134 75 115 96"/>)}<path d="M115 8 V25 M115 195 V212 M13 110 H30 M200 110 H217"/></g></svg>
      {a&&<img src={a} alt="" className="absolute bottom-[-6%] right-[22%] hidden h-[105%] rounded-[1.4rem] border border-[oklch(0.72_0.19_45/0.45)] object-cover object-top shadow-[0_0_40px_-8px_oklch(0.7_0.19_45/0.7)] sm:block" style={{aspectRatio:"3/4"}}/>}
      {b&&<img src={b} alt="" className="absolute bottom-[-12%] right-[2%] hidden h-[85%] rotate-6 rounded-[1.4rem] border border-white/10 object-cover object-top opacity-90 shadow-[0_20px_40px_-12px_rgba(0,0,0,.9)] lg:block" style={{aspectRatio:"3/4"}}/>}
      {a&&<img src={a} alt="" className="absolute bottom-0 right-3 h-[88%] rounded-t-[1.2rem] border border-b-0 border-[oklch(0.72_0.19_45/0.45)] object-cover object-top shadow-[0_0_34px_-8px_oklch(0.7_0.19_45/0.7)] sm:hidden" style={{aspectRatio:"3/4"}}/>}
    </div>
    <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[oklch(0.09_0.006_45)] from-30% via-[oklch(0.09_0.006_45/0.7)] via-50% to-transparent"/>
    <div className="relative flex min-h-[230px] max-w-[64%] flex-col items-start justify-center px-5 py-6 sm:min-h-[300px] sm:max-w-[56%] sm:px-8 lg:min-h-[340px] lg:px-12">
      <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-[9px] font-bold uppercase tracking-[.22em] text-primary sm:text-[11px]">Collection prestige</p>
      <h1 className="font-display text-[1.9rem] font-bold leading-[1.02] tracking-tight sm:text-4xl lg:text-[3.2rem]">L’élégance<br/><span className="neon-text">prend forme.</span></h1>
      <p className="mt-3 max-w-[19rem] text-xs leading-relaxed text-muted-foreground sm:text-sm">Des modèles brodés, prêts à sublimer vos créations.</p>
      <button type="button" onClick={onExplorer} className="btn-or mt-5 rounded-full px-4 py-2.5 text-xs sm:px-6 sm:py-3 sm:text-sm">Découvrir <ArrowUpRight className="h-4 w-4"/></button>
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
