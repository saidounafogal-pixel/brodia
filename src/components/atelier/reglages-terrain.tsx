import {useState} from "react";
import {toast} from "sonner";
import {LocateFixed,Loader2,Plus,X} from "lucide-react";
import {MESURES,MODELES,clePerso,type Cle,type ConfigMesures} from "@/lib/atelier/mesures";
import type {Action} from "@/lib/atelier/functions";
import type {Atelier} from "@/lib/atelier/types";
import {Bloc} from "./ui";
import {CarteAtelier} from "./carte-atelier";

type Exec=(a:Action)=>Promise<unknown>;

/** Choix des mesures utilisées par l'atelier : on décoche celles qu'on ne prend pas, on ajoute les siennes. */
export function ReglagesMesures({aid,config,exec}:{aid:string;config?:ConfigMesures|null|undefined;exec:Exec}){
 const [masquees,setMasquees]=useState<Set<string>>(new Set(config?.masquees??[])),[perso,setPerso]=useState(config?.perso??[]),[nom,setNom]=useState(""),[busy,setBusy]=useState(false);
 const utilisees=[...new Set(Object.values(MODELES).flatMap(m=>m.cles))] as Cle[];
 const modifie=JSON.stringify([...masquees].sort())!==JSON.stringify([...(config?.masquees??[])].sort())||JSON.stringify(perso)!==JSON.stringify(config?.perso??[]);
 function ajouter(){const n=nom.trim();if(n.length<2)return;const cle=clePerso(n);if(cle.length<7||perso.some(p=>p.cle===cle)){toast.error("Cette mesure existe déjà.");return;}setPerso(p=>[...p,{cle,nom:n.slice(0,40)}]);setNom("");}
 async function sauver(){setBusy(true);try{await exec({action:"mesures_config",atelier:aid,config:{masquees:[...masquees],perso}});toast.success("Mesures de l'atelier enregistrées");}catch{/* */}finally{setBusy(false);}}
 return <Bloc titre="Mesures de l'atelier">
  <p className="text-sm text-muted-foreground">Décochez les mesures que vous ne prenez jamais (vous avez votre standard). Elles disparaîtront de la prise de mesures.</p>
  <div className="flex flex-wrap gap-2">{utilisees.map(k=>{const actif=!masquees.has(k);return <button key={k} type="button" aria-pressed={actif} onClick={()=>setMasquees(s=>{const n=new Set(s);if(actif)n.add(k);else n.delete(k);return n;})} className={"rounded-full border px-3 py-1.5 text-xs font-semibold transition "+(actif?"border-primary/60 bg-primary/15 text-foreground":"border-white/10 text-muted-foreground line-through")}>{MESURES[k][0]}</button>;})}</div>
  <p className="pt-2 text-sm font-semibold">Vos mesures en plus</p>
  {perso.length>0&&<div className="flex flex-wrap gap-2">{perso.map(p=><span key={p.cle} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">{p.nom}<button aria-label={"Retirer "+p.nom} onClick={()=>setPerso(l=>l.filter(x=>x.cle!==p.cle))}><X className="h-3.5 w-3.5"/></button></span>)}</div>}
  <div className="flex gap-2"><input className="field" maxLength={40} placeholder="Ex. Tour d'abdomen" value={nom} onChange={e=>setNom(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();ajouter();}}}/><button type="button" className="btn-ligne px-4" onClick={ajouter} aria-label="Ajouter la mesure"><Plus className="h-4 w-4"/></button></div>
  <button className="btn-or w-full py-3" disabled={busy||!modifie} onClick={()=>void sauver()}>Enregistrer</button>
 </Bloc>;
}

/** Position de l'atelier, envoyée ensuite aux clients sous forme de carte avec itinéraire. */
export function ReglagesLocalisation({aid,atelier,exec}:{aid:string;atelier:Atelier;exec:Exec}){
 const [pos,setPos]=useState<{lat:number;lng:number}|null>(atelier.latitude!=null&&atelier.longitude!=null?{lat:atelier.latitude,lng:atelier.longitude}:null),[adresse,setAdresse]=useState(atelier.adresse??""),[busy,setBusy]=useState(false),[geo,setGeo]=useState(false);
 function localiser(){if(!navigator.geolocation){toast.error("Localisation indisponible sur cet appareil.");return;}setGeo(true);navigator.geolocation.getCurrentPosition(p=>{setPos({lat:Math.round(p.coords.latitude*1e6)/1e6,lng:Math.round(p.coords.longitude*1e6)/1e6});setGeo(false);},()=>{setGeo(false);toast.error("Autorisez la localisation, puis réessayez depuis l'atelier.");},{enableHighAccuracy:true,timeout:15000});}
 async function sauver(){if(!pos)return;setBusy(true);try{await exec({action:"localisation_atelier",atelier:aid,latitude:pos.lat,longitude:pos.lng,adresse:adresse.trim()});toast.success("Position de l'atelier enregistrée");}catch{/* */}finally{setBusy(false);}}
 return <Bloc titre="Localisation de l'atelier">
  <p className="text-sm text-muted-foreground">Faites-le une fois, depuis l'atelier. Vous pourrez ensuite envoyer la carte et l'itinéraire à un client en un geste, depuis sa fiche.</p>
  <button type="button" className="btn-ligne w-full py-3" disabled={geo} onClick={localiser}>{geo?<Loader2 className="h-4 w-4 animate-spin"/>:<LocateFixed className="h-4 w-4"/>}{pos?"Mettre à jour avec ma position actuelle":"Utiliser ma position actuelle"}</button>
  {pos&&<CarteAtelier key={pos.lat+","+pos.lng} lat={pos.lat} lng={pos.lng} nom={atelier.nom} adresse={adresse} hauteur={200} itineraire={false}/>}
  <input className="field" maxLength={200} placeholder="Repère : quartier, rue, à côté de…" value={adresse} onChange={e=>setAdresse(e.target.value)}/>
  <button className="btn-or w-full py-3" disabled={busy||!pos} onClick={()=>void sauver()}>Enregistrer la position</button>
 </Bloc>;
}
