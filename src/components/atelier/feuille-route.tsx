import {useState} from "react";
import {Check,Scissors,Inbox,PartyPopper,Truck,Play,Flag} from "lucide-react";
import {toast} from "sonner";
import {workflowCommande} from "@/lib/atelier/workflow";
import type {Commande} from "@/lib/atelier/types";

/** Les 13 statuts techniques regroupés en 3 étapes lisibles. */
export type Phase="recue"|"cours"|"terminee";
export const phase=(s:string):Phase|"annulee"=>s==="annulee"?"annulee":["prete","livree"].includes(s)?"terminee":["production","broderie","couture","finitions"].includes(s)?"cours":"recue";
const ETAPES:{p:Phase;titre:string;icone:typeof Inbox}[]=[{p:"recue",titre:"Reçue",icone:Inbox},{p:"cours",titre:"En confection",icone:Scissors},{p:"terminee",titre:"Terminée",icone:Flag}];
const STATUTS_PHASE:Record<Phase,string[]>={recue:["nouvelle","etude","precisions","devis","confirmee","acompte"],cours:["production","broderie","couture","finitions"],terminee:["prete","livree"]};

function dateDe(o:Commande,p:Phase){
 const h=Array.isArray(o.etapes_historique)?o.etapes_historique as {statut?:string;etape?:string;date?:string}[]:[];
 if(p==="recue")return o.created_at;
 const e=h.find(x=>STATUTS_PHASE[p].includes(x.statut??"")||(p==="cours"&&["coupe","broderie","couture","finition"].includes(x.etape??""))||(p==="terminee"&&["prete","livree"].includes(x.etape??"")));
 return e?.date;
}
const jour=(d?:string)=>d?new Date(d).toLocaleDateString("fr-FR",{day:"numeric",month:"short"}):"";

/** Feuille de route animée, identique côté atelier et côté client. */
export function FeuilleDeRoute({o,compact=false}:{o:Commande;compact?:boolean}){
 const ph=phase(o.statut);
 if(ph==="annulee")return <p className="rounded-2xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200">Commande annulée{o.motif_refus?" : "+o.motif_refus:""}</p>;
 const idx=ETAPES.findIndex(e=>e.p===ph),fini=ph==="terminee";
 return <div className="space-y-4">
  <div className="relative flex items-start justify-between">
   <div className="absolute left-[16.6%] right-[16.6%] top-5 h-1 rounded-full bg-white/[.08]"/>
   <div className={"absolute left-[16.6%] top-5 h-1 rounded-full bg-primary transition-all duration-700 "+(idx===1&&!fini?"animate-route-flux bg-[linear-gradient(90deg,var(--primary)_0_50%,color-mix(in_oklab,var(--primary)_55%,transparent)_50%_100%)] [background-size:28px_100%]":"")} style={{width:`${idx*33.4}%`}}/>
   {ETAPES.map((e,i)=>{const fait=i<idx||fini,actuel=i===idx&&!fini,I=e.icone;return <div key={e.p} className="relative z-10 flex w-1/3 flex-col items-center gap-1.5 text-center">
    <span className={"grid h-10 w-10 place-items-center rounded-full border-2 transition-all duration-500 "+(fait?"border-primary bg-primary text-primary-foreground":actuel?"animate-route-pulse border-primary bg-background text-primary":"border-white/15 bg-background text-muted-foreground")}>{fait?<Check className="h-5 w-5" strokeWidth={3}/>:<I className="h-[18px] w-[18px]"/>}</span>
    <span className={"text-xs font-semibold "+(fait||actuel?"text-foreground":"text-muted-foreground")}>{e.titre}</span>
    {!compact&&<span className="text-[10px] text-muted-foreground">{fait||actuel?jour(dateDe(o,e.p)):""}</span>}
   </div>;})}
  </div>
  {fini&&!compact&&<div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-primary/[.08] p-5 text-center">
   <div className="relative mx-auto grid h-16 w-16 place-items-center"><span className="absolute inset-0 rounded-full bg-primary/40 animate-route-onde"/><span className="absolute inset-0 rounded-full bg-primary/30 animate-route-onde [animation-delay:1.1s]"/><span className="animate-route-fete relative grid h-16 w-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_40px_-4px_var(--primary)]">{o.statut==="livree"?<Truck className="h-7 w-7"/>:<PartyPopper className="h-7 w-7"/>}</span></div>
   <p className="mt-3 font-display text-lg font-bold">{o.statut==="livree"?"Tenue livrée":"Votre tenue est prête !"}</p>
   <p className="text-sm text-muted-foreground">{o.statut==="livree"?"Livrée le "+jour(dateDe(o,"terminee")):"Terminée le "+jour(dateDe(o,"terminee"))+" · Vous pouvez passer la récupérer."}</p>
  </div>}
 </div>;
}

/** Actions de l'atelier en un geste : commencer, terminer (avec message au client), livrer. */
export function ActionsRoute({o,aid,gerant,refresh}:{o:Commande;aid:string;gerant:boolean;refresh:()=>void}){
 const [busy,setBusy]=useState(false),[ouvert,setOuvert]=useState(false),[note,setNote]=useState("Bonjour, votre tenue est prête. Vous pouvez passer la récupérer à l'atelier.");
 const ph=phase(o.statut);
 async function aller(vers:string,n?:string){setBusy(true);try{await workflowCommande({data:{atelier:aid,commande:o.id,vers,...(n?{note:n}:{})} as never});toast.success(vers==="prete"?"Le client est prévenu : tenue terminée":vers==="production"?"Confection commencée":"Commande livrée");setOuvert(false);refresh();}catch(e){toast.error(e instanceof Error?e.message:"Action impossible");}finally{setBusy(false);}}
 if(ph==="annulee"||o.statut==="livree")return null;
 if(o.statut==="devis")return <p className="rounded-2xl bg-white/[.04] px-4 py-3 text-sm text-muted-foreground">Devis envoyé : en attente de la réponse du client.</p>;
 if(ph==="recue"){const possible=gerant||["confirmee","acompte"].includes(o.statut);return possible?<button disabled={busy} className="btn-or w-full py-3.5" onClick={()=>void aller("production")}><Play className="h-4 w-4"/>Commencer la confection</button>:<p className="text-sm text-muted-foreground">Le gérant doit d'abord confirmer cette commande.</p>;}
 if(ph==="cours")return ouvert?<div className="space-y-2 rounded-3xl border border-primary/30 bg-primary/[.06] p-4"><p className="text-sm font-semibold">Message envoyé au client avec la notification</p><textarea className="field min-h-20 text-sm" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/><div className="flex gap-2"><button className="btn-ligne flex-1 py-3" disabled={busy} onClick={()=>setOuvert(false)}>Annuler</button><button className="btn-or flex-[2] py-3" disabled={busy} onClick={()=>void aller("prete",note.trim()||undefined)}><Check className="h-4 w-4"/>Confirmer : terminée</button></div></div>
  :<button disabled={busy} className="btn-or w-full py-3.5" onClick={()=>setOuvert(true)}><Flag className="h-4 w-4"/>Terminer la commande</button>;
 return <button disabled={busy} className="btn-ligne w-full py-3.5" onClick={()=>void aller("livree")}><Truck className="h-4 w-4"/>Marquer comme livrée</button>;
}
