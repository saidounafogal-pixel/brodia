import {useState,type ReactNode} from "react";
import {ImageOff} from "lucide-react";

/**
 * Carte visuelle d'un modèle : l'image occupe toute la carte, le nom et le prix
 * passent en surimpression sur un dégradé. Si une tenue portée existe, elle est
 * affichée en grand et la broderie seule apparaît en vignette.
 * Aucune donnée technique ici : elles restent sur la fiche du modèle.
 */
export function CarteModele({titre,tenue,broderie,haut,bas,className=""}:{titre:string;tenue?:string|null|undefined;broderie?:string|null|undefined;haut?:ReactNode;bas?:ReactNode;className?:string}){
 const [erreur,setErreur]=useState(false);
 const porte=!!tenue&&!erreur,src=porte?tenue:broderie;
 return <div className={"relative aspect-[3/4] w-full overflow-hidden rounded-[1.4rem] border border-[oklch(0.72_0.19_45/0.3)] bg-[#0c0a09] shadow-[0_0_30px_-12px_oklch(0.7_0.19_45/0.55),0_18px_36px_-18px_rgba(0,0,0,.9)] transition duration-300 group-hover:border-[oklch(0.75_0.19_50/0.7)] group-hover:shadow-[0_0_46px_-8px_oklch(0.7_0.19_45/0.8),0_18px_36px_-18px_rgba(0,0,0,.9)] "+className}>
  {!porte&&<div aria-hidden className="absolute inset-0 bg-[radial-gradient(110%_75%_at_50%_115%,oklch(0.62_0.21_40/0.55),transparent_62%),radial-gradient(80%_60%_at_50%_30%,oklch(0.7_0.19_45/0.12),transparent_70%)]"/>}
  {src?(porte?<img src={src} alt={titre} loading="lazy" decoding="async" onError={()=>setErreur(true)} className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 motion-safe:group-hover:scale-[1.05]"/>
   :<div className={"absolute inset-x-3 top-3 flex items-center justify-center "+(bas?"bottom-[6.4rem]":"bottom-[4.8rem]")}><img src={src} alt={titre} loading="lazy" decoding="async" className="max-h-full max-w-full rounded-xl object-contain shadow-[0_8px_24px_-8px_rgba(0,0,0,.8)] transition-transform duration-500 motion-safe:group-hover:scale-[1.04]"/></div>)
   :<div className="absolute inset-0 grid place-items-center text-muted-foreground"><ImageOff className="h-7 w-7"/></div>}
  {porte&&broderie&&<div className="absolute right-2 top-2 h-12 w-12 overflow-hidden rounded-xl border border-white/25 bg-[#0c0a09]/85 p-1 backdrop-blur-sm sm:h-14 sm:w-14"><img src={broderie} alt="" loading="lazy" className="h-full w-full object-contain"/></div>}
  {haut&&<div className="absolute left-2 top-2 flex flex-wrap gap-1">{haut}</div>}
  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pb-3 pt-14">
   <p className="line-clamp-2 font-display text-[15px] font-semibold leading-tight text-white drop-shadow sm:text-base">{titre}</p>
   {bas&&<div className="mt-2">{bas}</div>}
  </div>
 </div>;
}

export function Pastille({children,ton="or"}:{children:ReactNode;ton?:"or"|"vert"|"sombre"}){
 const c=ton==="or"?"bg-[#ffa366] text-[#140f0c]":ton==="vert"?"bg-emerald-600 text-white":"bg-black/55 text-white backdrop-blur-sm";
 return <span className={"inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold "+c}>{children}</span>;
}
