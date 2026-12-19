import {ReglagesMesures,ReglagesLocalisation} from "./reglages-terrain";
import {useEffect,useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {Check,ImagePlus,Loader2,UserPlus,Copy} from "lucide-react";
import type {Action} from "@/lib/atelier/functions";
import type {Atelier} from "@/lib/atelier/types";
import {vitrine,type Vitrine} from "@/lib/atelier/workflow";
import {logoAtelier} from "@/lib/atelier/espace";
import {LogoAtelier,imageCarreeWebp} from "@/components/atelier/marque";
import {Bloc,Segments,Titre} from "@/components/atelier/ui";
import {useProfile} from "@/lib/profile";

export const PALETTE=["#e8bc69","#c2410c","#b91c1c","#be185d","#7c3aed","#1d4ed8","#0e7490","#047857","#4d7c0f","#78350f"];

/** Couleur de l'atelier : palette rapide et choix libre. */
export function ChoixCouleur({valeur,onChange}:{valeur:string;onChange:(c:string)=>void}){
 return <div className="flex flex-wrap items-center gap-2.5">{PALETTE.map(c=><button key={c} type="button" aria-label={"Couleur "+c} aria-pressed={valeur===c} onClick={()=>onChange(c)} className="grid h-10 w-10 place-items-center rounded-full ring-offset-2 ring-offset-background transition" style={{background:c,boxShadow:valeur===c?`0 0 0 3px ${c}66`:undefined}}>{valeur===c&&<Check className="h-5 w-5 text-white drop-shadow"/>}</button>)}<label className="relative grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-dashed border-white/30 text-xs text-muted-foreground">+<input type="color" aria-label="Autre couleur" className="absolute inset-0 cursor-pointer opacity-0" value={valeur} onChange={e=>onChange(e.target.value)}/></label></div>;
}

export function ReglagesAtelier({aid,atelier,exec}:{aid:string;atelier:Atelier;exec:(a:Action)=>Promise<{id?:string;code?:string}>}){
 const qc=useQueryClient(),fichier=useRef<HTMLInputElement>(null),logoActuel=useProfile().data?.monAtelier?.logo??null;
 const v=useQuery({queryKey:["vitrine",aid],queryFn:async()=>JSON.parse(await vitrine({data:{action:"lire",atelier:aid}})) as Vitrine});
 const [f,setF]=useState({nom:atelier.nom,couleur:atelier.couleur,whatsapp:atelier.whatsapp??"",ville:"",adresse:"",horaires:"",description:"",specialites:"",mode:"tenues" as "tenues"|"broderies"|"les_deux"});
 const [pret,setPret]=useState(false),[busy,setBusy]=useState(""),[lienEquipe,setLienEquipe]=useState("");
 useEffect(()=>{const a=v.data?.atelier;if(a&&!pret){setF(x=>({...x,ville:a.ville??"",adresse:a.adresse??"",horaires:a.horaires,description:a.description,specialites:a.specialites,mode:a.mode}));setPret(true);}},[v.data,pret]);
 async function enregistrer(){setBusy("save");try{
  await exec({action:"reglages",atelier:aid,nom:f.nom,couleur:f.couleur,whatsapp:f.whatsapp});
  await vitrine({data:{action:"enregistrer",atelier:aid,description:f.description,horaires:f.horaires,specialites:f.specialites,adresse:f.adresse,ville:f.ville,mode:f.mode}});
  await Promise.all([qc.invalidateQueries({queryKey:["profil"]}),qc.invalidateQueries({queryKey:["vitrine",aid]})]);toast.success("Atelier mis à jour");
 }catch{/* déjà signalé */}finally{setBusy("");}}
 async function envoyerLogo(file:File){setBusy("logo");try{await logoAtelier({data:{atelier:aid,image:await imageCarreeWebp(file)}});await qc.invalidateQueries({queryKey:["profil"]});toast.success("Logo enregistré");}catch(e){toast.error(e instanceof Error?e.message:"Logo impossible");}finally{setBusy("");}}
 async function inviterEmploye(){setBusy("equipe");try{const x=await exec({action:"inviter",atelier:aid,type:"employe"});if(x.code)setLienEquipe(window.location.origin+"/a/"+atelier.slug+"?invite="+x.code);}catch{/* déjà signalé */}finally{setBusy("");}}
 const ch=(k:keyof typeof f)=>(e:{target:{value:string}})=>setF({...f,[k]:e.target.value});
 return <>
  <Titre>Réglages de l'atelier</Titre>
  <Bloc titre="Identité">
   <div className="flex items-center gap-4"><LogoAtelier nom={f.nom||atelier.nom} logo={logoActuel} couleur={f.couleur} taille={72}/><div className="space-y-1"><button className="btn-ligne px-4 py-2 text-sm" disabled={busy==="logo"} onClick={()=>fichier.current?.click()}>{busy==="logo"?<Loader2 className="h-4 w-4 animate-spin"/>:<ImagePlus className="h-4 w-4"/>}{logoActuel?"Changer le logo":"Ajouter un logo"}</button><p className="text-xs text-muted-foreground">Sans logo, vos initiales s'affichent.</p></div><input ref={fichier} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e=>{const x=e.target.files?.[0];if(x)void envoyerLogo(x);e.target.value="";}}/></div>
   <label className="block text-sm text-muted-foreground">Nom de l'atelier<input className="field mt-1" value={f.nom} onChange={ch("nom")}/></label>
   <div className="space-y-2"><p className="text-sm text-muted-foreground">Couleur de votre interface</p><ChoixCouleur valeur={f.couleur} onChange={c=>setF({...f,couleur:c})}/></div>
  </Bloc>
  <Bloc titre="Contact et vitrine">
   <label className="block text-sm text-muted-foreground">WhatsApp<input className="field mt-1" inputMode="tel" placeholder="+22790000000" value={f.whatsapp} onChange={ch("whatsapp")}/></label>
   <div className="grid grid-cols-2 gap-2"><label className="text-sm text-muted-foreground">Ville<input className="field mt-1" value={f.ville} onChange={ch("ville")}/></label><label className="text-sm text-muted-foreground">Horaires<input className="field mt-1" placeholder="Lun-sam 8h-19h" value={f.horaires} onChange={ch("horaires")}/></label></div>
   <label className="block text-sm text-muted-foreground">Adresse<input className="field mt-1" value={f.adresse} onChange={ch("adresse")}/></label>
   <label className="block text-sm text-muted-foreground">Présentation<textarea className="field mt-1" maxLength={600} placeholder="Ce que vos clients doivent savoir sur votre atelier" value={f.description} onChange={ch("description")}/></label>
  </Bloc>
  <Bloc titre="Ce que voient vos clients dans le catalogue" action={<a href="/atelier?tab=apercu" className="text-sm font-semibold text-primary">Voir l'aperçu</a>}><Segments valeur={f.mode} options={[{v:"tenues",l:"Tenues portées"},{v:"broderies",l:"Broderies"},{v:"les_deux",l:"Les deux"}]} onChange={m=>setF({...f,mode:m})}/><p className="text-xs text-muted-foreground">{f.mode==="tenues"?"Vos clients voient les modèles portés. Si un modèle n'a pas de photo portée, la broderie s'affiche.":f.mode==="broderies"?"Vos clients voient uniquement les broderies.":"Vos clients voient les tenues portées et peuvent basculer vers les broderies."}</p></Bloc>
  <button className="btn-or w-full py-3.5" disabled={!!busy||f.nom.trim().length<2} onClick={()=>void enregistrer()}>{busy==="save"?<Loader2 className="h-4 w-4 animate-spin"/>:<Check className="h-4 w-4"/>} Enregistrer</button>
  <ReglagesLocalisation aid={aid} atelier={atelier} exec={exec}/>
  <ReglagesMesures aid={aid} config={atelier.mesures_config} exec={exec}/>
  <Bloc titre="Équipe"><p className="text-sm text-muted-foreground">Un employé peut suivre les commandes et prendre les mesures. Les prix et les annulations restent réservés au gérant.</p>{lienEquipe?<div className="space-y-2"><input readOnly className="field text-xs" value={lienEquipe}/><button className="btn-ligne w-full py-2.5 text-sm" onClick={()=>void navigator.clipboard.writeText(lienEquipe).then(()=>toast.success("Lien copié"))}><Copy className="h-4 w-4"/>Copier (valable 24 h, usage unique)</button></div>:<button className="btn-ligne w-full py-2.5 text-sm" disabled={busy==="equipe"} onClick={()=>void inviterEmploye()}><UserPlus className="h-4 w-4"/>Inviter un employé</button>}</Bloc>
 </>;
}
