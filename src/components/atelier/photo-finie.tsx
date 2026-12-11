import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Camera} from "lucide-react";
import {toast} from "sonner";
import {joindrePhotoFinie,lirePhotoFinie} from "@/lib/atelier/photos.functions";
import {useSession} from "@/hooks/use-session";
import {webp} from "@/lib/atelier/photo-client";
export function PhotoFinie({atelier,commande,hasPhoto,editable,refresh}:{atelier:string;commande:string;hasPhoto:boolean;editable:boolean;refresh:()=>void}){
 const session=useSession(),[busy,setBusy]=useState(false);
 const q=useQuery({queryKey:["photo-finie",session?.user.id,atelier,commande],queryFn:()=>lirePhotoFinie({data:{atelier,commande}}),enabled:!!session&&hasPhoto,refetchInterval:90000,staleTime:60000});
 async function envoyer(f:File){setBusy(true);try{const base64=await webp(f);await joindrePhotoFinie({data:{atelier,commande,base64}});refresh();await q.refetch();toast.success("Photo enregistrée.");}catch(e){toast.error(e instanceof Error?e.message:"Envoi impossible");}finally{setBusy(false);}}
 return <div className="space-y-2">{hasPhoto&&q.data&&<img src={q.data} alt="Photo réelle de votre tenue" className="max-h-80 w-full rounded-xl object-contain" loading="lazy"/>}{hasPhoto&&q.isError&&<button className="chip" onClick={()=>void q.refetch()}>Recharger la photo</button>}{editable&&<label className="chip cursor-pointer"><Camera className="h-4 w-4"/>{busy?"Envoi…":hasPhoto?"Remplacer la photo":"Joindre une photo de la tenue"}<input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e=>{const f=e.target.files?.[0];if(f)void envoyer(f);e.target.value="";}}/></label>}</div>;
}
