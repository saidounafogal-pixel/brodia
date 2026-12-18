import {AbonnementAtelier,FinanceAtelier} from "./saas-gestion";
import {useMemo,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import QRCode from "qrcode";
import {Copy,MessageCircle,Phone,Plus,QrCode,Ruler,Search,Share2,Users,ClipboardList,Store,Sparkles,Settings} from "lucide-react";
import {Link} from "@tanstack/react-router";
import {agir,type Action} from "@/lib/atelier/functions";
import type {Carnet,Client,Commande} from "@/lib/atelier/types";
import {MODELES} from "@/lib/atelier/mesures";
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
 const [mesurer,setMesurer]=useState<Client|null>(null),monAtelier=useProfile().data?.monAtelier;
 async function exec(a:Action){try{const x=await agir<{id?:string;code?:string}>(a);await qc.invalidateQueries({queryKey:key});return x;}catch(e){toast.error(e instanceof Error?e.message:"Opération impossible");throw e;}}
 if(q.isLoading)return <Squelette/>;
 if(q.isError||!q.data)return <Vide icone={<Settings/>} titre="Atelier indisponible" texte="Vérifiez votre connexion." action={<button className="btn-or px-5 py-2.5" onClick={()=>void q.refetch()}>Réessayer</button>}/>;
 const d=q.data,gerant=d.role==="gerant",refresh=()=>void q.refetch();
 const client=nav.c?d.clients.find(c=>c.id===nav.c):undefined,commande=nav.o?d.commandes.find(o=>o.id===nav.o):undefined;
 const ctx={d,aid,gerant,aller,exec,refresh,mesurer:setMesurer};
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
  {mesurer&&<PriseMesures client={mesurer} precedentes={d.mesures.filter(f=>f.client_id===mesurer.id)} onClose={()=>setMesurer(null)} onSave={async(modele,mesures,requete)=>{await exec({action:"mesure",atelier:aid,client:mesurer.id,modele,mesures,requete});setMesurer(null);toast.success("Mesures enregistrées");}}/>}
 </div>;
}
type Ctx={d:Carnet;aid:string;gerant:boolean;aller:(n:Nav)=>void;exec:(a:Action)=>Promise<{id?:string;code?:string}>;refresh:()=>void;mesurer:(c:Client)=>void};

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
 const tuiles=[{l:"Nouvelles demandes",n:aTraiter.length,t:"commandes"},{l:"En cours",n:actives.length-aTraiter.length,t:"commandes"},{l:"Prêtes à livrer",n:d.commandes.filter(o=>o.statut==="prete").length,t:"commandes"},{l:"Clients",n:d.clients.length,t:"clients"}];
 return <>
  <div><p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})}</p><h1 className="font-display text-[28px] font-bold leading-tight">Bonjour</h1></div>
  <div className="grid grid-cols-2 gap-3">{tuiles.map(t=><button key={t.l} onClick={()=>aller({tab:t.t})} className="rounded-3xl border border-white/[.08] bg-card/60 p-4 text-left transition active:scale-[.98]"><p className="font-display text-[30px] font-bold leading-none tabular-nums">{t.n}</p><p className="mt-2 text-[13px] text-muted-foreground">{t.l}</p></button>)}</div>
  {d.commandes.some(o=>o.reste)&&<p className="rounded-2xl bg-white/[.04] px-4 py-3 text-sm">Reste à encaisser : <b>{fcfa(d.commandes.filter(o=>!["annulee"].includes(o.statut)&&o.decision==="acceptee").reduce((s,o)=>s+(o.reste??0),0))}</b></p>}
  {gerant&&<div className="grid grid-cols-2 gap-3"><button className="btn-ligne p-4" onClick={()=>aller({tab:"finance"})}>Finances</button><button className="btn-ligne p-4" onClick={()=>aller({tab:"abonnement"})}>Abonnement & visibilité</button></div>}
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

