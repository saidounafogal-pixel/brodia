import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {X,Maximize2} from "lucide-react";

export type Vue={src:string;label:string;couvrir:boolean};

/** Bande d'images à glisser du doigt (scroll-snap natif), avec points indicateurs. */
function Bande({vues,index,setIndex,plein,onOuvrir}:{vues:Vue[];index:number;setIndex:(i:number)=>void;plein?:boolean;onOuvrir?:()=>void}){
 const ref=useRef<HTMLDivElement>(null);
 // Position initiale (ouverture du plein écran sur l'image en cours).
 useEffect(()=>{const el=ref.current;if(el)el.scrollTo({left:index*el.clientWidth,behavior:"instant" as ScrollBehavior});},[]); // eslint-disable-line react-hooks/exhaustive-deps
 function defiler(){const el=ref.current;if(!el)return;const i=Math.round(el.scrollLeft/el.clientWidth);if(i!==index)setIndex(i);}
 function aller(i:number){const el=ref.current;if(el)el.scrollTo({left:i*el.clientWidth,behavior:"smooth"});}
 return <div className={"relative "+(plein?"h-full":"")}>
  <div ref={ref} onScroll={defiler} className={"flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain no-scrollbar "+(plein?"h-full":"")} style={{scrollbarWidth:"none"}}>
   {vues.map((v,i)=><div key={v.src+i} className={"relative w-full shrink-0 snap-center "+(plein?"grid h-full place-items-center":"")}>
    {plein?<img src={v.src} alt={v.label} className="max-h-full max-w-full object-contain" draggable={false}/>
    :<button type="button" onClick={onOuvrir} aria-label={"Agrandir : "+v.label} className={"block w-full overflow-hidden "+(v.couvrir?"":"bg-[radial-gradient(110%_75%_at_50%_115%,oklch(0.62_0.21_40/0.5),transparent_62%)] bg-[#0d0b0a] p-5")}>
      <img src={v.src} alt={v.label} draggable={false} loading={i?"lazy":"eager"} className={"mx-auto aspect-[3/4] w-full "+(v.couvrir?"object-cover object-top":"object-contain")}/>
     </button>}
   </div>)}
  </div>
  {vues.length>1&&<div className={"pointer-events-none absolute inset-x-0 flex flex-col items-center gap-2 "+(plein?"bottom-6":"bottom-3")}>
   <span className="rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">{vues[index]?.label}</span>
   <div className="pointer-events-auto flex gap-1.5">{vues.map((v,i)=><button key={i} type="button" aria-label={"Voir : "+v.label} onClick={()=>aller(i)} className={"h-2 rounded-full transition-all "+(i===index?"w-6 bg-white":"w-2 bg-white/45")}/>)}</div>
  </div>}
  {!plein&&<span className="pointer-events-none absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/50 text-white backdrop-blur-sm"><Maximize2 className="h-4 w-4"/></span>}
 </div>;
}

/** Galerie de la fiche modèle : on glisse entre la tenue portée et la broderie, on touche pour le plein écran. */
export function GalerieModele({vues}:{vues:Vue[]}){
 const [index,setIndex]=useState(0),[plein,setPlein]=useState(false);
 useEffect(()=>{if(!plein)return;const avant=document.body.style.overflow;document.body.style.overflow="hidden";
  const k=(e:KeyboardEvent)=>{if(e.key==="Escape")setPlein(false);};window.addEventListener("keydown",k);
  return ()=>{document.body.style.overflow=avant;window.removeEventListener("keydown",k);};},[plein]);
 if(!vues.length)return null;
 return <>
  <div className="overflow-hidden rounded-3xl border border-white/[.08] shadow-[0_14px_40px_-16px_rgba(0,0,0,.8)]"><Bande key={"b"+plein} vues={vues} index={index} setIndex={setIndex} onOuvrir={()=>setPlein(true)}/></div>
  {plein&&typeof document!=="undefined"&&createPortal(<div role="dialog" aria-modal="true" aria-label="Aperçu en plein écran" className="fixed inset-0 z-[100] bg-black">
   <Bande vues={vues} index={index} setIndex={setIndex} plein/>
   <button type="button" onClick={()=>setPlein(false)} aria-label="Fermer" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur"><X className="h-6 w-6"/></button>
  </div>,document.body)}
 </>;
}
