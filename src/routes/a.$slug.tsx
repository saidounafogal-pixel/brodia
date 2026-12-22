import { InstallPrompt } from "@/components/InstallPrompt";
import {TelNiger} from "@/components/tel-niger";
import {campagneCourante} from "@/lib/atelier/campagne";
import {createFileRoute,Link} from "@tanstack/react-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useEffect,useState} from "react";
import {Check,ClipboardList,Loader2,MessageCircle,Shirt} from "lucide-react";
import {useSession} from "@/hooks/use-session";
import {useProfile} from "@/lib/profile";
import {accueilInvitation,agir} from "@/lib/atelier/functions";
import {atelierPublic,rejoindreAtelier} from "@/lib/atelier/espace";
import {LogoAtelier,useCouleurAtelier} from "@/components/atelier/marque";
import {Segments} from "@/components/atelier/ui";

export const Route=createFileRoute("/a/$slug")({ssr:false,validateSearch:(s:Record<string,unknown>)=>({invite:typeof s["invite"]==="string"?s["invite"]:"",origine:s["origine"]==="brodia"?"brodia" as const:"direct" as const,modele:typeof s["modele"]==="string"&&/^[0-9a-f-]{36}$/i.test(s["modele"])?s["modele"]:""}),component:Bienvenue});
type Public={nom:string;couleur:string;logo:string|null;ville:string|null};

