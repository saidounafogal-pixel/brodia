import {TelNiger} from "@/components/tel-niger";
import {AbonnementAtelier,BandeauFerme} from "./saas-gestion";
import {agirSaaS} from "@/lib/atelier/saas";
import {FinanceAtelier} from "./finances";
import {useMemo,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import QRCode from "qrcode";
import {Copy,MessageCircle,Phone,Plus,QrCode,Ruler,Search,Share2,Users,ClipboardList,Store,Sparkles,Settings,CalendarDays,Upload,Send,MapPin,Inbox,Scissors,PackageCheck} from "lucide-react";
import {FeuilleDeRoute,ActionsRoute} from "./feuille-route";
import {Conversation} from "./conversation";
import {PanneauMesures} from "./panneau-mesures";
import {Link} from "@tanstack/react-router";
import {agir,type Action} from "@/lib/atelier/functions";
import type {Carnet,Client,Commande} from "@/lib/atelier/types";
import {MODELES,nomMesure} from "@/lib/atelier/mesures";
import {useSession} from "@/hooks/use-session";
import {PriseMesures} from "@/components/atelier/prise-mesures";
import {PhotoFinie} from "@/components/atelier/photo-finie";
import {SuiviCommande} from "@/components/atelier/workflow";
import {FichierBroderie} from "@/components/atelier/fichier-broderie";
import {Avatar} from "@/components/atelier/marque";
import {ReglagesAtelier} from "@/components/atelier/reglages";
import {ApercuClient} from "@/components/atelier/espace-client";
import {useProfile} from "@/lib/profile";
import {BadgeStatut,Bloc,ChoixClient,Discussion,GROUPES,Ligne,Liste,Mensurations,Retour,Segments,Titre,Vide,fcfa,fdate,wa} from "@/components/atelier/ui";

export type Nav={tab:string;c?:string|undefined;o?:string|undefined;m?:string|undefined};
const aujourdhui=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Niamey"});

export function EspaceAtelier({aid,nav,aller}:{aid:string;nav:Nav;aller:(n:Nav)=>void}){
 const session=useSession(),qc=useQueryClient(),key=["carnet",session?.user.id,aid];
 const q=useQuery({queryKey:key,queryFn:()=>agir<Carnet>({action:"ouvrir",atelier:aid}),refetchInterval:15000});
 const [prise,setPrise]=useState<{client:Client;initial?:{modele:string;mesures:Record<string,number>;rapide?:boolean}}|null>(null),monAtelier=useProfile().data?.monAtelier;
 async function exec(a:Action){try{const x=await agir<{id?:string;code?:string}>(a);await qc.invalidateQueries({queryKey:key});return x;}catch(e){toast.error(e instanceof Error?e.message:"Opération impossible");throw e;}}
 if(q.isLoading)return <Squelette/>;
 if(q.isError||!q.data)return <Vide icone={<Settings/>} titre="Atelier indisponible" texte="Vérifiez votre connexion." action={<button className="btn-or px-5 py-2.5" onClick={()=>void q.refetch()}>Réessayer</button>}/>;
 const d=q.data,gerant=d.role==="gerant",refresh=()=>void q.refetch();
 const client=nav.c?d.clients.find(c=>c.id===nav.c):undefined,commande=nav.o?d.commandes.find(o=>o.id===nav.o):undefined;
 const ctx={d,aid,gerant,aller,exec,refresh,mesurer:(c:Client,initial?:{modele:string;mesures:Record<string,number>;rapide?:boolean})=>setPrise(initial?{client:c,initial}:{client:c})};
 return <div className="mx-auto max-w-2xl space-y-5 pb-4">
  {commande?<DetailCommande {...ctx} o={commande}/>
  :client?<FicheClient {...ctx} c={client}/>
  :nav.tab==="clients"?<Clients {...ctx}/>
  :nav.tab==="commandes"?<Commandes {...ctx}/>
  :nav.tab==="apercu"&&monAtelier?<ApercuClient atelier={monAtelier} m={nav.m} aller={aller}/>
  :nav.tab==="finance"&&gerant?<FinanceAtelier aid={aid}/>
  :nav.tab==="abonnement"&&gerant?<AbonnementAtelier aid={aid}/>
  :nav.tab==="reglages"&&gerant?<ReglagesAtelier aid={aid} atelier={d.atelier} exec={exec}/>
  :<Accueil {...ctx}/>}
  {prise&&<PriseMesures client={prise.client} config={d.atelier.mesures_config} initial={prise.initial} precedentes={d.mesures.filter(f=>f.client_id===prise.client.id)} onClose={()=>setPrise(null)} onSave={async(modele,mesures,requete)=>{await exec({action:"mesure",atelier:aid,client:prise.client.id,modele,mesures,requete});setPrise(null);toast.success("Mesures enregistrées");}}/>}
 </div>;
}
type Ctx={d:Carnet;aid:string;gerant:boolean;aller:(n:Nav)=>void;exec:(a:Action)=>Promise<{id?:string;code?:string}>;refresh:()=>void;mesurer:(c:Client,initial?:{modele:string;mesures:Record<string,number>;rapide?:boolean})=>void};

function Squelette(){return <div className="mx-auto max-w-2xl space-y-4">{[0,1,2].map(i=><div key={i} className="h-28 animate-pulse rounded-3xl bg-white/[.04]"/>)}</div>;}
const nomClient=(d:Carnet,id:string)=>{const c=d.clients.find(c=>c.id===id);return c?c.prenom+" "+c.nom:"Client";};

function LigneCommande({d,o,aller}:{d:Carnet;o:Commande;aller:(n:Nav)=>void}){
 const retard=o.date_promise<aujourdhui()&&!["prete","livree","annulee"].includes(o.statut);
 return <Ligne onClick={()=>aller({tab:"commandes",o:o.id})} gauche={o.personnalisation?.photo?<img src={o.personnalisation.photo} alt="" className="h-12 w-12 shrink-0 rounded-2xl bg-white/[.04] object-cover"/>:<Avatar nom={nomClient(d,o.client_id)} taille={48}/>}
  titre={nomClient(d,o.client_id)} sous={<>{o.personnalisation?.titre??(MODELES[o.modele]?.nom??o.modele)} · {retard?<span className="text-rose-300">en retard</span>:fdate(o.date_promise)}</>} droite={<BadgeStatut statut={o.statut}/>}/>;
}

function Accueil({d,aller,gerant}:Ctx){
 const actives=d.commandes.filter(o=>!["livree","annulee"].includes(o.statut)),today=aujourdhui();
 const aTraiter=d.commandes.filter(o=>GROUPES[0]!.statuts.includes(o.statut)),retards=actives.filter(o=>o.date_promise<today&&!["prete"].includes(o.statut));
 const urgentes=[...aTraiter,...retards.filter(o=>!aTraiter.includes(o)),...d.commandes.filter(o=>o.statut==="prete")].slice(0,6);
 const tuiles=[{l:"Nouvelles demandes",n:aTraiter.length,t:"commandes",I:Inbox},{l:"En confection",n:actives.length-aTraiter.length,t:"commandes",I:Scissors},{l:"Prêtes à livrer",n:d.commandes.filter(o=>o.statut==="prete").length,t:"commandes",I:PackageCheck},{l:"Clients",n:d.clients.length,t:"clients",I:Users}];
 return <>
  <div><p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})}</p><h1 className="font-display text-[28px] font-bold leading-tight">Bonjour</h1></div>
  <div className="foyer grid grid-cols-2 gap-3.5">{tuiles.map(t=><button key={t.l} onClick={()=>aller({tab:t.t})} className="braise flex flex-col items-center p-4 pb-5 text-center active:scale-[.98]"><span className="icone-braise h-14 w-14"><t.I className="h-7 w-7"/></span><p className="mt-3 font-display text-[30px] font-bold leading-none tabular-nums">{t.n}</p><p className="mt-1.5 text-[13px] font-semibold"><span className="text-foreground">{t.l.split(" ")[0]}</span> <span className="text-primary">{t.l.split(" ").slice(1).join(" ")}</span></p></button>)}</div>
  {d.commandes.some(o=>o.reste)&&<p className="rounded-2xl bg-white/[.04] px-4 py-3 text-sm">Reste à encaisser : <b>{fcfa(d.commandes.filter(o=>!["annulee"].includes(o.statut)&&o.decision==="acceptee").reduce((s,o)=>s+(o.reste??0),0))}</b></p>}
  {gerant&&<div className="grid grid-cols-2 gap-3"><button className="btn-ligne p-4" onClick={()=>aller({tab:"finance"})}>Finances</button><button className="btn-ligne p-4" onClick={()=>aller({tab:"abonnement"})}>Abonnement & visibilité</button></div>}
  {gerant&&<BandeauFerme aid={d.atelier.id} ouvrir={()=>aller({tab:"abonnement"})}/>}
  <InviterClients slug={d.atelier.slug} nom={d.atelier.nom}/>
  <div className="space-y-3"><Titre action={<button className="text-sm font-semibold text-primary" onClick={()=>aller({tab:"commandes"})}>Tout voir</button>}>À traiter</Titre>
   {urgentes.length?<Liste>{urgentes.map(o=><LigneCommande key={o.id} d={d} o={o} aller={aller}/>)}</Liste>:<Vide icone={<Sparkles/>} titre="Rien d'urgent" texte="Les nouvelles commandes de vos clients apparaîtront ici."/>}
  </div>
 </>;
}

