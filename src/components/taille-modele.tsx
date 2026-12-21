import { Ruler, RotateCcw } from "lucide-react";
import { MIN_DST, MAX_DST } from "@/lib/broderie/redimensionner-dst";

/** Sélecteur commun aux plans et aux fichiers maîtres. Les proportions sont verrouillées. */
export function TailleModele({width,height,ratio,onChange,maitre,disabled=false}:{width:number;height:number;ratio:number;onChange:(r:number)=>void;maitre:boolean;disabled?:boolean}){
  const min=maitre?MIN_DST:0.75,max=maitre?MAX_DST:1.25;
  const fmt=(v:number)=>v.toFixed(1);
  const setDimension=(input:HTMLInputElement,dimension:number)=>{const n=Number(input.value.replace(",","."));if(input.value===fmt(dimension*ratio))return;if(!Number.isFinite(n)||n<=0||dimension<=0){input.value=fmt(dimension*ratio);return;}const next=Math.min(max,Math.max(min,n/dimension));input.value=fmt(dimension*next);onChange(next);};
  return <section className="card-atelier space-y-4 p-4 sm:p-5" aria-label="Ajuster la taille">
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 font-bold"><Ruler className="h-5 w-5 text-primary"/> Ajuster la taille</h2>
      <button type="button" onClick={()=>onChange(1)} disabled={disabled} className="flex items-center gap-1 text-xs font-semibold text-primary"><RotateCcw className="h-3.5 w-3.5"/> Originale</button>
    </div>
    <div className="grid grid-cols-2 gap-2">
      {([["Largeur",width],["Hauteur",height]] as const).map(([label,dimension])=><label key={label} className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs text-muted-foreground">{label} (cm)<input key={label+ratio} type="number" inputMode="decimal" min={(dimension*min).toFixed(2)} max={(dimension*max).toFixed(2)} step="0.1" defaultValue={fmt(dimension*ratio)} disabled={disabled} onBlur={e=>setDimension(e.currentTarget,dimension)} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}} className="mt-1 block w-full min-w-0 bg-transparent text-xl font-bold text-foreground outline-none focus:text-primary" /></label>)}
    </div>
    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground"><span>{Math.round(min*100)} %</span><span className="font-bold text-primary">{Math.round(ratio*100)} %</span><span>{Math.round(max*100)} %</span></div>
    <input aria-label="Échelle de la broderie" type="range" min={min*100} max={max*100} step={1} value={ratio*100} disabled={disabled} onChange={e=>onChange(Number(e.target.value)/100)} className="w-full accent-[var(--gold)]"/>
    <p className="text-xs leading-relaxed text-muted-foreground">Proportions conservées. {maitre?"Le DST est adapté à la taille choisie sans modifier l’original. La densité peut varier : faites un essai sur le tissu et vérifiez le cadre. Pour un écart supérieur à 10 %, une nouvelle numérisation est recommandée.":"Le plan est recalculé à la taille choisie avec les paramètres du tissu."}</p>
  </section>;
}