function Clients({d,aid,aller,exec}:Ctx){
 const [recherche,setRecherche]=useState(""),[ajout,setAjout]=useState(false);
 const [f,setF]=useState({prenom:"",nom:"",telephone:"",sexe:"homme" as Client["sexe"]}),[busy,setBusy]=useState(false);
 const liste=d.clients.filter(c=>(c.prenom+" "+c.nom+" "+c.telephone).toLowerCase().includes(recherche.toLowerCase()));
 async function creer(){setBusy(true);try{const x=await exec({action:"client",atelier:aid,...f});setAjout(false);setF({prenom:"",nom:"",telephone:"",sexe:"homme"});if(x.id)aller({tab:"clients",c:x.id});}catch{/* message déjà affiché */}finally{setBusy(false);}}
 return <>
  <Titre action={<button onClick={()=>setAjout(v=>!v)} className="btn-or px-4 py-2 text-sm"><Plus className="h-4 w-4"/>Ajouter</button>}>Clients <span className="text-muted-foreground">({d.clients.length})</span></Titre>
  {ajout&&<Bloc titre="Nouveau client"><div className="grid grid-cols-2 gap-2"><input className="field" placeholder="Prénom" value={f.prenom} onChange={e=>setF({...f,prenom:e.target.value})}/><input className="field" placeholder="Nom" value={f.nom} onChange={e=>setF({...f,nom:e.target.value})}/></div><input className="field" inputMode="tel" placeholder="WhatsApp, ex. +22790000000" value={f.telephone} onChange={e=>setF({...f,telephone:e.target.value})}/><Segments valeur={f.sexe} options={[{v:"homme",l:"Homme"},{v:"femme",l:"Femme"}]} onChange={v=>setF({...f,sexe:v})}/><button className="btn-or w-full py-3" disabled={busy||!f.prenom.trim()||!f.nom.trim()} onClick={()=>void creer()}>Enregistrer</button></Bloc>}
  {d.clients.length>0&&<label className="relative block"><Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input className="field !rounded-full pl-11" placeholder="Rechercher un client" value={recherche} onChange={e=>setRecherche(e.target.value)}/></label>}
  {liste.length?<Liste>{liste.map(c=>{const fiches=d.mesures.filter(f=>f.client_id===c.id),cmd=d.commandes.filter(o=>o.client_id===c.id),actives=cmd.filter(o=>!["livree","annulee"].includes(o.statut)).length;
   return <Ligne key={c.id} onClick={()=>aller({tab:"clients",c:c.id})} gauche={<Avatar nom={c.prenom+" "+c.nom} taille={44}/>} titre={c.prenom+" "+c.nom}
    sous={(fiches.length?"Mesures prises":"Mesures à prendre")+" · "+cmd.length+" commande"+(cmd.length>1?"s":"")}
    droite={actives?<span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary">{actives} en cours</span>:!c.user_id?<span className="rounded-full bg-white/[.06] px-2.5 py-1 text-[11px] text-muted-foreground">Sans appli</span>:undefined}/>;})}</Liste>
  :<Vide icone={<Users/>} titre={d.clients.length?"Aucun résultat":"Vos clients arrivent ici"} texte={d.clients.length?"Essayez un autre nom ou numéro.":"Partagez votre lien depuis l'accueil, ou ajoutez un client vous-même."}/>}
 </>;
}

function FicheClient({d,aid,gerant,aller,exec,mesurer,c}:Ctx&{c:Client}){
 const [vue,setVue]=useState<"mesures"|"commandes">("mesures"),[nouvelle,setNouvelle]=useState(false);
 const fiches=d.mesures.filter(f=>f.client_id===c.id).sort((a,b)=>b.prise_le.localeCompare(a.prise_le)),cmd=d.commandes.filter(o=>o.client_id===c.id);
 return <>
  <Retour onClick={()=>aller({tab:"clients"})} label="Clients"/>
  <div className="flex items-center gap-4"><Avatar nom={c.prenom+" "+c.nom} taille={64}/><div className="min-w-0"><h1 className="truncate font-display text-2xl font-bold">{c.prenom} {c.nom}</h1><p className="text-sm text-muted-foreground">{c.telephone}{c.user_id?" · utilise l'application":""}</p></div></div>
  <div className="grid grid-cols-3 gap-2">
   <a href={wa(c.telephone,"Bonjour "+c.prenom+", ")} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 rounded-2xl bg-white/[.05] py-3 text-xs font-semibold"><MessageCircle className="h-5 w-5 text-emerald-300"/>WhatsApp</a>
   <a href={"tel:"+c.telephone} className="flex flex-col items-center gap-1 rounded-2xl bg-white/[.05] py-3 text-xs font-semibold"><Phone className="h-5 w-5 text-primary"/>Appeler</a>
   <button onClick={()=>mesurer(c)} className="flex flex-col items-center gap-1 rounded-2xl bg-white/[.05] py-3 text-xs font-semibold"><Ruler className="h-5 w-5 text-primary"/>Mesurer</button>
  </div>
  <Segments valeur={vue} options={[{v:"mesures",l:"Mensurations"},{v:"commandes",l:"Commandes",n:cmd.length}]} onChange={setVue}/>
  {vue==="mesures"?(fiches[0]?<Bloc titre="Dernières mesures" action={<button className="text-sm font-semibold text-primary" onClick={()=>mesurer(c)}>Mettre à jour</button>}><Mensurations fiche={fiches[0]}/>{fiches.length>1&&<details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Anciennes versions ({fiches.length-1})</summary><div className="mt-3 space-y-4">{fiches.slice(1).map(f=><Mensurations key={f.id} fiche={f}/>)}</div></details>}</Bloc>
   :<Vide icone={<Ruler/>} titre="Mesures à prendre" texte="Prenez les mesures de ce client pour préparer ses commandes." action={<button className="btn-or px-5 py-2.5" onClick={()=>mesurer(c)}>Prendre les mesures</button>}/>)
  :<>{cmd.length?<Liste>{cmd.map(o=><LigneCommande key={o.id} d={d} o={o} aller={aller}/>)}</Liste>:<Vide icone={<ClipboardList/>} titre="Aucune commande" texte="Les commandes de ce client apparaîtront ici."/>}
   {fiches[0]&&(nouvelle?<NouvelleCommande d={d} aid={aid} gerant={gerant} c={c} exec={exec} fermer={()=>setNouvelle(false)}/>:<button className="btn-ligne w-full py-3" onClick={()=>setNouvelle(true)}><Plus className="h-4 w-4"/>Créer une commande pour ce client</button>)}</>}
 </>;
}

function NouvelleCommande({d,aid,gerant,c,exec,fermer}:{d:Carnet;aid:string;gerant:boolean;c:Client;exec:Ctx["exec"];fermer:()=>void}){
 const fiches=d.mesures.filter(f=>f.client_id===c.id);
 const [fiche,setFiche]=useState(fiches[0]?.id??""),[description,setDescription]=useState(""),[date,setDate]=useState(aujourdhui()),[prix,setPrix]=useState(""),[acompte,setAcompte]=useState("0"),[busy,setBusy]=useState(false);
 async function go(){setBusy(true);try{await exec({action:"commande",atelier:aid,client:c.id,fiche,date,description,prix:prix?Number(prix):null,acompte:Number(acompte)});fermer();}catch{/* déjà signalé */}finally{setBusy(false);}}
 return <Bloc titre="Nouvelle commande"><select className="field" value={fiche} onChange={e=>setFiche(e.target.value)}>{fiches.map(f=><option key={f.id} value={f.id}>{MODELES[f.modele]?.nom} · mesures du {fdate(f.prise_le)}</option>)}</select><textarea className="field" placeholder="Description de la tenue" value={description} onChange={e=>setDescription(e.target.value)}/><label className="block text-sm text-muted-foreground">Date de livraison<input className="field mt-1" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>{gerant&&<div className="grid grid-cols-2 gap-2"><label className="text-sm text-muted-foreground">Prix (FCFA)<input className="field mt-1" type="number" min={0} value={prix} onChange={e=>setPrix(e.target.value)}/></label><label className="text-sm text-muted-foreground">Acompte reçu<input className="field mt-1" type="number" min={0} value={acompte} onChange={e=>setAcompte(e.target.value)}/></label></div>}<div className="flex gap-2"><button className="btn-ligne flex-1 py-3" onClick={fermer}>Annuler</button><button className="btn-or flex-1 py-3" disabled={busy||!fiche||!date} onClick={()=>void go()}>Créer</button></div></Bloc>;
}

function Commandes({d,aller}:Ctx){
 const [g,setG]=useState("traiter");
 const groupe=GROUPES.find(x=>x.cle===g)!,liste=useMemo(()=>d.commandes.filter(o=>groupe.statuts.includes(o.statut)).sort((a,b)=>Number(!!b.prioritaire)-Number(!!a.prioritaire)||a.date_promise.localeCompare(b.date_promise)),[d.commandes,groupe]);
 return <>
  <Titre>Commandes</Titre>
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
   {fiche?<Mensurations fiche={fiche}/>:<div className="space-y-3"><p className="text-sm text-muted-foreground">Les mesures de ce client n'ont pas encore été prises.</p>{c&&<div className="grid grid-cols-2 gap-2"><button className="btn-or py-3 text-sm" onClick={()=>mesurer(c)}><Ruler className="h-4 w-4"/>Prendre les mesures</button><button className="btn-ligne py-3 text-sm" onClick={()=>void exec({action:"message",atelier:aid,commande:o.id,corps:"Bonjour, merci de passer à l'atelier pour la prise de vos mesures."}).then(()=>toast.success("Message envoyé au client")).catch(()=>{})}>Inviter à passer</button></div>}</div>}
  </Bloc>
  {o.broderie_item_id&&o.statut!=="annulee"&&<Bloc titre="Fichier de broderie"><FichierBroderie itemId={o.broderie_item_id}/></Bloc>}
  <Bloc titre="Suivi"><SuiviCommande o={o} aid={aid} staff gerant={gerant} refresh={refresh}/>{o.prix_total!=null&&<p className="text-sm">Prix : <b>{fcfa(o.prix_total)}</b>{o.reste!=null&&<> · reste à payer <b>{fcfa(o.reste)}</b></>}</p>}<p className="text-sm text-muted-foreground">Livraison prévue le {new Date(o.date_promise).toLocaleDateString("fr-FR")}</p>{["finitions","prete","livree"].includes(o.statut)&&<PhotoFinie atelier={aid} commande={o.id} hasPhoto={!!o.photo_finie_path} editable refresh={refresh}/>}{o.statut==="prete"&&c&&<a className="btn-ligne w-full py-3 text-sm" href={wa(c.telephone,"Bonjour "+c.prenom+", votre commande "+o.numero+" est prête. Vous pouvez venir la récupérer.")} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4"/>Prévenir sur WhatsApp</a>}</Bloc>
  <Bloc titre="Messages"><Discussion messages={d.messages.filter(m=>m.commande_id===o.id)} moiAtelier onEnvoyer={async t=>{await exec({action:"message",atelier:aid,commande:o.id,corps:t});}}/></Bloc>
  {o.broderie_item_id&&<Link to="/catalogue" className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Store className="h-4 w-4"/>Voir le catalogue</Link>}
 </>;
}
