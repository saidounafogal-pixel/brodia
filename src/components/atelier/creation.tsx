import {RegionVille} from "./inscription-choix";
import {useRef,useState} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {ArrowRight,Check,ImagePlus,Loader2,Scissors} from "lucide-react";
import {agir} from "@/lib/atelier/functions";
import {logoAtelier} from "@/lib/atelier/espace";
import {LogoAtelier,imageCarreeWebp} from "@/components/atelier/marque";
import {TelNiger,telNiger} from "@/components/tel-niger";

/** Création d'un atelier (secours, si l'inscription ne l'a pas déjà créé) : identité puis logo facultatif. */
export function CreationAtelier(){
 const qc=useQueryClient(),fichier=useRef<HTMLInputElement>(null);
 const [etape,setEtape]=useState(0),[busy,setBusy]=useState(false),[id,setId]=useState("");
 const [f,setF]=useState({nom:"",region:"",ville:"",whatsapp:""}),[logo,setLogo]=useState<string|null>(null);
 async function creer(){setBusy(true);try{
  const x=await agir<{id:string}>({action:"creer",nom:f.nom.trim(),region:f.region,ville:f.ville.trim(),whatsapp:telNiger(f.whatsapp)??""});setId(x.id);setEtape(1);
 }catch(e){toast.error(e instanceof Error?e.message:"Création impossible");}finally{setBusy(false);}}
 async function envoyerLogo(file:File){setBusy(true);try{const img=await imageCarreeWebp(file);setLogo(await logoAtelier({data:{atelier:id,image:img}}));}catch(e){toast.error(e instanceof Error?e.message:"Logo impossible");}finally{setBusy(false);}}
 async function terminer(){await qc.invalidateQueries({queryKey:["profil"]});await qc.invalidateQueries({queryKey:["carnet"]});window.location.assign("/atelier?tab=accueil");}
 const points=<div className="flex justify-center gap-1.5">{[0,1].map(i=><span key={i} className={"h-1.5 rounded-full transition-all "+(i===etape?"w-6 bg-primary":"w-1.5 bg-white/20")}/>)}</div>;
 return <div className="mx-auto max-w-md space-y-6 py-4">
  {points}
  {etape===0&&<>
   <div className="space-y-2 text-center"><div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-primary/15 text-primary"><Scissors className="h-8 w-8"/></div><h1 className="font-display text-[28px] font-bold leading-tight">Créez votre atelier</h1><p className="text-muted-foreground">Vos clients commanderont depuis une application à votre nom.</p></div>
   <div className="space-y-3"><label className="block text-sm text-muted-foreground">Nom de l'atelier<input className="field mt-1" placeholder="Ex. Couture Al Amine" value={f.nom} onChange={e=>setF({...f,nom:e.target.value})}/></label>
   <TelNiger label="Numéro WhatsApp" valeur={f.whatsapp} onChange={v=>setF({...f,whatsapp:v})}/>
   <RegionVille region={f.region} ville={f.ville} setRegion={region=>setF({...f,region})} setVille={ville=>setF({...f,ville})}/></div>
   <button className="btn-or w-full py-4" disabled={busy||f.nom.trim().length<2||!f.region||f.ville.trim().length<2||!telNiger(f.whatsapp)} onClick={()=>void creer()}>{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<Check className="h-4 w-4"/>} Créer mon atelier</button>
  </>}
  {etape===1&&<>
   <div className="space-y-2 text-center"><h1 className="font-display text-[28px] font-bold leading-tight">Votre logo</h1><p className="text-muted-foreground">Facultatif. Vous pourrez l'ajouter plus tard dans les réglages.</p></div>
   <div className="flex justify-center"><LogoAtelier nom={f.nom} logo={logo} taille={112}/></div>
   <input ref={fichier} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e=>{const x=e.target.files?.[0];if(x)void envoyerLogo(x);e.target.value="";}}/>
   <button className="btn-ligne w-full py-3.5" disabled={busy} onClick={()=>fichier.current?.click()}>{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<ImagePlus className="h-4 w-4"/>}{logo?"Changer le logo":"Choisir une image"}</button>
   <button className="btn-or w-full py-4" disabled={busy} onClick={()=>void terminer()}>{logo?"Terminer":"Passer cette étape"} <ArrowRight className="h-4 w-4"/></button>
  </>}
 </div>;
}
