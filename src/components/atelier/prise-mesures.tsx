import {useState,useEffect} from "react";
import {ArrowLeft,Check,Ruler,X} from "lucide-react";
import {MODELES,mesuresModele,defMesure,type ConfigMesures} from "@/lib/atelier/mesures";
import type {Client,Fiche} from "@/lib/atelier/types";

export type MesuresInitiales={modele:string;mesures:Record<string,number>};

/** Saisie écrite uniquement. Aucun avatar, curseur ni valeur de mesure générée. */
export function PriseMesures({client,precedentes,config,initial,onSave,onClose}:{client:Client;precedentes:Fiche[];config?:ConfigMesures|null|undefined;initial?:MesuresInitiales|undefined;onSave:(modele:string,mesures:Record<string,number>,requete:string)=>Promise<void>;onClose:()=>void}){
 const [modele,setModele]=useState<string|null>(initial?.modele??null);
 const [valeurs,setValeurs]=useState<Record<string,string>>(()=>Object.fromEntries(Object.entries(initial?.mesures??{}).map(([cle,v])=>[cle,String(v)])));
 const [requete]=useState(()=>crypto.randomUUID()),[busy,setBusy]=useState(false),[erreur,setErreur]=useState("");
 useEffect(()=>{const avant=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=avant;};},[]);
 // Les mesures historiques conservées lors d'une modification restent accessibles,
 // même si la configuration de l'atelier a changé depuis la fiche précédente.
 const defs=modele?mesuresModele(modele,config):[];
 const cles=new Set(defs.map(d=>d.cle));
 for(const k of Object.keys(initial?.mesures??{})){if(!cles.has(k)){const d=defMesure(k,config);if(d){defs.push(d);cles.add(k);}}}
 const precedente=precedentes.filter(f=>f.modele===modele).sort((a,b)=>b.version-a.version)[0];
 const mesures=Object.fromEntries(Object.entries(valeurs).filter(([k,v])=>cles.has(k)&&v.trim()!=="").map(([k,v])=>[k,Number(v)]));
 const remplies=Object.keys(mesures).length;
 const invalide=defs.some(d=>mesures[d.cle]!==undefined&&(!Number.isFinite(mesures[d.cle])||mesures[d.cle]!<d.min||mesures[d.cle]!>d.max||!Number.isInteger(mesures[d.cle]!*2)));
 async function sauver(){if(!modele||busy||!remplies||invalide)return;setBusy(true);setErreur("");try{await onSave(modele,mesures,requete);}catch(e){setErreur(e instanceof Error?e.message:"Enregistrement impossible");}finally{setBusy(false);}}
 function choisir(k:string){setModele(k);setValeurs({});setErreur("");}
 return <div role="dialog" aria-modal="true" aria-label="Saisie manuelle des mensurations" className="fixed inset-0 z-50 overflow-auto bg-background">
  <header className="sticky top-0 z-10 border-b border-white/10 bg-background/95 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur">
   <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
    <div className="min-w-0"><p className="eyebrow">Mensurations</p><h2 className="truncate font-display text-xl font-bold">{client.prenom} {client.nom}</h2></div>
    <button type="button" aria-label="Fermer" disabled={busy} onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[.07]"><X className="h-5 w-5"/></button>
   </div>
  </header>
  <div className="mx-auto max-w-2xl space-y-5 p-4 pb-8">
   {!modele?<><h1 className="font-display text-2xl font-bold">Quelle tenue ?</h1><div className="grid grid-cols-2 gap-3">{Object.entries(MODELES).map(([k,m])=><button key={k} type="button" className="card-atelier p-4 text-left text-sm font-bold" onClick={()=>choisir(k)}>{m.nom}<span className="mt-1 block text-xs font-normal text-muted-foreground">{mesuresModele(k,config).length} mesures</span></button>)}</div></>
    :<form className="space-y-4" onSubmit={e=>{e.preventDefault();void sauver();}}>
     {!initial&&<button type="button" disabled={busy} onClick={()=>{setModele(null);setValeurs({});setErreur("");}} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground"><ArrowLeft className="h-4 w-4"/> Changer de tenue</button>}
     <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h1 className="font-display text-2xl font-bold">{MODELES[modele]?.nom}</h1><p className="mt-1 text-sm text-muted-foreground">Saisie manuelle en centimètres</p></div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"><Ruler className="h-3.5 w-3.5"/>{remplies} / {defs.length} renseignées</span>
     </div>
     <div className="grid grid-cols-2 gap-3">
      {defs.map(d=><label key={d.cle} className="flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-card p-3 focus-within:border-primary/60 sm:p-4">
       <span className="text-xs font-semibold leading-snug sm:text-sm">{d.nom}</span>
       <span className="flex items-baseline gap-1.5">
        <input aria-label={d.nom} inputMode="decimal" type="number" min={d.min} max={d.max} step={.5} placeholder={precedente?.mesures[d.cle]!==undefined?String(precedente.mesures[d.cle]):"—"} value={valeurs[d.cle]??""} disabled={busy} onChange={e=>{const v=e.target.value;setValeurs(s=>({...s,[d.cle]:v}));}} className="min-w-0 w-full bg-transparent font-display text-xl font-bold tabular-nums outline-none placeholder:text-muted-foreground/45 sm:text-2xl"/><span className="text-xs text-muted-foreground">cm</span>
       </span>
      </label>)}
     </div>
     <p className="text-xs leading-relaxed text-muted-foreground">Saisissez uniquement les mesures prises. Laissez les autres champs vides.{precedente?" Les valeurs grisées rappellent la dernière fiche et ne sont pas enregistrées automatiquement.":""}{initial?" La modification crée une nouvelle version de la fiche.":""}</p>
     {!defs.length&&<p className="text-sm text-muted-foreground">Aucune mesure configurée pour cette tenue. Ajoutez des mesures dans les paramètres de l’atelier.</p>}
     {invalide&&<p role="alert" className="text-sm text-rose-300">Vérifiez les mesures : valeurs comprises dans les limites autorisées, par pas de 0,5 cm.</p>}
     {erreur&&<p role="alert" className="text-sm text-rose-300">{erreur}</p>}
     <button type="submit" className="btn-or w-full py-4" disabled={busy||!remplies||invalide}><Check className="h-4 w-4"/>{busy?"Enregistrement…":"Enregistrer la fiche"}</button>
    </form>}
  </div>
 </div>;
}
