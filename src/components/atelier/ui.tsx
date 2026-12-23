import type {ReactNode} from "react";
import {nomMesure} from "@/lib/atelier/mesures";
import {ArrowLeft,ChevronRight,Send} from "lucide-react";
import {useState} from "react";
import {LIB_STATUT,type Statut} from "@/lib/atelier/workflow";
import {MESURES,MODELES,type Cle} from "@/lib/atelier/mesures";
import type {Fiche,Message} from "@/lib/atelier/types";

export const fdate=(s:string)=>new Date(s).toLocaleDateString("fr-FR",{day:"numeric",month:"short"});
export const fcfa=(n:number)=>n.toLocaleString("fr-FR")+" F";
export const wa=(tel:string,msg:string)=>"https://wa.me/"+tel.replace(/\D/g,"")+"?text="+encodeURIComponent(msg);

/** Regroupement des 13 états en 4 étapes lisibles. */
export const GROUPES:{cle:string;titre:string;statuts:Statut[]}[]=[
 {cle:"traiter",titre:"À traiter",statuts:["nouvelle","etude","precisions","devis","acompte"]},
 {cle:"cours",titre:"En cours",statuts:["confirmee","production","broderie","couture","finitions"]},
 {cle:"pretes",titre:"Prêtes",statuts:["prete"]},
 {cle:"terminees",titre:"Terminées",statuts:["livree","annulee"]},
];
const TON:Record<string,string>={traiter:"bg-sky-400/15 text-sky-300",cours:"bg-primary/15 text-primary",pretes:"bg-emerald-400/15 text-emerald-300",terminees:"bg-white/[.06] text-muted-foreground"};
export function BadgeStatut({statut}:{statut:Statut}){
 const g=GROUPES.find(g=>g.statuts.includes(statut))?.cle??"cours";
 return <span className={"inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold "+(statut==="annulee"?"bg-rose-400/15 text-rose-300":TON[g])}>{LIB_STATUT[statut]}</span>;
}

export function Retour({onClick,label="Retour"}:{onClick:()=>void;label?:string}){
 return <button onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-sm font-semibold text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4"/>{label}</button>;
}

/** Ligne de liste cliquable, séparée par un filet. */
export function Ligne({gauche,titre,sous,droite,onClick}:{gauche?:ReactNode;titre:ReactNode;sous?:ReactNode;droite?:ReactNode;onClick?:()=>void}){
 return <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/[.03] active:bg-white/[.05]">
  {gauche}<div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold">{titre}</p>{sous&&<p className="truncate text-[13px] text-muted-foreground">{sous}</p>}</div>{droite}<ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60"/>
 </button>;
}
export function Liste({children}:{children:ReactNode}){return <div className="divide-y divide-white/[.06] overflow-hidden rounded-3xl border border-white/[.08] bg-card/60">{children}</div>;}

export function Titre({children,action}:{children:ReactNode;action?:ReactNode}){
 return <div className="flex items-end justify-between gap-3"><h2 className="font-display text-[22px] font-bold leading-tight">{children}</h2>{action}</div>;
}
export function Bloc({titre,children,action}:{titre?:string;children:ReactNode;action?:ReactNode}){
 return <section className="space-y-3 rounded-3xl border border-white/[.08] bg-card/60 p-4">{titre&&<div className="flex items-center justify-between gap-2"><h3 className="text-[13px] font-bold uppercase tracking-wider text-muted-foreground">{titre}</h3>{action}</div>}{children}</section>;
}
export function Vide({icone,titre,texte,action}:{icone:ReactNode;titre:string;texte:string;action?:ReactNode}){
 return <div className="space-y-3 rounded-3xl border border-dashed border-white/[.12] p-6 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/12 text-primary">{icone}</div><p className="font-semibold">{titre}</p><p className="text-sm text-muted-foreground">{texte}</p>{action}</div>;
}

