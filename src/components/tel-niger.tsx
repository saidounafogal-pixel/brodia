import {Phone} from "lucide-react";

/** Pour l'instant BrodIA ne vise que le Niger : indicatif +227 fixe, 8 chiffres à saisir. */
export const INDICATIF="+227";
export const chiffresNiger=(v:string)=>v.replace(/\D/g,"").replace(/^(00)?227/,"").replace(/^0+/,"").slice(0,8);
/** Numéro complet (+227XXXXXXXX) ou null s'il n'a pas 8 chiffres. */
export const telNiger=(v:string)=>{const d=chiffresNiger(v);return d.length===8?INDICATIF+d:null;};
const affiche=(d:string)=>d.replace(/(\d{2})(?=\d)/g,"$1 ");

/** Champ téléphone : le préfixe +227 est fixe, l'utilisateur tape seulement ses 8 chiffres. La valeur transmise est complète (+227…). */
export function TelNiger({valeur,onChange,label,aide,required,autoComplete="tel-national",placeholder="90 12 34 56"}:{valeur:string;onChange:(complet:string)=>void;label?:string;aide?:string;required?:boolean;autoComplete?:string;placeholder?:string}){
 const d=chiffresNiger(valeur);
 return <label className="block">
  {label&&<span className="mb-1.5 block text-sm font-semibold text-foreground/85">{label}</span>}
  <span className="field flex items-center gap-3 !p-0 focus-within:!border-[var(--neon)]">
   <span className="flex shrink-0 items-center gap-2 border-r border-white/10 py-[0.85rem] pl-4 pr-3 font-semibold"><span aria-hidden className="grid h-4 w-6 overflow-hidden rounded-[3px] ring-1 ring-white/15"><span className="bg-[#e05206]"/><span className="relative bg-white"><span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e05206]"/></span><span className="bg-[#0db02b]"/></span>{INDICATIF}</span>
   <input className="min-w-0 flex-1 bg-transparent py-[0.85rem] pr-4 text-base tabular-nums tracking-wide outline-none placeholder:text-[oklch(0.6_0.012_60)]" inputMode="numeric" autoComplete={autoComplete} placeholder={placeholder} required={required} aria-label={label??"Numéro de téléphone"} value={affiche(d)} onChange={e=>onChange(INDICATIF+chiffresNiger(e.target.value))} pattern="[0-9 ]{11}" title="8 chiffres"/>
   {d.length===8?<Phone className="mr-4 h-4 w-4 shrink-0 text-primary"/>:null}
  </span>
  {aide&&<span className="mt-1.5 block text-xs text-muted-foreground">{aide}</span>}
 </label>;
}
