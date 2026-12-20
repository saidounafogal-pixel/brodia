import {useState} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {Link} from "@tanstack/react-router";
import {toast} from "sonner";
import {Check,Download,Loader2} from "lucide-react";
import {useCatalogue,useAchats} from "@/lib/catalogue";
import {acheterModele,lienMaitre} from "@/lib/catalogue.functions";
import {useProfile} from "@/lib/profile";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";

/** Fichier machine de la broderie d'une commande : téléchargement direct si acquis, sinon achat après confirmation explicite. */
export function FichierBroderie({itemId}:{itemId:string}){
 const cat=useCatalogue(),achats=useAchats(true),{data:profil}=useProfile(),qc=useQueryClient();
 const [ouvert,setOuvert]=useState(false),[busy,setBusy]=useState("");
 const m=cat.data?.find(x=>x.id===itemId),acquis=!!achats.data?.some(a=>a.item_id===itemId);
 if(!m)return <p className="text-sm text-muted-foreground">Broderie indisponible.</p>;
 async function telecharger(format:"dst"|"exp"){setBusy(format);try{const {url}=await lienMaitre({data:{itemId,format}});window.location.assign(url);}catch{toast.error("Téléchargement impossible. Réessayez.");}finally{setBusy("");}}
 async function acheter(){setBusy("achat");try{const r=await acheterModele({data:{itemId}});if(!r.ok){toast.error(r.message);return;}toast.success("Fichier ajouté à votre bibliothèque");setOuvert(false);await Promise.all([qc.invalidateQueries({queryKey:["achats"]}),qc.invalidateQueries({queryKey:["profil"]})]);}catch(e){toast.error(e instanceof Error?e.message:"Achat impossible");}finally{setBusy("");}}
 const manque=!!profil&&!profil.illimite&&profil.credits<m.price_credits,epuise=!!profil?.test&&!profil.admin&&(profil.test.dst_restants??0)<=0;
 return <div className="space-y-3">
  <div className="flex items-center gap-3">{m.preview_path&&<img src={m.preview_path} alt="" className="h-16 w-16 rounded-2xl bg-[#0d0b0a] object-contain p-1"/>}<div className="min-w-0 flex-1"><p className="truncate font-semibold">{m.title}</p><p className={"text-[13px] "+(acquis?"text-emerald-300":"text-muted-foreground")}>{acquis?"Dans votre bibliothèque":(profil?.test?"Gratuit (phase de test)":m.price_credits+" crédit"+(m.price_credits>1?"s":""))+" · formats DST et EXP"}</p></div></div>
  {acquis?<div className="grid grid-cols-2 gap-2"><button className="btn-or py-3 text-sm" disabled={!!busy} onClick={()=>void telecharger("dst")}>{busy==="dst"?<Loader2 className="h-4 w-4 animate-spin"/>:<Download className="h-4 w-4"/>} Fichier DST</button><button className="btn-ligne py-3 text-sm" disabled={!!busy} onClick={()=>void telecharger("exp")}>{busy==="exp"?<Loader2 className="h-4 w-4 animate-spin"/>:<Download className="h-4 w-4"/>} Fichier EXP</button></div>
  :<button className="btn-or w-full py-3 text-sm" onClick={()=>setOuvert(true)}><Download className="h-4 w-4"/> Télécharger le fichier DST</button>}
  <Dialog open={ouvert} onOpenChange={setOuvert}><DialogContent className="max-w-sm rounded-3xl border-white/10 bg-[oklch(0.18_0.012_45)]"><DialogHeader><DialogTitle>Obtenir « {m.title} »</DialogTitle><DialogDescription>{profil?.admin?"Compte administrateur : aucun crédit débité.":profil?.test?(epuise?"Phase de test : vous avez déjà obtenu le maximum de nouveaux modèles aujourd'hui. Revenez demain.":`Gratuit pendant la phase de test. Il vous reste ${profil.test.dst_restants} nouveau${(profil.test.dst_restants??0)>1?"x":""} modèle${(profil.test.dst_restants??0)>1?"s":""} aujourd'hui. Le fichier reste ensuite dans votre bibliothèque.`):`${m.price_credits} crédit${m.price_credits>1?"s":""} seront débités de votre solde (${profil?.credits??"…"}). Le fichier reste ensuite dans votre bibliothèque pour toutes vos commandes.`}</DialogDescription></DialogHeader>{manque?<Link to="/compte" className="btn-or w-full py-3">Recharger mes crédits</Link>:<button className="btn-or w-full py-3" disabled={!!busy||epuise} onClick={()=>void acheter()}>{busy==="achat"?<Loader2 className="h-4 w-4 animate-spin"/>:<Check className="h-4 w-4"/>} Confirmer et obtenir le fichier</button>}</DialogContent></Dialog>
 </div>;
}
