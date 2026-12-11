import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {agir} from "@/lib/atelier/functions";
import {useSession} from "@/hooks/use-session";
import {toast} from "sonner";
type Ligne={id:string;nom:string;statut:"actif"|"suspendu";clients:number;encours:number;retard:number};
export function AteliersAdmin(){
 const session=useSession(),[q,setQ]=useState(""),[busy,setBusy]=useState(false);
 const data=useQuery({queryKey:["carnet-superadmin",session?.user.id],queryFn:()=>agir<Ligne[]>({action:"admin_liste"}),enabled:!!session});
 async function statut(a:Ligne){if(!confirm(a.statut==="actif"?"Suspendre cet atelier ?":"Réactiver cet atelier ?"))return;setBusy(true);try{await agir({action:"admin_statut",atelier:a.id,statut:a.statut==="actif"?"suspendu":"actif"});await data.refetch();}catch{toast.error("Action impossible.");}finally{setBusy(false);}}
 if(data.isError)return <p className="card-atelier p-4">Accès réservé au fondateur ou module indisponible.</p>;
 if(data.isLoading)return <p>Chargement…</p>;
 const rows=data.data??[];
 return <div className="space-y-4"><div className="grid grid-cols-2 gap-2">{[{t:"Ateliers actifs",n:rows.filter(a=>a.statut==="actif").length},{t:"Clients",n:rows.reduce((s,a)=>s+a.clients,0)},{t:"Commandes en cours",n:rows.reduce((s,a)=>s+a.encours,0)},{t:"Commandes en retard",n:rows.reduce((s,a)=>s+a.retard,0)}].map(a=><div className="card-atelier p-4" key={a.t}><p className="text-xs text-muted-foreground">{a.t}</p><p className="font-display text-2xl font-bold">{a.n}</p></div>)}</div><input className="field" placeholder="Rechercher un atelier" value={q} onChange={e=>setQ(e.target.value)}/>{rows.filter(a=>a.nom.toLowerCase().includes(q.toLowerCase())).map(a=><div key={a.id} className="card-atelier flex items-center justify-between gap-2 p-4"><div><p className="font-semibold">{a.nom}</p><p className="text-xs text-muted-foreground">{a.clients} clients · {a.encours} en cours · {a.retard} en retard</p><p className="text-xs">{a.statut}</p></div><button className="chip" disabled={busy} onClick={()=>void statut(a)}>{a.statut==="actif"?"Suspendre":"Réactiver"}</button></div>)}</div>;
}
