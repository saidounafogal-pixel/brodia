import {GalerieModele,type Vue} from "@/components/galerie-modele";
import {agirSaaS} from "@/lib/atelier/saas";
import {CarteModele,Pastille} from "@/components/carte-modele";
import {useVitrine} from "@/components/atelier/mon-catalogue";
import type {ModeleAtelier} from "@/lib/atelier/vitrine";
import {useMemo,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {Check,ClipboardList,Loader2,MessageCircle,Ruler,Search,Shirt,ScanLine,Send,Phone,Clock,MapPin,ChevronRight} from "lucide-react";
import {agir,type Action} from "@/lib/atelier/functions";
import type {Carnet,Commande} from "@/lib/atelier/types";
import {MODELES} from "@/lib/atelier/mesures";
import {useCatalogue,type Modele} from "@/lib/catalogue";
import {useTenues} from "@/components/catalogue-tenues";
import {TISSUS,COULEURS,FILS} from "@/lib/atelier/tenues";
import {commanderModele,type MonAtelier} from "@/lib/atelier/espace";
import {useSession} from "@/hooks/use-session";
import {PhotoFinie} from "@/components/atelier/photo-finie";
import {SuiviCommande} from "@/components/atelier/workflow";
import {FeuilleDeRoute,phase} from "@/components/atelier/feuille-route";
import {Conversation} from "@/components/atelier/conversation";
import {CarteAtelier} from "@/components/atelier/carte-atelier";
import {LogoAtelier} from "@/components/atelier/marque";
import {BadgeStatut,Bloc,ChoixClient,Discussion,Ligne,Liste,Mensurations,Retour,Segments,Titre,Vide,fcfa,fdate,wa} from "@/components/atelier/ui";
import type {Nav} from "@/components/atelier/espace-atelier";

export function EspaceClient({atelier,nav,aller}:{atelier:MonAtelier;nav:Nav&{m?:string|undefined};aller:(n:Nav&{m?:string|undefined})=>void}){
 const session=useSession(),qc=useQueryClient(),key=["carnet",session?.user.id,atelier.id];
 const q=useQuery({queryKey:key,queryFn:()=>agir<Carnet>({action:"ouvrir",atelier:atelier.id}),refetchInterval:20000});
 async function exec(a:Action){try{await agir(a);await qc.invalidateQueries({queryKey:key});}catch(e){toast.error(e instanceof Error?e.message:"Opération impossible");throw e;}}
 const d=q.data;
 return <div className="mx-auto max-w-2xl space-y-5 pb-4">
  {nav.tab==="commandes"?(d?<MesCommandes d={d} atelier={atelier} nav={nav} aller={aller} exec={exec} refresh={()=>void q.refetch()}/>:<Chargement/>)
  :nav.tab==="mesures"?(d?<MesMesures d={d} atelier={atelier}/>:<Chargement/>)
  :nav.tab==="atelier"?(d?<MonAtelierClient d={d} atelier={atelier} exec={exec} aller={aller}/>:<Chargement/>)
  :<Catalogue atelier={atelier} d={d} m={nav.m} aller={aller} apresCommande={()=>{void q.refetch();aller({tab:"commandes"});}}/>}
  <p className="pt-2 text-center text-[11px] text-muted-foreground">{atelier.nom} · propulsé par BrodIA</p>
 </div>;
}
function Chargement(){return <div className="space-y-3">{[0,1,2].map(i=><div key={i} className="h-24 animate-pulse rounded-3xl bg-white/[.04]"/>)}</div>;}

type Carte={m:Modele;tenue?:string|undefined};
/** Aperçu du catalogue client pour le gérant (commande désactivée). */
export function ApercuClient({atelier,m,aller}:{atelier:MonAtelier;m?:string|undefined;aller:(n:Nav&{m?:string|undefined})=>void}){
 return <><div className="rounded-2xl bg-primary/12 px-4 py-3 text-sm text-primary">Aperçu : voici ce que voient vos clients. Les commandes sont désactivées ici.</div><Catalogue atelier={atelier} m={m} aller={n=>aller({...n,tab:"apercu"})} apresCommande={()=>{}} apercu/></>;
}
function Catalogue({atelier,d,m,aller,apresCommande,apercu=false}:{atelier:MonAtelier;d?:Carnet|undefined;m?:string|undefined;aller:(n:Nav&{m?:string|undefined})=>void;apresCommande:()=>void;apercu?:boolean}){
 const cat=useCatalogue(),tenues=useTenues(),vit=useVitrine(atelier.id);
 const [recherche,setRecherche]=useState(""),[vue,setVue]=useState<"tenue"|"broderie">(atelier.mode==="broderies"?"broderie":"tenue");
 const cartes=useMemo<Carte[]>(()=>{const photo=new Map((tenues.data??[]).map(t=>[t.broderie.id,t.photo] as const));
  const masques=new Set(vit.data?.masques??[]);
  const toutes=(cat.data??[]).filter(x=>!masques.has(x.id)).map(x=>({m:x,tenue:photo.get(x.id)}));
  // Les modèles avec une tenue portée passent en premier quand l'atelier montre les tenues.
  return atelier.mode==="broderies"?toutes:[...toutes.filter(c=>c.tenue),...toutes.filter(c=>!c.tenue)];},[cat.data,tenues.data,atelier.mode,vit.data]);
 const miens=useMemo(()=>(vit.data?.modeles??[]).filter(x=>x.actif),[vit.data]);
 const mien=m?miens.find(x=>x.id===m):undefined;
 const choix=m?cartes.find(c=>c.m.id===m):undefined;
 if(mien)return <FicheModeleAtelier modele={mien} atelier={atelier} d={d} aller={aller} retour={()=>aller({tab:"catalogue"})} apresCommande={apresCommande} apercu={apercu}/>;
 if(choix)return <FicheModele carte={choix} atelier={atelier} d={d} aller={aller} vueInitiale={vue} retour={()=>aller({tab:"catalogue"})} apresCommande={apresCommande} apercu={apercu}/>;
 const liste=cartes.filter(c=>(c.m.title+" "+(c.m.tags??[]).join(" ")).toLowerCase().includes(recherche.toLowerCase()));
 const miensFiltres=miens.filter(x=>(x.titre+" "+x.description).toLowerCase().includes(recherche.toLowerCase()));
 const image=(c:Carte)=>vue==="tenue"&&c.tenue?c.tenue:c.m.preview_path??"";
 return <>
  <div className="flex items-center gap-3"><LogoAtelier nom={atelier.nom} logo={atelier.logo} couleur={atelier.couleur} taille={48}/><div><p className="text-sm text-muted-foreground">Bienvenue chez</p><h1 className="font-display text-2xl font-bold leading-tight">{atelier.nom}</h1></div></div>
  <p className="text-[15px] text-muted-foreground">Choisissez un modèle, indiquez vos couleurs et envoyez votre commande à votre atelier.</p>
  <label className="relative block"><Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input className="field !rounded-full pl-11" placeholder="Rechercher un modèle" value={recherche} onChange={e=>setRecherche(e.target.value)}/></label>
  {atelier.mode==="les_deux"&&<Segments valeur={vue} options={[{v:"tenue",l:"Tenues portées"},{v:"broderie",l:"Broderies"}]} onChange={setVue}/>}
  {cat.isLoading||vit.isLoading?<Chargement/>:<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{miensFiltres.map(x=><button key={x.id} onClick={()=>aller({tab:"catalogue",m:x.id})} className="group block text-left transition active:scale-[.98]"><CarteModele titre={x.titre} tenue={x.photos[0]} haut={<Pastille>{atelier.nom.length>18?"Création maison":atelier.nom}</Pastille>}/></button>)}{liste.map(c=><button key={c.m.id} onClick={()=>aller({tab:"catalogue",m:c.m.id})} className="group block text-left transition active:scale-[.98]"><CarteModele titre={c.m.title} tenue={vue==="tenue"?c.tenue:undefined} broderie={c.m.preview_path}/></button>)}</div>}
 </>;
}

function FicheModele({carte,atelier,d,aller,vueInitiale,retour,apresCommande,apercu}:{carte:Carte;atelier:MonAtelier;d?:Carnet|undefined;aller:(n:Nav&{m?:string|undefined})=>void;vueInitiale:"tenue"|"broderie";retour:()=>void;apresCommande:()=>void;apercu:boolean}){
 const {m,tenue}=carte,qc=useQueryClient();
 const [tissu,setTissu]=useState<string>(TISSUS[0]),[couleur,setCouleur]=useState<string>(COULEURS[0].hex),[fil,setFil]=useState<string>((m.threads?.[0] as string|undefined)?.toLowerCase()??FILS[0].hex),[note,setNote]=useState("");
 const [requete]=useState(()=>crypto.randomUUID()),[busy,setBusy]=useState(false),[envoye,setEnvoye]=useState("");
 const fils=[...new Set([...(m.threads??[]).map(x=>String(x).toLowerCase()),...FILS.map(f=>f.hex)])].slice(0,7);
 async function commander(){setBusy(true);try{const r=JSON.parse(await commanderModele({data:{modele:m.id,atelier:atelier.id,requete,tissu,couleur,fil:/^#[0-9a-f]{6}$/i.test(fil)?fil:FILS[0].hex,note}})) as {numero:string};setEnvoye(r.numero);void qc.invalidateQueries({queryKey:["carnet"]});}catch(e){toast.error(e instanceof Error?e.message:"Commande impossible");}finally{setBusy(false);}}
 const sansMesures=!!d&&d.mesures.length===0;
 if(envoye)return <CommandeEnvoyee numero={envoye} atelier={atelier} d={d} aller={aller} retour={retour} apresCommande={apresCommande}/>;
 const tenueVue:Vue[]=tenue?[{src:tenue,label:"Tenue portée",couvrir:true}]:[],brodVue:Vue[]=m.preview_path?[{src:m.preview_path,label:"Broderie seule",couvrir:false}]:[];
 const vues=vueInitiale==="tenue"?[...tenueVue,...brodVue]:[...brodVue,...tenueVue];
 return <>
  <Retour onClick={retour} label="Modèles"/>
  <GalerieModele vues={vues}/>
  <div><h1 className="font-display text-[26px] font-bold leading-tight">{m.title}</h1>{m.description&&<p className="mt-1 text-[15px] text-muted-foreground">{m.description}</p>}</div>
  <Bloc titre="Votre tenue">
   <div className="space-y-2"><p className="text-sm font-semibold">Tissu</p><div className="flex flex-wrap gap-2">{TISSUS.map(t=><button key={t} onClick={()=>setTissu(t)} aria-pressed={tissu===t} className={"rounded-full px-3.5 py-2 text-[13px] font-semibold transition "+(tissu===t?"bg-primary text-primary-foreground":"bg-white/[.05] text-muted-foreground")}>{t}</button>)}</div></div>
   <Pastilles titre="Couleur du tissu" valeur={couleur} options={COULEURS.map(c=>({hex:c.hex,nom:c.nom}))} onChange={setCouleur}/>
   <Pastilles titre="Couleur de la broderie" valeur={fil} options={fils.map((h,i)=>({hex:h,nom:FILS.find(f=>f.hex===h)?.nom??(i<(m.threads?.length??0)?"Couleur d'origine":h)}))} onChange={setFil}/>
   <div className="space-y-2"><p className="text-sm font-semibold">Message pour votre couturier</p><textarea className="field" maxLength={1000} rows={3} placeholder="Ex. manches un peu plus longues, livraison avant vendredi" value={note} onChange={e=>setNote(e.target.value)}/></div>
  </Bloc>
  <Bloc titre="Envoyée à votre atelier"><div className="flex items-center gap-3"><LogoAtelier nom={atelier.nom} logo={atelier.logo} taille={44}/><div className="min-w-0 flex-1"><p className="font-semibold">{atelier.nom}</p><p className="text-xs text-muted-foreground">Votre commande arrive directement chez votre couturier, avec la photo du modèle.</p></div></div>{!apercu&&<button className="btn-ligne w-full py-2.5 text-sm" onClick={()=>aller({tab:"atelier"})}><MessageCircle className="h-4 w-4"/>Écrire à l'atelier</button>}</Bloc>
  {sansMesures&&!apercu&&<AvisMesures atelier={atelier} aller={aller} lieu={d?.atelier.latitude!=null}/>}
  <button className="btn-or w-full py-4 text-base" disabled={busy||apercu} onClick={()=>void commander()}>{busy?<Loader2 className="h-5 w-5 animate-spin"/>:<Send className="h-5 w-5"/>} Envoyer ma commande</button>
  <p className="text-center text-xs text-muted-foreground">Le prix et la date vous seront proposés par {atelier.nom}. Aucun paiement dans l'application.</p>
 </>;
}
function CommandeEnvoyee({numero,atelier,d,aller,retour,apresCommande}:{numero:string;atelier:MonAtelier;d?:Carnet|undefined;aller:(n:Nav&{m?:string|undefined})=>void;retour:()=>void;apresCommande:()=>void}){
 const sansMesures=!!d&&d.mesures.length===0;
 return <div className="space-y-5 py-6"><div className="text-center"><div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_40px_-6px_var(--primary)]"><Check className="h-10 w-10"/></div><h1 className="mt-4 font-display text-2xl font-bold">Commande envoyée</h1><p className="mt-1 text-muted-foreground">{atelier.nom} a bien reçu votre commande {numero}.</p></div>
  <ol className="space-y-2 rounded-3xl border border-white/10 bg-card p-4 text-sm">{[[true,"Commande envoyée à "+atelier.nom],...(sansMesures?[[false,"Passez à l'atelier pour la prise de vos mesures"]]:[]),[false,atelier.nom+" vous propose un prix et une date"],[false,"Confection, puis vous êtes prévenu quand c'est prêt"]].map(([ok,t],i)=><li key={i} className="flex items-center gap-3"><span className={"grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold "+(ok?"bg-primary text-primary-foreground":"bg-white/[.06] text-muted-foreground")}>{ok?<Check className="h-4 w-4"/>:i+1}</span><span className={ok?"font-semibold":""}>{t as string}</span></li>)}</ol>
  {sansMesures&&<AvisMesures atelier={atelier} aller={aller} lieu={d?.atelier.latitude!=null} apres/>}
  <button className="btn-or w-full py-3.5" onClick={apresCommande}>Suivre ma commande</button><button className="btn-ligne w-full py-3" onClick={retour}>Voir d'autres modèles</button></div>;
}

/** Modèle ajouté par l'atelier lui-même (photos, sans fichier de broderie). */
function FicheModeleAtelier({modele,atelier,d,aller,retour,apresCommande,apercu}:{modele:ModeleAtelier;atelier:MonAtelier;d?:Carnet|undefined;aller:(n:Nav&{m?:string|undefined})=>void;retour:()=>void;apresCommande:()=>void;apercu:boolean}){
 const qc=useQueryClient();
 const [tissu,setTissu]=useState<string>(TISSUS[0]),[couleur,setCouleur]=useState<string>(COULEURS[0].hex),[note,setNote]=useState("");
 const [requete]=useState(()=>crypto.randomUUID()),[busy,setBusy]=useState(false),[envoye,setEnvoye]=useState("");
 async function commander(){setBusy(true);try{const r=JSON.parse(await commanderModele({data:{modele_atelier:modele.id,atelier:atelier.id,requete,tissu,couleur,fil:"",note}})) as {numero:string};setEnvoye(r.numero);void qc.invalidateQueries({queryKey:["carnet"]});}catch(e){toast.error(e instanceof Error?e.message:"Commande impossible");}finally{setBusy(false);}}
 const sansMesures=!!d&&d.mesures.length===0;
 if(envoye)return <CommandeEnvoyee numero={envoye} atelier={atelier} d={d} aller={aller} retour={retour} apresCommande={apresCommande}/>;
 return <>
  <Retour onClick={retour} label="Modèles"/>
  <GalerieModele vues={modele.photos.map((src,i)=>({src,label:i===0?modele.titre:"Photo "+(i+1),couvrir:true}))}/>
  <div><p className="text-xs font-bold uppercase tracking-[.14em] text-primary">Création {atelier.nom}</p><h1 className="font-display text-[26px] font-bold leading-tight">{modele.titre}</h1>{modele.description&&<p className="mt-1 whitespace-pre-line text-[15px] text-muted-foreground">{modele.description}</p>}</div>
  <Bloc titre="Votre tenue">
   <div className="space-y-2"><p className="text-sm font-semibold">Tissu</p><div className="flex flex-wrap gap-2">{TISSUS.map(t=><button key={t} onClick={()=>setTissu(t)} aria-pressed={tissu===t} className={"rounded-full px-3.5 py-2 text-[13px] font-semibold transition "+(tissu===t?"bg-primary text-primary-foreground":"bg-white/[.05] text-muted-foreground")}>{t}</button>)}</div></div>
   <Pastilles titre="Couleur du tissu" valeur={couleur} options={COULEURS.map(c=>({hex:c.hex,nom:c.nom}))} onChange={setCouleur}/>
   <div className="space-y-2"><p className="text-sm font-semibold">Message pour votre couturier</p><textarea className="field" maxLength={1000} rows={3} placeholder="Ex. couleur de broderie souhaitée, manches plus longues, livraison avant vendredi" value={note} onChange={e=>setNote(e.target.value)}/></div>
  </Bloc>
  {sansMesures&&!apercu&&<AvisMesures atelier={atelier} aller={aller} lieu={d?.atelier.latitude!=null}/>}
  <button className="btn-or w-full py-4 text-base" disabled={busy||apercu} onClick={()=>void commander()}>{busy?<Loader2 className="h-5 w-5 animate-spin"/>:<Send className="h-5 w-5"/>} Envoyer ma commande</button>
  <p className="text-center text-xs text-muted-foreground">Le prix et la date vous seront proposés par {atelier.nom}. Aucun paiement dans l'application.</p>
 </>;
}

/** Le client n'a pas encore de mesures dans cet atelier : on l'invite à passer, avec l'itinéraire. */
function AvisMesures({atelier,aller,lieu,apres=false}:{atelier:MonAtelier;aller:(n:Nav&{m?:string|undefined})=>void;lieu:boolean;apres?:boolean}){
 return <div className="space-y-3 rounded-3xl border border-amber-300/25 bg-amber-300/[.06] p-4"><div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-amber-300/15 text-amber-200"><Ruler className="h-5 w-5"/></span><div><p className="font-semibold">{atelier.nom} n'a pas encore vos mesures</p><p className="text-sm text-muted-foreground">{apres?"Passez à l'atelier pour qu'on prenne vos mesures : la confection pourra ensuite commencer.":"Vous pouvez envoyer votre commande maintenant. Passez ensuite à l'atelier pour qu'on prenne vos mesures."}</p></div></div><button className="btn-ligne w-full py-3 text-sm" onClick={()=>aller({tab:"atelier"})}>{lieu?<><MapPin className="h-4 w-4 text-primary"/>Localiser l'atelier</>:<><MessageCircle className="h-4 w-4 text-primary"/>Contacter l'atelier</>}</button></div>;
}
function Pastilles({titre,valeur,options,onChange}:{titre:string;valeur:string;options:{hex:string;nom:string}[];onChange:(h:string)=>void}){
 const choisi=options.find(o=>o.hex===valeur);
 return <div className="space-y-2"><p className="text-sm font-semibold">{titre} <span className="font-normal text-muted-foreground">· {choisi?.nom}</span></p><div className="flex flex-wrap gap-2.5">{options.map(o=><button key={o.hex} aria-label={o.nom} aria-pressed={valeur===o.hex} onClick={()=>onChange(o.hex)} className="grid h-10 w-10 place-items-center rounded-full ring-1 ring-white/20 transition" style={{background:o.hex,boxShadow:valeur===o.hex?"0 0 0 3px var(--background), 0 0 0 5px var(--primary)":undefined}}>{valeur===o.hex&&<Check className={"h-4 w-4 "+(parseInt(o.hex.slice(1),16)>0x999999?"text-black":"text-white")}/>}</button>)}</div></div>;
}

function MesCommandes({d,atelier,nav,aller,exec,refresh}:{d:Carnet;atelier:MonAtelier;nav:Nav;aller:(n:Nav&{m?:string|undefined})=>void;exec:(a:Action)=>Promise<void>;refresh:()=>void}){
 const o=nav.o?d.commandes.find(x=>x.id===nav.o):undefined;
 if(o)return <DetailClient d={d} o={o} atelier={atelier} aller={aller} retour={()=>aller({tab:"commandes"})} exec={exec} refresh={refresh}/>;
 const liste=[...d.commandes].sort((a,b)=>b.created_at.localeCompare(a.created_at));
 return <>
  <Titre>Mes commandes</Titre>
  {liste.length?<Liste>{liste.map(x=><Ligne key={x.id} onClick={()=>aller({tab:"commandes",o:x.id})} gauche={x.personnalisation?.photo?<img src={x.personnalisation.photo} alt="" className="h-12 w-12 shrink-0 rounded-2xl object-cover"/>:<span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/12 text-primary"><Shirt className="h-5 w-5"/></span>} titre={x.personnalisation?.titre??(MODELES[x.modele]?.nom??x.modele)} sous={x.numero+" · "+fdate(x.created_at)} droite={<BadgeStatut statut={x.statut}/>}/>)}</Liste>
  :<Vide icone={<ClipboardList/>} titre="Pas encore de commande" texte="Choisissez un modèle dans le catalogue pour passer votre première commande." action={<button className="btn-or px-5 py-2.5" onClick={()=>aller({tab:"catalogue"})}>Voir les modèles</button>}/>}
  {liste.filter(x=>phase(x.statut)!=="annulee"&&x.statut!=="livree").slice(0,3).map(x=><button key={"r"+x.id} onClick={()=>aller({tab:"commandes",o:x.id})} className="block w-full space-y-3 rounded-[1.75rem] border border-white/10 bg-card p-4 text-left"><p className="text-sm font-semibold">{x.personnalisation?.titre??(MODELES[x.modele]?.nom??x.modele)} <span className="font-normal text-muted-foreground">· {x.numero}</span></p><FeuilleDeRoute o={x} compact/></button>)}
  {atelier.whatsapp&&<a href={wa(atelier.whatsapp,"Bonjour "+atelier.nom+", ")} target="_blank" rel="noreferrer" className="btn-ligne w-full py-3"><MessageCircle className="h-4 w-4"/>Écrire à l'atelier sur WhatsApp</a>}
 </>;
}

function DetailClient({d,o,atelier,aller,retour,exec,refresh}:{d:Carnet;o:Commande;atelier:MonAtelier;aller:(n:Nav&{m?:string|undefined})=>void;retour:()=>void;exec:(a:Action)=>Promise<void>;refresh:()=>void}){
 const proche=!["prete","livree","annulee"].includes(o.statut)&&o.date_promise<=new Date(Date.now()+86400000).toLocaleDateString("en-CA",{timeZone:"Africa/Niamey"});
 return <>
  <Retour onClick={retour} label="Mes commandes"/>
  <div className="flex items-start justify-between gap-3"><div><p className="text-sm text-muted-foreground">Commande {o.numero}</p><h1 className="font-display text-2xl font-bold leading-tight">{o.personnalisation?.titre??(MODELES[o.modele]?.nom??o.modele)}</h1></div><BadgeStatut statut={o.statut}/></div>
  <Bloc titre="Avancement"><FeuilleDeRoute o={o}/>{["nouvelle","etude","precisions","devis"].includes(o.statut)&&<SuiviCommande o={o} aid={atelier.id} staff={false} gerant={false} refresh={refresh}/>}{o.prix_total!=null&&o.statut!=="devis"&&<p className="text-sm">Prix : <b>{fcfa(o.prix_total)}</b>{o.reste!=null&&<> · reste à payer <b>{fcfa(o.reste)}</b></>}</p>}{!["nouvelle","etude","precisions","annulee"].includes(o.statut)&&<p className="text-sm text-muted-foreground">Livraison prévue le {new Date(o.date_promise).toLocaleDateString("fr-FR")}</p>}{o.statut==="annulee"&&o.motif_refus&&<p className="text-sm text-rose-300">{o.motif_refus}</p>}</Bloc>
  {d.mesures.length===0&&!["livree","annulee"].includes(o.statut)&&<AvisMesures atelier={atelier} aller={aller} lieu={d?.atelier.latitude!=null} apres/>}
  {o.statut==="livree"&&<AvisCommande commande={o.id}/>}
  {o.photo_finie_path&&<Bloc titre="Votre tenue terminée"><PhotoFinie atelier={atelier.id} commande={o.id} hasPhoto editable={false} refresh={refresh}/></Bloc>}
  {o.personnalisation&&<Bloc titre="Votre choix"><ChoixClient p={o.personnalisation}/></Bloc>}
  <Bloc titre={"Discussion avec "+atelier.nom}><Discussion messages={d.messages.filter(m=>m.commande_id===o.id)} moiAtelier={false} onEnvoyer={t=>exec({action:"message",atelier:atelier.id,commande:o.id,corps:t})}/>{proche&&<button className="btn-ligne w-full py-2.5 text-sm" onClick={()=>void exec({action:"relance",atelier:atelier.id,commande:o.id,corps:"Pourriez-vous me donner des nouvelles de ma commande ?"}).then(()=>toast.success("Relance envoyée")).catch(()=>{})}>Demander des nouvelles</button>}</Bloc>
 </>;
}

function MesMesures({d,atelier}:{d:Carnet;atelier:MonAtelier}){
 const fiches=[...d.mesures].sort((a,b)=>b.prise_le.localeCompare(a.prise_le));
 return <>
  <Titre>Mes mesures</Titre>
  {fiches[0]?<><Bloc titre="Mesures actuelles"><Mensurations fiche={fiches[0]}/></Bloc>{fiches.length>1&&<details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Anciennes mesures ({fiches.length-1})</summary><div className="mt-3 space-y-3">{fiches.slice(1).map(f=><Bloc key={f.id}><Mensurations fiche={f}/></Bloc>)}</div></details>}</>
  :<Vide icone={<Ruler/>} titre="Mesures à prendre" texte={`${atelier.nom} prendra vos mesures lors de votre prochain passage. Elles serviront ensuite pour toutes vos commandes.`}/>}
  <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ScanLine className="h-3.5 w-3.5"/>Seul votre atelier peut modifier vos mesures.</p>
 </>;
}

function AvisCommande({commande}:{commande:string}){const [note,setNote]=useState(5),[commentaire,setCommentaire]=useState(""),[busy,setBusy]=useState(false),[fini,setFini]=useState(false);return <Bloc titre="Votre avis">{fini?<p>Merci pour votre retour.</p>:<form className="space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await agirSaaS({action:"avis",commande,note,commentaire});setFini(true);}catch{toast.error("Avis non enregistré.");}finally{setBusy(false);}}}><label className="block text-sm">Note<select className="field" value={note} onChange={e=>setNote(Number(e.target.value))}>{[5,4,3,2,1].map(x=><option key={x} value={x}>{x}/5</option>)}</select></label><textarea className="field" maxLength={500} value={commentaire} onChange={e=>setCommentaire(e.target.value)} placeholder="Commentaire facultatif"/><button disabled={busy} className="btn-or w-full py-3">Envoyer mon avis</button></form>}</Bloc>}

/** Profil de l'atelier pour le client : contact, carte et itinéraire, messagerie, mesures. */
function MonAtelierClient({d,atelier,exec,aller}:{d:Carnet;atelier:MonAtelier;exec:(a:Action)=>Promise<void>;aller:(n:Nav&{m?:string|undefined})=>void}){
 const moi=d.clients[0],a=d.atelier,lieu=a.latitude!=null&&a.longitude!=null;
 const derniere=[...d.mesures].sort((x,y)=>y.prise_le.localeCompare(x.prise_le))[0];
 return <>
  <section className="overflow-hidden rounded-[1.75rem] border border-white/10 bg-card">
   <div className="bg-[radial-gradient(120%_100%_at_50%_0%,color-mix(in_oklab,var(--primary)_30%,transparent),transparent_70%)] px-5 pb-5 pt-6 text-center">
    <div className="mx-auto w-fit"><LogoAtelier logo={atelier.logo} nom={atelier.nom} taille={76}/></div>
    <h1 className="mt-3 font-display text-2xl font-bold">{atelier.nom}</h1>
    {(a.adresse||a.ville)&&<p className="mt-1 flex items-center justify-center gap-1 text-sm text-muted-foreground"><MapPin className="h-3.5 w-3.5"/>{[a.adresse,a.ville].filter(Boolean).join(", ")}</p>}
    {a.horaires&&<p className="mt-0.5 flex items-center justify-center gap-1 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5"/>{a.horaires}</p>}
   </div>
   {atelier.whatsapp&&<div className="grid grid-cols-2 gap-2 px-4 pb-4"><a href={wa(atelier.whatsapp,"Bonjour "+atelier.nom+", ")} target="_blank" rel="noreferrer" className="btn-ligne py-3 text-sm"><MessageCircle className="h-4 w-4 text-emerald-300"/>WhatsApp</a><a href={"tel:"+atelier.whatsapp} className="btn-ligne py-3 text-sm"><Phone className="h-4 w-4"/>Appeler</a></div>}
  </section>
  {lieu&&<section className="space-y-2"><h2 className="font-display text-xl font-bold">Venir à l'atelier</h2><CarteAtelier lat={a.latitude!} lng={a.longitude!} nom={atelier.nom} adresse={a.adresse??null} hauteur={240}/></section>}
  <button onClick={()=>aller({tab:"mesures"})} className="flex w-full items-center justify-between gap-3 rounded-[1.75rem] border border-white/10 bg-card p-4 text-left"><span className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/15 text-primary"><Ruler className="h-5 w-5"/></span><span><b className="block">Mes mesures</b><span className="text-xs text-muted-foreground">{derniere?Object.keys(derniere.mesures).length+" mesures · "+fdate(derniere.prise_le):"À prendre lors de votre passage"}</span></span></span><ChevronRight className="h-5 w-5 text-muted-foreground"/></button>
  {moi&&<section className="space-y-3 rounded-[1.75rem] border border-white/10 bg-card p-4"><h2 className="font-display text-xl font-bold">Messages</h2><Conversation messages={d.messages.filter(m=>m.client_id===moi.id)} commandes={d.commandes} moiAtelier={false} nomAutre={atelier.nom} onEnvoyer={t=>exec({action:"message_client",atelier:atelier.id,client:moi.id,type:"message",corps:t})}/></section>}
 </>;
}
