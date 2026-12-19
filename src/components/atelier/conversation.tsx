import {useEffect,useRef,useState} from "react";
import {Send,MapPin,Loader2} from "lucide-react";
import type {Commande,Message} from "@/lib/atelier/types";
import {CarteAtelier} from "./carte-atelier";

type Lieu={lat:number;lng:number;nom?:string;adresse?:string|null;ville?:string|null;note?:string};
const lire=(corps:string):Lieu|null=>{try{const j=JSON.parse(corps) as Lieu;return Number.isFinite(j.lat)&&Number.isFinite(j.lng)?j:null;}catch{return null;}};
const heure=(d:string)=>new Date(d).toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});

/**
 * Fil unique entre l'atelier et un client : messages directs, messages liés aux commandes
 * (avec leur numéro) et cartes de localisation de l'atelier.
 */
export function Conversation({messages,commandes,moiAtelier,nomAutre,onEnvoyer,onLocalisation,localisationPossible}:{messages:Message[];commandes:Commande[];moiAtelier:boolean;nomAutre:string;onEnvoyer:(t:string)=>Promise<unknown>;onLocalisation?:(()=>Promise<unknown>)|undefined;localisationPossible?:boolean}){
 const [texte,setTexte]=useState(""),[busy,setBusy]=useState(false),[lieuBusy,setLieuBusy]=useState(false),fin=useRef<HTMLDivElement>(null),premier=useRef(true);
 const numero=(id:string|null)=>id?commandes.find(c=>c.id===id)?.numero:undefined;
 useEffect(()=>{if(premier.current){premier.current=false;return;}fin.current?.scrollIntoView({behavior:"smooth",block:"nearest"});},[messages.length]);
 async function go(){const t=texte.trim();if(!t)return;setBusy(true);try{await onEnvoyer(t);setTexte("");}finally{setBusy(false);}}
 return <div className="space-y-3">
  <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
   {!messages.length&&<p className="py-6 text-center text-sm text-muted-foreground">Aucun message. Écrivez à {nomAutre} pour commencer.</p>}
   {messages.map(m=>{const moi=m.de_atelier===moiAtelier,n=numero(m.commande_id);
    if(m.type==="localisation"){const l=lire(m.corps);if(!l)return null;return <div key={m.id} className={"flex "+(moi?"justify-end":"justify-start")}><div className="w-[88%] space-y-2 rounded-3xl border border-white/10 bg-card p-2.5">
     <p className="flex items-center gap-1.5 px-1 text-sm font-semibold"><MapPin className="h-4 w-4 text-primary"/>{l.nom??"L'atelier"}{l.adresse||l.ville?<span className="truncate font-normal text-muted-foreground"> · {[l.adresse,l.ville].filter(Boolean).join(", ")}</span>:null}</p>
     {l.note&&<p className="px-1 text-sm">{l.note}</p>}
     <CarteAtelier lat={l.lat} lng={l.lng} nom={l.nom??"Atelier"} adresse={l.adresse??null} hauteur={170} itineraire={!moiAtelier}/>
     <p className="px-1 text-[10px] text-muted-foreground">{heure(m.created_at)}</p></div></div>;}
    return <div key={m.id} className={"flex "+(moi?"justify-end":"justify-start")}><div className={"max-w-[85%] rounded-2xl px-3.5 py-2 text-sm "+(moi?"rounded-br-md bg-primary text-primary-foreground":"rounded-bl-md bg-white/[.07]")}>
     {n&&<p className={"mb-0.5 text-[10px] font-bold uppercase tracking-wide "+(moi?"opacity-70":"text-primary")}>Commande {n}</p>}
     <p className="whitespace-pre-wrap">{m.corps}</p><p className={"mt-0.5 text-[10px] "+(moi?"opacity-70":"text-muted-foreground")}>{m.type==="relance"?"Relance · ":""}{heure(m.created_at)}</p></div></div>;})}
   <div ref={fin}/>
  </div>
  <div className="flex items-center gap-2">
   {onLocalisation&&<button type="button" aria-label="Envoyer la localisation de l'atelier" title={localisationPossible?"Envoyer la localisation de l'atelier":"Enregistrez d'abord la position de l'atelier (Réglages)"} disabled={lieuBusy||!localisationPossible} onClick={()=>{setLieuBusy(true);void onLocalisation().finally(()=>setLieuBusy(false));}} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/[.07] text-primary disabled:opacity-40">{lieuBusy?<Loader2 className="h-5 w-5 animate-spin"/>:<MapPin className="h-5 w-5"/>}</button>}
   <input className="field min-w-0 !rounded-full" maxLength={1000} placeholder={"Écrire à "+nomAutre} value={texte} onChange={e=>setTexte(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void go();}}/>
   <button aria-label="Envoyer" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50" disabled={busy||!texte.trim()} onClick={()=>void go()}><Send className="h-5 w-5"/></button>
  </div>
 </div>;
}
