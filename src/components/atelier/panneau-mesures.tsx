import {useEffect,useState} from "react";
import {X,Pencil,Trash2,Plus,Ruler,History} from "lucide-react";
import {MODELES,nomMesure,type ConfigMesures} from "@/lib/atelier/mesures";
import type {Client,Fiche} from "@/lib/atelier/types";

const date=(d:string)=>new Date(d).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});

/** Toutes les mensurations d'un client, par tenue : consulter, modifier (nouvelle version), supprimer. */
export function PanneauMesures({client,fiches,config,utilisees,onFermer,onPrendre,onModifier,onSupprimer}:{client:Client;fiches:Fiche[];config?:ConfigMesures|null|undefined;utilisees:Set<string>;onFermer:()=>void;onPrendre:()=>void;onModifier:(f:Fiche)=>void;onSupprimer:(f:Fiche)=>Promise<unknown>}){
 const [busy,setBusy]=useState<string|null>(null);
 useEffect(()=>{const avant=document.body.style.overflow;document.body.style.overflow="hidden";return ()=>{document.body.style.overflow=avant;};},[]);
 const parModele=Object.entries(fiches.reduce<Record<string,Fiche[]>>((acc,f)=>{(acc[f.modele]??=[]).push(f);return acc;},{})).map(([m,l])=>[m,l.sort((a,b)=>b.version-a.version)] as const);
 async function supprimer(f:Fiche){if(!window.confirm(`Supprimer la fiche ${MODELES[f.modele]?.nom??f.modele} version ${f.version} ? Cette action est définitive.`))return;setBusy(f.id);try{await onSupprimer(f);}catch{/* message affiché par exec */}finally{setBusy(null);}}
 return <div role="dialog" aria-modal="true" aria-label={"Mensurations de "+client.prenom} className="fixed inset-0 z-50 overflow-auto bg-background">
  <div className="sticky top-0 z-10 border-b border-white/[.06] bg-background/90 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur"><div className="mx-auto flex max-w-2xl items-center justify-between gap-3"><div><p className="eyebrow">Mensurations</p><h2 className="font-display text-xl font-bold">{client.prenom} {client.nom}</h2></div><button aria-label="Fermer" onClick={onFermer} className="grid h-11 w-11 place-items-center rounded-full bg-white/[.07]"><X className="h-5 w-5"/></button></div></div>
  <div className="mx-auto max-w-2xl space-y-5 p-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
   <button className="btn-or w-full py-3.5" onClick={onPrendre}><Plus className="h-4 w-4"/>Nouvelle prise de mesures</button>
   {!parModele.length&&<div className="rounded-3xl border border-dashed border-white/15 p-8 text-center"><Ruler className="mx-auto h-8 w-8 text-primary"/><p className="mt-2 font-semibold">Aucune mesure enregistrée</p><p className="text-sm text-muted-foreground">Saisissez les mensurations du client en centimètres.</p></div>}
   {parModele.map(([m,l])=>{const f=l[0]!;return <section key={m} className="space-y-3 rounded-3xl border border-white/10 bg-card p-4">
    <div className="flex items-start justify-between gap-2"><div><h3 className="font-display text-lg font-bold">{MODELES[m]?.nom??m}</h3><p className="text-xs text-muted-foreground">Version {f.version} · {date(f.prise_le)} · {Object.keys(f.mesures).length} mesures</p></div>
     <div className="flex gap-1.5"><button aria-label="Modifier" onClick={()=>onModifier(f)} className="grid h-10 w-10 place-items-center rounded-full bg-primary/15 text-primary"><Pencil className="h-4 w-4"/></button>
      <button aria-label="Supprimer" disabled={busy===f.id||utilisees.has(f.id)} title={utilisees.has(f.id)?"Utilisée par une commande":"Supprimer"} onClick={()=>void supprimer(f)} className="grid h-10 w-10 place-items-center rounded-full bg-white/[.06] text-rose-300 disabled:opacity-30"><Trash2 className="h-4 w-4"/></button></div></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{Object.entries(f.mesures).map(([k,v])=><div key={k} className="rounded-2xl bg-white/[.04] px-3 py-2"><p className="truncate text-[11px] text-muted-foreground">{nomMesure(k,config)}</p><p className="font-semibold tabular-nums">{v} cm</p></div>)}</div>
    {l.length>1&&<details className="text-sm"><summary className="flex cursor-pointer list-none items-center gap-1.5 text-muted-foreground [&::-webkit-details-marker]:hidden"><History className="h-4 w-4"/>Versions précédentes ({l.length-1})</summary>
     <div className="mt-2 space-y-2">{l.slice(1).map(x=><div key={x.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white/[.03] px-3 py-2"><span className="text-xs">Version {x.version} · {date(x.prise_le)}</span><button disabled={busy===x.id||utilisees.has(x.id)} onClick={()=>void supprimer(x)} className="text-xs text-rose-300 disabled:opacity-30">{utilisees.has(x.id)?"Liée à une commande":"Supprimer"}</button></div>)}</div></details>}
   </section>;})}
   <p className="text-center text-xs text-muted-foreground">Modifier crée une nouvelle version : l'ancienne reste consultable. Une fiche liée à une commande ne peut pas être supprimée.</p>
  </div>
 </div>;
}
