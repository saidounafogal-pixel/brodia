import {Decouvrir,MesAteliers} from "@/components/atelier/decouvrir";
import {createFileRoute,redirect,useNavigate} from "@tanstack/react-router";
import {useState} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {UserPlus} from "lucide-react";
import {supabase} from "@/integrations/supabase/client";
import {AppShell} from "@/components/AppShell";
import {useProfile} from "@/lib/profile";
import {agir} from "@/lib/atelier/functions";
import {EspaceAtelier,type Nav} from "@/components/atelier/espace-atelier";
import {EspaceClient} from "@/components/atelier/espace-client";
import {CreationAtelier} from "@/components/atelier/creation";

type Recherche={tab?:string|undefined;c?:string|undefined;o?:string|undefined;m?:string|undefined;invite?:string|undefined;action?:string|undefined;g?:string|undefined};
const texte=(v:unknown)=>typeof v==="string"&&v.length<=80?v:undefined;
export const Route=createFileRoute("/atelier")({
 ssr:false,
 validateSearch:(s:Record<string,unknown>):Recherche=>({tab:texte(s["tab"]),c:texte(s["c"]),o:texte(s["o"]),m:texte(s["m"]),invite:texte(s["invite"]),action:texte(s["action"]),g:texte(s["g"])}),
 beforeLoad:async()=>{const {data}=await supabase.auth.getSession();if(!data.session)throw redirect({to:"/auth",search:{mode:"login"}});},
 component:()=> <AppShell large><AtelierPage/></AppShell>,
});

function AtelierPage(){
 const {data:profil,isLoading}=useProfile(),s=Route.useSearch(),navigate=useNavigate();
 const aller=(n:Nav&{m?:string|undefined})=>{void navigate({to:"/atelier",search:n});window.scrollTo({top:0});};
 if(isLoading||!profil)return <div className="mx-auto max-w-2xl space-y-4">{[0,1,2].map(i=><div key={i} className="h-28 animate-pulse rounded-3xl bg-white/[.04]"/>)}</div>;
 if(profil.espace==="visiteur"&&!s.invite)return <a href="/bienvenue" className="btn-or block py-4 text-center">Compléter mon compte</a>;
 const a=profil.monAtelier;
 if(s.invite&&!a)return <RejoindreParCode code={s.invite}/>;
 if(profil.espace==="client"&&!a)return <Decouvrir/>;
 if(a?.role==="client")return <><MesAteliers/><EspaceClient key={a.id} atelier={a} nav={{tab:s.tab??"catalogue",o:s.o,m:s.m}} aller={aller}/></>;
 if(a)return <EspaceAtelier aid={a.id} nav={{tab:s.tab??"accueil",c:s.c,o:s.o,m:s.m,action:s.action,g:s.g}} aller={aller}/>;
 return <CreationAtelier/>;
}

/** Invitation individuelle (employé ou client déjà enregistré par l'atelier). */
function RejoindreParCode({code}:{code:string}){
 const qc=useQueryClient(),[busy,setBusy]=useState(false);
 async function go(){setBusy(true);try{await agir({action:"rejoindre",code});await qc.invalidateQueries({queryKey:["profil"]});window.location.assign("/atelier");}catch(e){toast.error(e instanceof Error?e.message:"Invitation expirée ou déjà utilisée");}finally{setBusy(false);}}
 return <div className="mx-auto max-w-md space-y-4 py-10 text-center"><div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-primary/15 text-primary"><UserPlus className="h-8 w-8"/></div><h1 className="font-display text-2xl font-bold">Rejoindre l'atelier</h1><p className="text-muted-foreground">Vous avez reçu une invitation personnelle.</p><button className="btn-or w-full py-4" disabled={busy} onClick={()=>void go()}>Accepter l'invitation</button></div>;
}