/** Sélecteur à pastilles (filtres, sous-onglets). */
export function Segments<T extends string>({valeur,options,onChange}:{valeur:T;options:{v:T;l:string;n?:number}[];onChange:(v:T)=>void}){
 return <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">{options.map(o=><button key={o.v} onClick={()=>onChange(o.v)} aria-pressed={valeur===o.v} className={"inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition "+(valeur===o.v?"bg-primary text-primary-foreground":"bg-white/[.05] text-muted-foreground hover:text-foreground")}>{o.l}{o.n!==undefined&&o.n>0&&<span className={"rounded-full px-1.5 text-[11px] "+(valeur===o.v?"bg-black/15":"bg-white/10")}>{o.n}</span>}</button>)}</div>;
}

/** Grille des mensurations d'une fiche. */
export function Mensurations({fiche,config}:{fiche:Fiche;config?:import("@/lib/atelier/mesures").ConfigMesures|null|undefined}){
 return <div className="space-y-2"><p className="text-xs text-muted-foreground">{MODELES[fiche.modele]?.nom??fiche.modele} · version {fiche.version} · prise le {new Date(fiche.prise_le).toLocaleDateString("fr-FR")}</p>
  <div className="grid grid-cols-2 gap-2">{Object.entries(fiche.mesures).map(([k,v])=><div key={k} className="rounded-2xl bg-white/[.04] px-3 py-2"><p className="truncate text-[11px] text-muted-foreground">{nomMesure(k,config)}</p><p className="font-semibold tabular-nums">{v} cm</p></div>)}</div></div>;
}

/** Fil de discussion d'une commande. */
export function Discussion({messages,moiAtelier,onEnvoyer}:{messages:Message[];moiAtelier:boolean;onEnvoyer:(t:string)=>Promise<void>}){
 const [texte,setTexte]=useState(""),[busy,setBusy]=useState(false);
 async function go(){if(!texte.trim())return;setBusy(true);try{await onEnvoyer(texte.trim());setTexte("");}finally{setBusy(false);}}
 return <div className="space-y-2">
  {!messages.length&&<p className="text-sm text-muted-foreground">Aucun message pour l'instant.</p>}
  {messages.map(m=>{const moi=m.de_atelier===moiAtelier;return <div key={m.id} className={"flex "+(moi?"justify-end":"justify-start")}><div className={"max-w-[85%] rounded-2xl px-3.5 py-2 text-sm "+(moi?"rounded-br-md bg-primary text-primary-foreground":"rounded-bl-md bg-white/[.07]")}><p className="whitespace-pre-wrap">{m.corps}</p><p className={"mt-0.5 text-[10px] "+(moi?"opacity-70":"text-muted-foreground")}>{m.type==="relance"?"Relance · ":""}{new Date(m.created_at).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"})}</p></div></div>;})}
  <div className="flex gap-2 pt-1"><input className="field min-w-0 !rounded-full" placeholder="Écrire un message" value={texte} onChange={e=>setTexte(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void go();}}/><button aria-label="Envoyer" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50" disabled={busy||!texte.trim()} onClick={()=>void go()}><Send className="h-5 w-5"/></button></div>
 </div>;
}

/** Visuel et choix du client pour une commande passée depuis le catalogue. */
export function ChoixClient({p}:{p:NonNullable<import("@/lib/atelier/types").Commande["personnalisation"]>}){
 return <div className="flex gap-3">{p.photo&&<img src={p.photo} alt={p.titre} className="h-32 w-24 shrink-0 rounded-2xl bg-white/[.04] object-cover"/>}<div className="min-w-0 space-y-1.5 text-sm"><p className="font-display text-lg font-bold leading-tight">{p.titre}</p>{p.tissu&&<p className="text-muted-foreground">Tissu : <span className="text-foreground">{p.tissu}</span></p>}<p className="flex items-center gap-2 text-muted-foreground">Couleur du tissu <span className="h-5 w-5 rounded-full ring-1 ring-white/30" style={{background:p.couleur}}/></p>{p.fil&&<p className="flex items-center gap-2 text-muted-foreground">Couleur du fil <span className="h-5 w-5 rounded-full ring-1 ring-white/30" style={{background:p.fil}}/></p>}</div></div>;
}