function Bienvenue(){
 const {slug}=Route.useParams(),{invite,origine,modele}=Route.useSearch(),session=useSession(),{data:profil}=useProfile(),qc=useQueryClient();
 const q=useQuery({queryKey:["atelier-public",slug],queryFn:async()=>JSON.parse(await atelierPublic({data:{slug}})) as Public|null,retry:false});
 const inv=useQuery({queryKey:["carnet-invitation",slug,invite],queryFn:async()=>JSON.parse(await accueilInvitation({data:{slug,code:invite}})) as {type:string}|null,enabled:!!invite,retry:false});
 const [f,setF]=useState({prenom:"",nom:"",telephone:"",sexe:"homme" as "homme"|"femme"}),[busy,setBusy]=useState(false),[erreur,setErreur]=useState("");
 const a=q.data;
 useCouleurAtelier(a?.couleur);
 // Infos déjà données à l'inscription : on pré-remplit (modifiables), sans écraser ce que la personne a tapé.
 useEffect(()=>{if(!profil)return;const [p0="",...r]=(profil.full_name??"").trim().split(/\s+/);setF(x=>({...x,prenom:x.prenom||profil.first_name||p0,nom:x.nom||profil.last_name||r.join(" "),telephone:x.telephone||(profil.phone??"")}));},[profil]);
 // L'application installée depuis cette page porte le nom de l'atelier.
 useEffect(()=>{if(!a)return;const l=document.querySelector<HTMLLinkElement>('link[rel="manifest"]');if(!l)return;const avant=l.getAttribute("href")||"/manifest.webmanifest";l.href="/api/public/manifest/"+encodeURIComponent(slug);const touch=document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');const oldTouch=touch?.getAttribute("href");if(touch&&a.logo)touch.href=a.logo;const title=document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');const oldTitle=title?.content;if(title)title.content=a.nom;return()=>{l.href=avant;if(touch&&oldTouch)touch.href=oldTouch;if(title&&oldTitle)title.content=oldTitle;};},[a,slug]);
 useEffect(()=>{if(session&&profil?.monAtelier?.slug===slug)window.location.replace("/atelier"+(modele?"?tab=catalogue&m="+modele:""));},[session,profil,slug,modele]);
 const retour="/a/"+slug+(invite?"?invite="+invite:origine==="brodia"?"?origine=brodia"+(modele?"&modele="+modele:""):"");
 async function rejoindre(){setBusy(true);setErreur("");try{
  if(invite)await agir({action:"rejoindre",code:invite});else await rejoindreAtelier({data:{slug,origine,...f,...(campagneCourante()?{campagne:campagneCourante()}: {})}});
  await qc.invalidateQueries({queryKey:["profil"]});window.location.assign("/atelier"+(modele?"?tab=catalogue&m="+modele:""));
 }catch(e){const m=e instanceof Error?e.message:"";setErreur(/failed to fetch|network|load failed/i.test(m)?"Connexion internet trop faible. Vérifiez votre connexion et appuyez à nouveau sur Rejoindre.":m||"Inscription impossible");}finally{setBusy(false);}}
 if(q.isLoading)return <main className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground"/></main>;
 if(!a)return <main className="grid min-h-screen place-items-center px-6 text-center"><div className="space-y-3"><h1 className="font-display text-2xl font-bold">Atelier introuvable</h1><p className="text-muted-foreground">Ce lien n'est plus valide. Demandez-en un nouveau à votre couturier.</p><Link to="/" className="btn-ligne inline-flex px-5 py-2.5">Accueil</Link></div></main>;
 // Déjà client de cet atelier (ou profil en cours de chargement) : pas de formulaire, on l'emmène chez son atelier.
 if(session&&(profil===undefined||profil?.monAtelier?.slug===slug))return <main className="grid min-h-screen place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary"/></main>;
 const autreAtelier=!!profil?.monAtelier&&profil.monAtelier.slug!==slug&&profil.monAtelier.role!=="client";
 return <main className="min-h-screen px-5 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]"><div className="mx-auto max-w-sm space-y-7">
  {!invite&&<InstallPrompt name={a.nom} logo={a.logo} manifest={"/api/public/manifest/"+encodeURIComponent(slug)}/>}
  <div className="space-y-4 text-center"><div className="flex justify-center"><LogoAtelier nom={a.nom} logo={a.logo} couleur={a.couleur} taille={96}/></div><div><p className="text-sm text-muted-foreground">Bienvenue chez</p><h1 className="font-display text-[32px] font-bold leading-tight">{a.nom}</h1>{a.ville&&<p className="text-sm text-muted-foreground">{a.ville}</p>}</div></div>
  {!invite&&<ul className="space-y-3">{[[Shirt,"Choisissez votre modèle","Des centaines de modèles brodés, portés ou en détail."],[ClipboardList,"Suivez votre commande","De la prise de mesures jusqu'à la livraison."],[MessageCircle,"Écrivez à votre couturier","Vos instructions arrivent directement à l'atelier."]].map(([I,t,s])=>{const Icone=I as typeof Shirt;return <li key={t as string} className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary"><Icone className="h-5 w-5"/></span><div><p className="font-semibold">{t as string}</p><p className="text-sm text-muted-foreground">{s as string}</p></div></li>;})}</ul>}
  {invite&&inv.data===null&&<p className="rounded-2xl bg-rose-400/10 p-3 text-sm text-rose-300">Cette invitation a expiré ou a déjà été utilisée.</p>}
  {!session?<div className="space-y-2.5"><Link to="/auth" search={{mode:"signup",retour}} className="btn-or w-full py-4 text-base">Créer mon compte</Link><Link to="/auth" search={{mode:"login",retour}} className="btn-ligne w-full py-3.5">J'ai déjà un compte</Link></div>
  :autreAtelier?<p className="rounded-2xl bg-white/[.05] p-4 text-center text-sm">Ce compte est déjà rattaché à {profil?.monAtelier?.nom}. Utilisez un autre compte pour rejoindre {a.nom}.</p>
  :invite?<button className="btn-or w-full py-4" disabled={busy||inv.data===null} onClick={()=>void rejoindre()}>{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<Check className="h-4 w-4"/>} Rejoindre {a.nom}</button>
  :<div className="space-y-3 rounded-3xl border border-white/[.08] bg-card/60 p-4"><p className="font-semibold">Vos informations</p><div className="grid grid-cols-2 gap-2"><input className="field" placeholder="Prénom" autoComplete="given-name" value={f.prenom} onChange={e=>setF({...f,prenom:e.target.value})}/><input className="field" placeholder="Nom" autoComplete="family-name" value={f.nom} onChange={e=>setF({...f,nom:e.target.value})}/></div><TelNiger valeur={f.telephone} onChange={v=>setF({...f,telephone:v})} placeholder="WhatsApp : 90 12 34 56"/><Segments valeur={f.sexe} options={[{v:"homme",l:"Homme"},{v:"femme",l:"Femme"}]} onChange={v=>setF({...f,sexe:v})}/><button className="btn-or w-full py-4" disabled={busy||!f.prenom.trim()||!f.nom.trim()||!f.telephone.trim()} onClick={()=>void rejoindre()}>{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<Check className="h-4 w-4"/>} Rejoindre {a.nom}</button></div>}
  {erreur&&<p role="alert" className="text-center text-sm text-rose-300">{erreur}</p>}
  <p className="text-center text-[11px] text-muted-foreground">Propulsé par BrodIA</p>
 </div></main>;
}
