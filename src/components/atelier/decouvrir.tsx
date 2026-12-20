import {CarteModele} from "@/components/carte-modele";
import {useEffect} from "react";
import {memoriserCampagne} from "@/lib/atelier/campagne";
import {useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Store,Heart,Star,MapPin,LocateFixed,Loader2} from "lucide-react";
import {toast} from "sonner";
import {useCatalogue} from "@/lib/catalogue";
import {useTenues} from "@/components/catalogue-tenues";
import {useProfile} from "@/lib/profile";
import {useSession} from "@/hooks/use-session";
import {agirSaaS,annuaire,REGIONS,profilSaaS} from "@/lib/atelier/saas";
import {LogoAtelier} from "./marque";
import {agir} from "@/lib/atelier/functions";
type Atelier={id:string;nom:string;slug:string;logo:string|null;lat:number|null;lng:number|null;avis_positifs:number;ville:string;region:string;livrees:number;note:number|null;avis:number;description:string|null;specialites:string|null;mesurees:number;delai_jours:number|null;ponctualite:number|null;ouvert:boolean;message_fermeture:string|null;nouveau:boolean;recentes:number;reponse_h:number|null;horaires?:string|null};
export function Decouvrir({initialModele}:{initialModele?:string|undefined}){
 const sess=useSession(),p=useProfile().data,qc=useQueryClient();
 const [vue,setVue]=useState(initialModele?"ateliers":"modeles"),[region,setRegion]=useState<string|null>(null),[modele,setModele]=useState(initialModele??""),[recherche,setRecherche]=useState(""),[busy,setBusy]=useState("");
 useEffect(memoriserCampagne,[]);
 // Client déjà rattaché à un atelier : « Faire coudre » l'envoie directement chez son atelier.
 const monAtelier=p?.espace==="client"&&p.monAtelier&&p.monAtelier.role==="client"?p.monAtelier:null;
 const chezMonAtelier=(id:string)=>window.location.assign("/atelier?tab=catalogue&m="+id);
 useEffect(()=>{if(initialModele&&monAtelier)window.location.replace("/atelier?tab=catalogue&m="+initialModele);},[initialModele,monAtelier]);
 const zone=region??p?.region??"";
 const cat=useCatalogue(),tenues=useTenues();
 const fav=useQuery({queryKey:["favoris",sess?.user.id],queryFn:()=>agirSaaS<string[]>({action:"favoris"}),enabled:!!sess&&p?.espace==="client"});
 const photos=new Map((tenues.data??[]).map(t=>[t.broderie.id,t.photo] as const));
 const liste=(cat.data??[]).filter(m=>m.title.toLowerCase().includes(recherche.toLowerCase())&&(vue!=="favoris"||fav.data?.includes(m.id)));
 async function toggle(item:string){if(!sess){window.location.assign("/auth?mode=signup");return;}setBusy(item);try{await agirSaaS({action:"favori",item,actif:!fav.data?.includes(item)});await qc.invalidateQueries({queryKey:["favoris",sess.user.id]});}catch(e){toast.error(e instanceof Error?e.message:"Impossible");}finally{setBusy("");}}
 if(initialModele&&(monAtelier||(sess&&!p)))return <div className="space-y-3">{[0,1,2].map(i=><div key={i} className="h-24 animate-pulse rounded-3xl bg-white/[.04]"/>)}</div>;
 return <div className="space-y-5"><div><h1 className="font-display text-3xl font-bold">Trouvez vos modèles préférés</h1><p className="mt-1 text-muted-foreground">{p?.fidele&&monAtelier?<>Choisissez-les, puis confiez leur confection à <b className="text-foreground">{monAtelier.nom}</b>.</>:"Choisissez-les, puis confiez leur confection à l'atelier de votre choix."}</p></div>
 <div className="flex flex-wrap gap-2">{[["modeles","Modèles"],...(p?.fidele?[]:[["ateliers",monAtelier?"Changer d'atelier":"Ateliers"]]),...(p?.espace==="client"?[["favoris","Favoris"]]:[])].map(([k,l])=><button key={k} className={vue===k?"btn-or px-4 py-2":"btn-ligne px-4 py-2"} onClick={()=>{setVue(k!);setModele("");}}>{l}</button>)}</div>
 {vue==="ateliers"?<><ListeAteliers zone={zone} setRegion={setRegion} modele={modele} photo={modele?photos.get(modele):undefined} titre={cat.data?.find(m=>m.id===modele)?.title} actuel={monAtelier?.nom}/></>:<><input className="field" placeholder="Rechercher un modèle" value={recherche} onChange={e=>setRecherche(e.target.value)}/>{cat.isLoading?<p>Chargement…</p>:cat.isError?<button onClick={()=>void cat.refetch()} className="btn-ligne p-3">Réessayer</button>:<div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">{liste.map(m=><article key={m.id} className="group space-y-2"><button className="block w-full text-left" onClick={()=>{if(monAtelier){chezMonAtelier(m.id);return;}setModele(m.id);setVue("ateliers");window.scrollTo({top:0});}}><CarteModele titre={m.title} tenue={photos.get(m.id)} broderie={m.preview_path}/></button><div className="flex items-center gap-2"><button className="btn-or flex-1 py-2 text-xs" onClick={()=>{if(monAtelier){chezMonAtelier(m.id);return;}setModele(m.id);setVue("ateliers");window.scrollTo({top:0});}}>Faire coudre</button>{p?.espace==="client"&&<button disabled={busy===m.id} aria-label="Favori" className="grid h-9 w-9 place-items-center rounded-full bg-white/[.06]" onClick={()=>void toggle(m.id)}><Heart className={"h-5 w-5 "+(fav.data?.includes(m.id)?"fill-primary text-primary":"")}/></button>}</div></article>)}</div>}</>}</div>;
}
export function MesAteliers(){const sess=useSession(),p=useProfile().data,qc=useQueryClient(),[busy,setBusy]=useState(false);const q=useQuery({queryKey:["mes-ateliers",sess?.user.id],queryFn:()=>agir<{id:string;nom:string;role:string;statut:string}[]>({action:"liste"}),enabled:!!sess});const arr=(q.data??[]).filter(a=>a.role==="client"&&a.statut==="actif");return arr.length>1?<label className="block text-sm">Votre atelier<select className="field mt-1" disabled={busy} value={p?.monAtelier?.id??""} onChange={async e=>{setBusy(true);try{await profilSaaS({data:{action:"selection",atelier:e.target.value}});await qc.invalidateQueries({queryKey:["profil"]});window.location.assign("/atelier");}catch{toast.error("Changement impossible");}finally{setBusy(false);}}}>{arr.map(a=><option key={a.id} value={a.id}>{a.nom}</option>)}</select></label>:null;}

const distanceKm=(a:{lat:number;lng:number},b:{lat:number;lng:number})=>{const r=Math.PI/180,d=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2;return 12742*Math.asin(Math.sqrt(d));};
const distanceTexte=(km:number)=>km<1?"à "+Math.max(50,Math.round(km*1000/50)*50)+" m de vous":"à "+(km<10?km.toFixed(1).replace(".",","):Math.round(km))+" km de vous";
/** Mérite : moyenne des étoiles pondérée par le nombre d'avis (un 5/5 sur 1 avis ne passe pas devant un 4,8 sur 40 avis). */
const merite=(a:Atelier)=>a.avis>0&&a.note!=null?(a.note*a.avis+3.5*3)/(a.avis+3):-1;
function Etoiles({note}:{note:number}){return <span className="inline-flex items-center gap-0.5" aria-label={note+" sur 5"}>{[1,2,3,4,5].map(i=><Star key={i} className={"h-3.5 w-3.5 "+(note>=i-0.25?"fill-primary text-primary":note>=i-0.75?"fill-primary/50 text-primary":"text-white/25")}/>)}</span>;}

/** Ateliers partenaires vérifiés, classés par mérite (étoiles et avis positifs), avec la distance si le client l'autorise. */
function ListeAteliers({zone,setRegion,modele,photo,titre,actuel}:{zone:string;setRegion:(r:string)=>void;modele:string;photo?:string|undefined;titre?:string|undefined;actuel?:string|undefined}){
 const q=useQuery({queryKey:["annuaire",zone],queryFn:async()=>JSON.parse(await annuaire({data:{region:zone||null}})) as Atelier[]});
 const [tri,setTri]=useState("merite"),[pos,setPos]=useState<{lat:number;lng:number}|null>(null),[geo,setGeo]=useState<"repos"|"cours"|"refus">("repos");
 function localiser(){if(!("geolocation" in navigator)){setGeo("refus");return;}setGeo("cours");navigator.geolocation.getCurrentPosition(x=>{setPos({lat:x.coords.latitude,lng:x.coords.longitude});setGeo("repos");setTri("distance");},()=>setGeo("refus"),{enableHighAccuracy:false,timeout:15000,maximumAge:600000});}
 const dist=(a:Atelier)=>pos&&a.lat!=null&&a.lng!=null?distanceKm(pos,{lat:a.lat,lng:a.lng}):null;
 const liste=[...(q.data??[])].sort((a,b)=>Number(b.ouvert)-Number(a.ouvert)||(tri==="distance"?(dist(a)??Infinity)-(dist(b)??Infinity):tri==="rapidite"?(a.delai_jours??Infinity)-(b.delai_jours??Infinity):tri==="ponctualite"?(b.ponctualite??-1)-(a.ponctualite??-1):tri==="activite"?b.livrees-a.livrees:0)||merite(b)-merite(a)||b.avis_positifs-a.avis_positifs||b.livrees-a.livrees);
 return <>
  {actuel&&<p className="rounded-2xl bg-white/[.04] p-3 text-sm text-muted-foreground">Votre atelier actuel : <b className="text-foreground">{actuel}</b>. Vous pouvez en choisir un autre ci-dessous.</p>}
  {modele&&<div className="flex items-center gap-3 rounded-3xl border border-primary/25 bg-card p-3">{photo&&<img src={photo} alt="" className="h-24 w-16 rounded-xl object-cover"/>}<div><p className="text-xs text-muted-foreground">Modèle choisi</p><p className="font-semibold">{titre??"Votre modèle"}</p><p className="mt-1 text-xs text-muted-foreground">Choisissez l'atelier qui va le coudre.</p></div></div>}
  <div className="grid grid-cols-2 gap-2"><label className="block text-sm">Région<select className="field mt-1" value={zone} onChange={e=>setRegion(e.target.value)}><option value="">Toutes</option>{REGIONS.map(([c,n])=><option key={c} value={c}>{n}</option>)}</select></label><label className="block text-sm">Classer par<select className="field mt-1" value={tri} onChange={e=>{if(e.target.value==="distance"&&!pos){localiser();return;}setTri(e.target.value);}}><option value="merite">Mieux notés</option><option value="distance">Les plus proches</option><option value="activite">Les plus actifs</option><option value="rapidite">Délai le plus court</option><option value="ponctualite">Respect des délais</option></select></label></div>
  {!pos&&<button className="btn-ligne w-full py-3 text-sm" disabled={geo==="cours"} onClick={localiser}>{geo==="cours"?<Loader2 className="h-4 w-4 animate-spin"/>:<LocateFixed className="h-4 w-4 text-primary"/>}Voir à quelle distance de moi</button>}
  {geo==="refus"&&<p className="text-xs text-muted-foreground">Position indisponible. Autorisez la localisation dans votre navigateur pour voir les distances.</p>}
  {q.isLoading?<p>Recherche des ateliers…</p>:q.isError?<button onClick={()=>void q.refetch()} className="btn-ligne p-3">Réessayer</button>:!liste.length?<p className="rounded-2xl bg-card p-5 text-muted-foreground">Aucun atelier partenaire vérifié dans cette région pour le moment.</p>
  :<div className="grid gap-3 sm:grid-cols-2">{liste.map((a,rang)=>{const km=dist(a);return <article key={a.id} className="space-y-3 rounded-3xl border border-white/10 bg-card p-4">
   <div className="flex items-center gap-3"><LogoAtelier nom={a.nom} logo={a.logo} taille={52}/><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h2 className="truncate font-bold">{a.nom}</h2>{rang===0&&tri==="merite"&&a.avis>0&&<span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">Top</span>}</div>
    {a.note!=null&&a.avis>0?<p className="flex flex-wrap items-center gap-1.5 text-sm"><Etoiles note={a.note}/><b>{String(a.note).replace(".",",")}</b><span className="text-muted-foreground">· {a.avis} avis{a.avis_positifs?" dont "+a.avis_positifs+" positifs":""}</span></p>:<p className="text-sm text-muted-foreground">Pas encore d'avis</p>}
    <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3"/>{a.ville}{km!=null&&<b className="text-primary">· {distanceTexte(km)}</b>}</p></div></div>
   <div className="flex flex-wrap gap-1">{a.nouveau&&<span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">Nouveau</span>}{!a.ouvert&&<span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">Complet</span>}{a.reponse_h!==null&&a.reponse_h<=24&&<span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">Répond en moins de 24 h</span>}{a.livrees>0&&<span className="rounded-full bg-white/[.06] px-2 py-0.5 text-[10px] font-semibold">{a.livrees} tenues livrées</span>}{a.ponctualite!=null&&<span className="rounded-full bg-white/[.06] px-2 py-0.5 text-[10px] font-semibold">{a.ponctualite} % à temps</span>}</div>
   {a.description&&<p className="text-sm text-muted-foreground">{a.description}</p>}
   {a.ouvert?<a className="btn-or block py-3 text-center" href={"/a/"+encodeURIComponent(a.slug)+"?origine=brodia"+(modele?"&modele="+modele:"")}><Store className="inline h-4 w-4"/> {modele?"Commander chez cet atelier":"Choisir cet atelier"}</a>:<p className="rounded-2xl bg-white/[.04] p-3 text-center text-sm text-muted-foreground">{a.message_fermeture??"Cet atelier ne prend pas de nouvelles commandes pour le moment."}</p>}
  </article>;})}</div>}
 </>;
}