/** Carte bien visible pour inviter les clients : lien, WhatsApp, QR code. */
function InviterClients({slug,nom}:{slug:string;nom:string}){
 const lien=(typeof window!=="undefined"?window.location.origin:"")+"/a/"+slug;
 const [qr,setQr]=useState("");
 const message=`Bonjour ! Commandez vos tenues chez ${nom} depuis votre téléphone : choisissez votre modèle, suivez votre commande et écrivez-nous. Installez l'application ici : ${lien}`;
 async function montrerQr(){if(qr){setQr("");return;}setQr(await QRCode.toDataURL(lien,{width:520,margin:1,color:{dark:"#14172a",light:"#ffffff"}}));}
 return <section className="overflow-hidden rounded-3xl bg-primary p-5 text-primary-foreground">
  <p className="font-display text-xl font-bold">Invitez vos clients</p>
  <p className="mt-1 text-sm opacity-80">Ils installent l'application à vos couleurs, choisissent leurs modèles et vous envoient leurs commandes.</p>
  <div className="mt-4 grid grid-cols-2 gap-2">
   <a href={"https://wa.me/?text="+encodeURIComponent(message)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-2xl bg-black/20 py-3 text-sm font-semibold"><MessageCircle className="h-4 w-4"/>WhatsApp</a>
   <button onClick={()=>void montrerQr()} className="flex items-center justify-center gap-2 rounded-2xl bg-black/20 py-3 text-sm font-semibold"><QrCode className="h-4 w-4"/>{qr?"Masquer":"QR code"}</button>
   <button onClick={()=>void navigator.clipboard.writeText(lien).then(()=>toast.success("Lien copié"))} className="flex items-center justify-center gap-2 rounded-2xl bg-black/20 py-3 text-sm font-semibold"><Copy className="h-4 w-4"/>Copier le lien</button>
   {typeof navigator!=="undefined"&&"share" in navigator&&<button onClick={()=>void navigator.share({title:nom,text:message,url:lien}).catch(()=>{})} className="flex items-center justify-center gap-2 rounded-2xl bg-black/20 py-3 text-sm font-semibold"><Share2 className="h-4 w-4"/>Partager</button>}
  </div>
  {qr&&<div className="mt-4 rounded-2xl bg-white p-4 text-center text-[#14172a]"><img src={qr} alt={"QR code pour rejoindre "+nom} className="mx-auto h-56 w-56"/><p className="mt-2 text-sm font-semibold">Faites scanner ce code à votre client</p></div>}
 </section>;
}

function Clients({d,aid,aller,exec,gerant,refresh}:Ctx){
 const [recherche,setRecherche]=useState(""),[ajout,setAjout]=useState(false),[importer,setImport]=useState(false);
 const [f,setF]=useState({prenom:"",nom:"",telephone:"",sexe:"homme" as Client["sexe"]}),[busy,setBusy]=useState(false);
 const liste=d.clients.filter(c=>(c.prenom+" "+c.nom+" "+c.telephone).toLowerCase().includes(recherche.toLowerCase()));
 async function creer(){setBusy(true);try{const x=await exec({action:"client",atelier:aid,...f});setAjout(false);setF({prenom:"",nom:"",telephone:"",sexe:"homme"});if(x.id)aller({tab:"clients",c:x.id});}catch{/* message déjà affiché */}finally{setBusy(false);}}
 return <>
  <Titre action={<div className="flex gap-2">{gerant&&<button onClick={()=>setImport(v=>!v)} className="btn-ligne px-3 py-2 text-sm" aria-label="Importer des clients"><Upload className="h-4 w-4"/></button>}<button onClick={()=>setAjout(v=>!v)} className="btn-or px-4 py-2 text-sm"><Plus className="h-4 w-4"/>Ajouter</button></div>}>Clients <span className="text-muted-foreground">({d.clients.length})</span></Titre>
  {ajout&&<Bloc titre="Nouveau client"><div className="grid grid-cols-2 gap-2"><input className="field" placeholder="Prénom" value={f.prenom} onChange={e=>setF({...f,prenom:e.target.value})}/><input className="field" placeholder="Nom" value={f.nom} onChange={e=>setF({...f,nom:e.target.value})}/></div><TelNiger valeur={f.telephone} onChange={v=>setF({...f,telephone:v})} placeholder="WhatsApp : 90 12 34 56"/><Segments valeur={f.sexe} options={[{v:"homme",l:"Homme"},{v:"femme",l:"Femme"}]} onChange={v=>setF({...f,sexe:v})}/><button className="btn-or w-full py-3" disabled={busy||!f.prenom.trim()||!f.nom.trim()} onClick={()=>void creer()}>Enregistrer</button></Bloc>}
  {importer&&<ImportClients aid={aid} fini={()=>{setImport(false);refresh();}}/>}
  {d.clients.length>0&&<label className="relative block"><Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input className="field !rounded-full pl-11" placeholder="Rechercher un client" value={recherche} onChange={e=>setRecherche(e.target.value)}/></label>}
  {liste.length?<Liste>{liste.map(c=>{const fiches=d.mesures.filter(f=>f.client_id===c.id),cmd=d.commandes.filter(o=>o.client_id===c.id),actives=cmd.filter(o=>!["livree","annulee"].includes(o.statut)).length;
   return <Ligne key={c.id} onClick={()=>aller({tab:"clients",c:c.id})} gauche={<Avatar nom={c.prenom+" "+c.nom} taille={44}/>} titre={c.prenom+" "+c.nom}
    sous={(fiches.length?"Mesures prises":"Mesures à prendre")+" · "+cmd.length+" commande"+(cmd.length>1?"s":"")}
    droite={actives?<span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary">{actives} en cours</span>:!c.user_id?<span className="rounded-full bg-white/[.06] px-2.5 py-1 text-[11px] text-muted-foreground">Sans appli</span>:undefined}/>;})}</Liste>
  :<Vide icone={<Users/>} titre={d.clients.length?"Aucun résultat":"Vos clients arrivent ici"} texte={d.clients.length?"Essayez un autre nom ou numéro.":"Partagez votre lien depuis l'accueil, ou ajoutez un client vous-même."}/>}
 </>;
}

function FicheClient({d,aid,gerant,aller,exec,refresh,mesurer,c}:Ctx&{c:Client}){
 const [panneau,setPanneau]=useState(false),[nouvelle,setNouvelle]=useState(false),[voirPassees,setVoirPassees]=useState(false);
 const fiches=d.mesures.filter(f=>f.client_id===c.id).sort((a,b)=>b.prise_le.localeCompare(a.prise_le)),derniere=fiches[0];
 const cmd=d.commandes.filter(o=>o.client_id===c.id).sort((a,b)=>b.created_at.localeCompare(a.created_at));
 const actives=cmd.filter(o=>!["livree","annulee"].includes(o.statut)),passees=cmd.filter(o=>["livree","annulee"].includes(o.statut));
 const messages=d.messages.filter(m=>m.client_id===c.id),config=d.atelier.mesures_config,lieu=d.atelier.latitude!=null&&d.atelier.longitude!=null;
 const utilisees=new Set(d.commandes.map(o=>o.fiche_mesures_id).filter((x):x is string=>!!x));
 const envoyer=(corps:string,type:"message"|"localisation"="message")=>exec({action:"message_client",atelier:aid,client:c.id,type,corps});
 async function inviterMesures(){try{await envoyer(`Bonjour ${c.prenom}, pouvez-vous passer à l'atelier pour la prise de vos mesures ?`);if(lieu)await envoyer("Voici notre localisation.","localisation");toast.success(c.user_id?"Invitation envoyée dans l'application":"Invitation enregistrée");}catch{/* exec affiche l'erreur */}}
 return <>
  <Retour onClick={()=>aller({tab:"clients"})} label="Clients"/>
  <section className="relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-[radial-gradient(130%_90%_at_0%_0%,color-mix(in_oklab,var(--primary)_22%,transparent),transparent_60%)] bg-card p-5">
   <div className="flex items-center gap-4"><Avatar nom={c.prenom+" "+c.nom} taille={64}/><div className="min-w-0"><h1 className="truncate font-display text-2xl font-bold">{c.prenom} {c.nom}</h1><p className="text-sm text-muted-foreground">{c.telephone}</p>{c.user_id?<span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/>Sur l'application</span>:<span className="mt-1 inline-block rounded-full bg-white/[.07] px-2 py-0.5 text-[11px] text-muted-foreground">Pas encore sur l'application</span>}</div></div>
   <div className="mt-4 grid grid-cols-3 gap-2">
    <a href={wa(c.telephone,"Bonjour "+c.prenom+", ")} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 rounded-2xl bg-white/[.06] py-3 text-xs font-semibold"><MessageCircle className="h-5 w-5 text-emerald-300"/>WhatsApp</a>
    <a href={"tel:"+c.telephone} className="flex flex-col items-center gap-1 rounded-2xl bg-white/[.06] py-3 text-xs font-semibold"><Phone className="h-5 w-5 text-primary"/>Appeler</a>
    <button onClick={()=>document.getElementById("messages-client")?.scrollIntoView({behavior:"smooth"})} className="relative flex flex-col items-center gap-1 rounded-2xl bg-white/[.06] py-3 text-xs font-semibold"><Send className="h-5 w-5 text-primary"/>Messages{messages.length>0&&<span className="absolute right-2 top-2 rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{messages.length}</span>}</button>
   </div>
  </section>

  {derniere?<button onClick={()=>setPanneau(true)} className="group block w-full rounded-[1.75rem] border border-white/10 bg-card p-5 text-left transition active:scale-[.99]">
    <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-primary"><Ruler className="h-6 w-6"/></span><div><p className="font-bold">Mensurations</p><p className="text-xs text-muted-foreground">{MODELES[derniere.modele]?.nom??derniere.modele} · {fdate(derniere.prise_le)} · {Object.keys(derniere.mesures).length} mesures{fiches.length>1?" · "+fiches.length+" fiches":""}</p></div></div><span className="rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">Voir</span></div>
    <div className="mt-3 flex flex-wrap gap-1.5">{Object.entries(derniere.mesures).slice(0,4).map(([k,v])=><span key={k} className="rounded-full bg-white/[.05] px-2.5 py-1 text-[11px]"><span className="text-muted-foreground">{nomMesure(k,config)}</span> <b className="tabular-nums">{v}</b></span>)}{Object.keys(derniere.mesures).length>4&&<span className="rounded-full bg-white/[.05] px-2.5 py-1 text-[11px] text-muted-foreground">+{Object.keys(derniere.mesures).length-4}</span>}</div>
   </button>
  :<section className="rounded-[1.75rem] border border-dashed border-primary/40 bg-primary/[.05] p-5 text-center"><Ruler className="mx-auto h-8 w-8 text-primary"/><p className="mt-2 font-display text-lg font-bold">Prenez les mesures pour la couture</p><p className="text-sm text-muted-foreground">Elles serviront pour toutes les commandes de {c.prenom}.</p>
    <div className="mt-4 grid gap-2 sm:grid-cols-2"><button className="btn-or py-3" onClick={()=>mesurer(c)}><Ruler className="h-4 w-4"/>Prendre les mesures</button><button className="btn-ligne py-3" onClick={()=>void inviterMesures()}><MapPin className="h-4 w-4"/>Inviter à l'atelier</button></div></section>}

  <section className="space-y-3">
   <div className="flex items-center justify-between"><h2 className="font-display text-xl font-bold">Commandes</h2>{derniere&&!nouvelle&&<button className="text-sm font-semibold text-primary" onClick={()=>setNouvelle(true)}><Plus className="inline h-4 w-4"/> Nouvelle</button>}</div>
   {nouvelle&&<NouvelleCommande d={d} aid={aid} gerant={gerant} c={c} exec={exec} fermer={()=>setNouvelle(false)}/>}
   {actives.map(o=><div key={o.id} className="space-y-4 rounded-[1.75rem] border border-white/10 bg-card p-4">
    <button className="flex w-full items-start justify-between gap-2 text-left" onClick={()=>aller({tab:"commandes",o:o.id})}><div className="min-w-0"><p className="truncate font-bold">{o.personnalisation?.titre??(MODELES[o.modele]?.nom??o.modele)}</p><p className="text-xs text-muted-foreground">{o.numero} · pour le {fdate(o.date_promise)}</p></div><span className="shrink-0 text-xs font-semibold text-primary">Détails</span></button>
    <FeuilleDeRoute o={o}/><ActionsRoute o={o} aid={aid} gerant={gerant} refresh={refresh}/>
   </div>)}
   {!cmd.length&&!nouvelle&&<p className="rounded-3xl bg-white/[.03] p-5 text-center text-sm text-muted-foreground">{derniere?"Aucune commande pour l'instant.":"Prenez d'abord les mesures pour créer une commande."}{derniere&&<button className="btn-ligne mt-3 w-full py-3" onClick={()=>setNouvelle(true)}><Plus className="h-4 w-4"/>Créer une commande</button>}</p>}
   {passees.length>0&&(voirPassees?<Liste>{passees.map(o=><LigneCommande key={o.id} d={d} o={o} aller={aller}/>)}</Liste>:<button className="w-full text-sm text-muted-foreground" onClick={()=>setVoirPassees(true)}>Voir les {passees.length} commande(s) terminée(s)</button>)}
  </section>

  <section id="messages-client" className="scroll-mt-24 space-y-3 rounded-[1.75rem] border border-white/10 bg-card p-4">
   <h2 className="font-display text-xl font-bold">Messages</h2>
   {!c.user_id&&<p className="rounded-2xl bg-white/[.04] px-3 py-2 text-xs text-muted-foreground">{c.prenom} n'a pas encore l'application : il verra vos messages dès qu'il rejoindra votre atelier. En attendant, utilisez WhatsApp.</p>}
   <Conversation messages={messages} commandes={cmd} moiAtelier nomAutre={c.prenom} onEnvoyer={t=>envoyer(t)} onLocalisation={()=>envoyer("","localisation")} localisationPossible={lieu}/>
  </section>

  {panneau&&<PanneauMesures client={c} fiches={fiches} config={config} utilisees={utilisees} onFermer={()=>setPanneau(false)} onPrendre={()=>{setPanneau(false);mesurer(c);}} onModifier={f=>{setPanneau(false);mesurer(c,{modele:f.modele,mesures:f.mesures,rapide:true});}} onSupprimer={async f=>{await exec({action:"mesure_supprimer",atelier:aid,fiche:f.id});toast.success("Fiche supprimée");}}/>}
 </>;
}

function NouvelleCommande({d,aid,gerant,c,exec,fermer}:{d:Carnet;aid:string;gerant:boolean;c:Client;exec:Ctx["exec"];fermer:()=>void}){
 const fiches=d.mesures.filter(f=>f.client_id===c.id);
 const [fiche,setFiche]=useState(fiches[0]?.id??""),[description,setDescription]=useState(""),[date,setDate]=useState(aujourdhui()),[prix,setPrix]=useState(""),[acompte,setAcompte]=useState("0"),[busy,setBusy]=useState(false);
 async function go(){setBusy(true);try{await exec({action:"commande",atelier:aid,client:c.id,fiche,date,description,prix:prix?Number(prix):null,acompte:Number(acompte)});fermer();}catch{/* déjà signalé */}finally{setBusy(false);}}
 return <Bloc titre="Nouvelle commande"><select className="field" value={fiche} onChange={e=>setFiche(e.target.value)}>{fiches.map(f=><option key={f.id} value={f.id}>{MODELES[f.modele]?.nom} · mesures du {fdate(f.prise_le)}</option>)}</select><textarea className="field" placeholder="Description de la tenue" value={description} onChange={e=>setDescription(e.target.value)}/><label className="block text-sm text-muted-foreground">Date de livraison<input className="field mt-1" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>{gerant&&<div className="grid grid-cols-2 gap-2"><label className="text-sm text-muted-foreground">Prix (FCFA)<input className="field mt-1" type="number" min={0} value={prix} onChange={e=>setPrix(e.target.value)}/></label><label className="text-sm text-muted-foreground">Acompte reçu<input className="field mt-1" type="number" min={0} value={acompte} onChange={e=>setAcompte(e.target.value)}/></label></div>}<div className="flex gap-2"><button className="btn-ligne flex-1 py-3" onClick={fermer}>Annuler</button><button className="btn-or flex-1 py-3" disabled={busy||!fiche||!date} onClick={()=>void go()}>Créer</button></div></Bloc>;
}

function Commandes({d,aller}:Ctx){
 const [g,setG]=useState("traiter"),[planning,setPlanning]=useState(false);
 const groupe=GROUPES.find(x=>x.cle===g)!,liste=useMemo(()=>d.commandes.filter(o=>groupe.statuts.includes(o.statut)).sort((a,b)=>Number(!!b.prioritaire)-Number(!!a.prioritaire)||a.date_promise.localeCompare(b.date_promise)),[d.commandes,groupe]);
 if(planning)return <><Titre action={<button className="btn-ligne px-3 py-2 text-sm" onClick={()=>setPlanning(false)}>Liste</button>}>Planning</Titre><Planning d={d} aller={aller}/></>;
 return <>
  <Titre action={<button className="btn-ligne px-3 py-2 text-sm" onClick={()=>setPlanning(true)}><CalendarDays className="h-4 w-4"/>Planning</button>}>Commandes</Titre>
  <Segments valeur={g} options={GROUPES.map(x=>({v:x.cle,l:x.titre,n:d.commandes.filter(o=>x.statuts.includes(o.statut)).length}))} onChange={setG}/>
  {liste.length?<Liste>{liste.map(o=><LigneCommande key={o.id} d={d} o={o} aller={aller}/>)}</Liste>:<Vide icone={<ClipboardList/>} titre={"Aucune commande "+groupe.titre.toLowerCase()} texte={g==="traiter"?"Les demandes envoyées par vos clients depuis l'application arrivent ici.":"Rien dans cette catégorie pour le moment."}/>}
 </>;
}

function DetailCommande({d,aid,gerant,aller,exec,refresh,mesurer,o}:Ctx&{o:Commande}){
 const c=d.clients.find(x=>x.id===o.client_id);
 const fiche=d.mesures.find(f=>f.id===o.fiche_mesures_id)??d.mesures.filter(f=>f.client_id===o.client_id).sort((a,b)=>b.prise_le.localeCompare(a.prise_le))[0];
 return <>
  <Retour onClick={()=>aller({tab:"commandes"})} label="Commandes"/>
  <div className="flex items-start justify-between gap-3"><div><p className="text-sm text-muted-foreground">Commande {o.numero} · {fdate(o.created_at)}</p><h1 className="font-display text-2xl font-bold leading-tight">{o.personnalisation?.titre??(MODELES[o.modele]?.nom??o.modele)}</h1></div><BadgeStatut statut={o.statut}/></div>
  {c&&<Liste><Ligne onClick={()=>aller({tab:"clients",c:c.id})} gauche={<Avatar nom={c.prenom+" "+c.nom} taille={44}/>} titre={c.prenom+" "+c.nom} sous={c.telephone}/></Liste>}
  {o.personnalisation&&<Bloc titre="Modèle choisi"><ChoixClient p={o.personnalisation}/>{o.personnalisation.note&&<div className="rounded-2xl bg-white/[.04] p-3 text-sm"><p className="mb-1 text-[12px] font-semibold text-muted-foreground">Instructions du client</p><p className="whitespace-pre-wrap">{o.personnalisation.note}</p></div>}</Bloc>}
  {!o.personnalisation&&o.description&&<Bloc titre="Description"><p className="text-sm">{o.description}</p></Bloc>}
  <Bloc titre="Mensurations" action={fiche&&c?<button className="text-sm font-semibold text-primary" onClick={()=>mesurer(c)}>Mettre à jour</button>:undefined}>
   {fiche?<Mensurations fiche={fiche} config={d.atelier.mesures_config}/>:<div className="space-y-3"><p className="text-sm text-muted-foreground">Les mesures de ce client n'ont pas encore été prises.</p>{c&&<div className="grid grid-cols-2 gap-2"><button className="btn-or py-3 text-sm" onClick={()=>mesurer(c)}><Ruler className="h-4 w-4"/>Prendre les mesures</button><button className="btn-ligne py-3 text-sm" onClick={()=>void exec({action:"message",atelier:aid,commande:o.id,corps:"Bonjour, merci de passer à l'atelier pour la prise de vos mesures."}).then(()=>toast.success("Message envoyé au client")).catch(()=>{})}>Inviter à passer</button></div>}</div>}
  </Bloc>
  {o.broderie_item_id&&o.statut!=="annulee"&&<Bloc titre="Fichier de broderie"><FichierBroderie itemId={o.broderie_item_id}/></Bloc>}
  <section className="space-y-4 rounded-[1.75rem] border border-white/10 bg-card p-4"><FeuilleDeRoute o={o}/><ActionsRoute o={o} aid={aid} gerant={gerant} refresh={refresh}/></section>
  <Bloc titre="Suivi"><details className="rounded-2xl bg-white/[.03] px-3 py-2 text-sm"><summary className="cursor-pointer font-semibold text-muted-foreground">Options détaillées : devis, acompte, étapes</summary><div className="mt-3"><SuiviCommande o={o} aid={aid} staff gerant={gerant} refresh={refresh}/></div></details>{o.prix_total!=null&&<p className="text-sm">Prix : <b>{fcfa(o.prix_total)}</b>{o.reste!=null&&<> · reste à payer <b>{fcfa(o.reste)}</b></>}</p>}<p className="text-sm text-muted-foreground">Livraison prévue le {new Date(o.date_promise).toLocaleDateString("fr-FR")}</p>{["finitions","prete","livree"].includes(o.statut)&&<PhotoFinie atelier={aid} commande={o.id} hasPhoto={!!o.photo_finie_path} editable refresh={refresh}/>}{o.statut==="prete"&&c&&<a className="btn-ligne w-full py-3 text-sm" href={wa(c.telephone,"Bonjour "+c.prenom+", votre commande "+o.numero+" est prête. Vous pouvez venir la récupérer.")} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4"/>Prévenir sur WhatsApp</a>}</Bloc>
  <Bloc titre="Messages"><Discussion messages={d.messages.filter(m=>m.commande_id===o.id)} moiAtelier onEnvoyer={async t=>{await exec({action:"message",atelier:aid,commande:o.id,corps:t});}}/></Bloc>
  {o.broderie_item_id&&<Link to="/catalogue" className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Store className="h-4 w-4"/>Voir le catalogue</Link>}
 </>;
}

/** Planning de production : commandes en cours regroupées par semaine de livraison promise. */
function Planning({d,aller}:{d:Carnet;aller:(n:Nav)=>void}){
 const today=aujourdhui(),lundi=(s:string)=>{const x=new Date(s+"T12:00:00Z");x.setUTCDate(x.getUTCDate()-(x.getUTCDay()+6)%7);return x.toISOString().slice(0,10);};
 const cetteSemaine=lundi(today),prochaine=(()=>{const x=new Date(cetteSemaine+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+7);return x.toISOString().slice(0,10);})();
 const actives=d.commandes.filter(o=>!["livree","annulee","nouvelle","etude","precisions","devis"].includes(o.statut)).sort((a,b)=>a.date_promise.localeCompare(b.date_promise)||Number(!!b.prioritaire)-Number(!!a.prioritaire));
 const groupes=new Map<string,Commande[]>();
 for(const o of actives){const k=o.date_promise<today&&o.statut!=="prete"?"retard":lundi(o.date_promise);groupes.set(k,[...(groupes.get(k)??[]),o]);}
 const titre=(k:string)=>k==="retard"?"En retard":k===cetteSemaine?"Cette semaine":k===prochaine?"Semaine prochaine":k<cetteSemaine?"Prêtes, à livrer":"Semaine du "+new Date(k+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"long"});
 const cles=[...groupes.keys()].sort((a,b)=>a==="retard"?-1:b==="retard"?1:a.localeCompare(b));
 if(!actives.length)return <Vide icone={<CalendarDays/>} titre="Aucune commande en production" texte="Les commandes confirmées apparaîtront ici, classées par date de livraison promise."/>;
 return <div className="space-y-5">{cles.map(k=>{const l=groupes.get(k)!;return <div key={k} className="space-y-2"><div className="flex items-baseline justify-between"><h2 className={"font-bold "+(k==="retard"?"text-rose-300":"")}>{titre(k)}</h2><span className="text-sm text-muted-foreground">{l.length} commande{l.length>1?"s":""}</span></div><Liste>{l.map(o=><LigneCommande key={o.id} d={d} o={o} aller={aller}/>)}</Liste></div>;})}</div>;
}

/** Import des anciens clients par copier-coller : une ligne par client. Aucun compte n'est rattaché. */
function ImportClients({aid,fini}:{aid:string;fini:()=>void}){
 const [texte,setTexte]=useState(""),[busy,setBusy]=useState(false);
 const lignes=texte.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{const p=l.split(/[;,\t]/).map(x=>x.trim());const noms=(p[0]??"").split(/\s+/);const sx=(p[2]??"").toLowerCase();
  const sexe:"homme"|"femme"|null=sx.startsWith("f")?"femme":sx.startsWith("h")||sx.startsWith("m")?"homme":null;const telephone=(p[1]??"").replace(/[^0-9+]/g,"");
  return {ok:noms.length>=2&&/^\+?[0-9]{7,15}$/.test(telephone)&&!!sexe,prenom:noms[0]??"",nom:noms.slice(1).join(" "),telephone,sexe:sexe??"homme",brut:l};});
 const valides=lignes.filter(l=>l.ok),rejets=lignes.filter(l=>!l.ok);
 async function go(){setBusy(true);try{const r=await agirSaaS<{importes:number}>({action:"import_clients",atelier:aid,clients:valides.slice(0,500).map(({prenom,nom,telephone,sexe})=>({prenom,nom,telephone,sexe}))});const ign=Math.min(valides.length,500)-r.importes;toast.success(r.importes+" client(s) importé(s)"+(ign?" · "+ign+" déjà présent(s)":""));fini();}catch(e){toast.error(e instanceof Error?e.message:"Import impossible");}finally{setBusy(false);}}
 return <Bloc titre="Importer vos anciens clients"><p className="text-sm text-muted-foreground">Une ligne par client : <b>Prénom Nom ; téléphone ; H ou F</b>. Vous pouvez coller une colonne copiée depuis Excel ou votre carnet. Les numéros déjà présents sont ignorés.</p>
  <textarea className="field min-h-36 font-mono text-xs" placeholder={"Aïcha Moussa ; 90 12 34 56 ; F\nIbrahim Saley ; +227 96 00 00 00 ; H"} value={texte} onChange={e=>setTexte(e.target.value)}/>
  {lignes.length>0&&<p className="text-sm">{valides.length} ligne(s) prête(s){rejets.length?<span className="text-rose-300"> · {rejets.length} à corriger</span>:null}</p>}
  {rejets.length>0&&<ul className="text-xs text-rose-300">{rejets.slice(0,5).map((r,i)=><li key={i}>{r.brut}</li>)}</ul>}
  {valides.length>500&&<p className="text-xs text-muted-foreground">Seules les 500 premières lignes seront importées ; relancez pour la suite.</p>}
  <button className="btn-or w-full py-3" disabled={busy||!valides.length} onClick={()=>void go()}>Importer {valides.length?valides.length+" client(s)":""}</button></Bloc>;
}
