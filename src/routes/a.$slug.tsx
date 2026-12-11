import {createFileRoute,Link} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {useState} from "react";
import {Scissors} from "lucide-react";
import {useSession} from "@/hooks/use-session";
import {accueilInvitation,agir} from "@/lib/atelier/functions";
export const Route=createFileRoute("/a/$slug")({ssr:false,validateSearch:(s:Record<string,unknown>)=>({invite:typeof s["invite"]==="string"?s["invite"]:""}),component:Invitation});
function Invitation(){
 const {slug}=Route.useParams(),{invite}=Route.useSearch(),session=useSession();
 const [busy,setBusy]=useState(false),[erreur,setErreur]=useState("");
 const q=useQuery({queryKey:["carnet-invitation",slug,invite],queryFn:async()=>JSON.parse(await accueilInvitation({data:{slug,code:invite}})) as {nom:string;couleur:string;type:string}|null,enabled:!!invite,retry:false});
 const a=q.data;
 async function rejoindre(){setBusy(true);try{await agir({action:"rejoindre",code:invite});window.location.assign("/atelier");}catch(e){setErreur(e instanceof Error?e.message:"Invitation indisponible");}finally{setBusy(false);}}
 const retour="/a/"+encodeURIComponent(slug)+"?invite="+encodeURIComponent(invite);
 return <main className="grid min-h-screen place-items-center px-4"><div className="card-atelier w-full max-w-sm space-y-5 rounded-3xl p-6 text-center">
 {q.isLoading?<p>Chargement…</p>:!a?<><h1 className="font-display text-2xl">Invitation indisponible</h1><p className="text-sm text-muted-foreground">Demandez un nouveau lien à votre atelier.</p><Link to="/atelier" search={{}} className="chip">Mon carnet</Link></>:<>
 <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl border" style={{color:a.couleur,borderColor:a.couleur}}><Scissors className="h-9 w-9"/></div><p className="eyebrow">Bienvenue chez</p><h1 className="font-display text-3xl font-bold" style={{color:a.couleur}}>{a.nom}</h1><p className="text-sm text-muted-foreground">{a.type==="employe"?"Rejoignez votre équipe.":"Retrouvez vos mesures et suivez vos commandes."}</p>
 {session?<button className="btn-or w-full py-4" disabled={busy} onClick={()=>void rejoindre()}>Rejoindre cet atelier</button>:<><Link to="/auth" search={{mode:"signup",retour}} className="btn-or w-full py-4">Créer mon compte</Link><Link to="/auth" search={{mode:"login",retour}} className="btn-ligne w-full py-3">J'ai déjà un compte</Link></>}{erreur&&<p role="alert" className="text-sm text-rose-300">{erreur}</p>}</>}
 <p className="text-xs text-muted-foreground">Propulsé par BrodIA</p></div></main>;
}
