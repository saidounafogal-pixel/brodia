import {useEffect,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Link} from "@tanstack/react-router";
import {toast} from "sonner";
import {Check,Flag,Download,ShoppingBag,Loader2,LayoutGrid,List,Shirt,ScanLine} from "lucide-react";
import {workflowCommande,vitrine,LIB_STATUT,SUIVANTS,STATUTS,ETAPES_CLIENT,type Statut,type Vitrine} from "@/lib/atelier/workflow";
import {useCatalogue,useAchats} from "@/lib/catalogue";
import {acheterModele} from "@/lib/catalogue.functions";
import {useProfile} from "@/lib/profile";
import {FicheTenue} from "@/components/catalogue-tenues";
import type {Commande} from "@/lib/atelier/types";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";

const fcfa=(n:number)=>n.toLocaleString("fr-FR")+" F";
export const COULEUR_STATUT:Partial<Record<Statut,string>>={nouvelle:"text-cyan-300",precisions:"text-amber-300",devis:"text-amber-300",acompte:"text-amber-300",prete:"text-emerald-300",livree:"text-emerald-400",annulee:"text-rose-300"};
const ACTION:Partial<Record<Statut,string>>={etude:"Mettre à l'étude",precisions:"Demander des précisions",devis:"Envoyer un devis",confirmee:"Confirmer la commande",acompte:"Demander un acompte",production:"Lancer la production",broderie:"Broderie en cours",couture:"Couture en cours",finitions:"Passer aux finitions",prete:"Marquer comme terminée",livree:"Marquer comme livrée",annulee:"Refuser ou annuler"};

/** Chronologie simplifiée (client) ou actions du workflow (atelier). */
export function SuiviCommande({o,aid,staff,gerant,refresh}:{o:Commande;aid:string;staff:boolean;gerant:boolean;refresh:()=>void}){
 const [vers,setVers]=useState<Statut|"">(""),[note,setNote]=useState(""),[prix,setPrix]=useState(o.prix_total?String(o.prix_total):""),[acompte,setAcompte]=useState(o.acompte_demande?String(o.acompte_demande):""),[recu,setRecu]=useState(""),[date,setDate]=useState(o.date_promise),[busy,setBusy]=useState(false);
 const statut=o.statut;
 async function go(p:Record<string,unknown>){setBusy(true);try{await workflowCommande({data:{atelier:aid,commande:o.id,...p} as never});toast.success("Commande mise à jour");setVers("");setNote("");refresh();}catch(e){toast.error(e instanceof Error?e.message:"Action impossible");}finally{setBusy(false);}}
 const actions=SUIVANTS[statut].filter(s=>gerant||!["devis","confirmee","acompte","annulee"].includes(s));
 const iClient=ETAPES_CLIENT.findIndex(e=>e.statuts.includes(statut));
 return <div className="space-y-3">
  {statut!=="annulee"&&<ol className="flex gap-1" aria-label="Chronologie de la commande">{ETAPES_CLIENT.map((e,j)=><li key={e.titre} className="flex-1"><div className={"h-1.5 rounded-full "+(j<=iClient?"bg-primary":"bg-secondary")}/><p className={"mt-1 text-center text-[9px] "+(j===iClient?"font-bold text-primary":"text-muted-foreground")}>{e.titre}</p></li>)}</ol>}
  {o.devis_note&&["precisions","devis"].includes(statut)&&<p className="rounded-xl bg-secondary p-3 text-sm"><b className="text-xs text-primary">Message de l'atelier</b><br/>{o.devis_note}</p>}
  {!staff&&statut==="devis"&&<div className="space-y-2 rounded-xl border border-amber-300/30 p-3"><p className="font-semibold">Devis : {fcfa(o.prix_total??0)}</p>{!!o.acompte_demande&&<p className="text-sm">Acompte demandé : {fcfa(o.acompte_demande)}, à régler directement à votre atelier.</p>}<p className="text-xs text-muted-foreground">Livraison prévue le {new Date(o.date_promise).toLocaleDateString("fr-FR")}. Aucun paiement en ligne.</p><div className="flex gap-2"><button className="btn-or flex-1 py-2" disabled={busy} onClick={()=>void go({vers:"confirmee"})}>Accepter le devis</button><button className="chip text-rose-300" disabled={busy} onClick={()=>void go({vers:"annulee",note:"Devis refusé par le client"})}>Refuser</button></div></div>}
  {!staff&&statut==="acompte"&&<p className="rounded-xl bg-secondary p-3 text-sm">Votre atelier attend un acompte de {fcfa(o.acompte_demande??0)} pour lancer la confection.</p>}
  {!staff&&["nouvelle","etude","precisions"].includes(statut)&&<button className="chip text-xs text-rose-300" disabled={busy} onClick={()=>void go({vers:"annulee"})}>Annuler ma demande</button>}
  {!staff&&statut==="livree"&&(o.recu_client_le?<p className="flex items-center gap-2 text-sm text-emerald-300"><Check className="h-4 w-4"/>Réception confirmée</p>:<button className="btn-or w-full py-2" disabled={busy} onClick={()=>void go({op:"reception"})}>Confirmer la réception</button>)}
  {staff&&<>{gerant&&o.broderie_item_id&&!["annulee","livree"].includes(statut)&&<BroderieCommande itemId={o.broderie_item_id}/>}
   {actions.length>0&&<div className="flex flex-wrap gap-2">{actions.map(s=><button key={s} className={(s==="annulee"?"chip text-rose-300":vers===s?"btn-or":"chip")+" px-3 py-2 text-xs"} disabled={busy} onClick={()=>setVers(vers===s?"":s)}>{ACTION[s]}</button>)}<button className={"chip px-3 py-2 text-xs "+(o.prioritaire?"!border-rose-400 !text-rose-300":"")} disabled={busy} onClick={()=>void go({op:"priorite"})}><Flag className="h-3.5 w-3.5"/>{o.prioritaire?"Prioritaire":"Priorité"}</button></div>}
   {vers&&<div className="space-y-2 rounded-xl border border-white/10 p-3">
    {(vers==="devis"||vers==="confirmee"&&gerant)&&<div className="grid grid-cols-2 gap-2"><label className="text-xs">Prix total FCFA<input className="field" type="number" min={0} value={prix} onChange={e=>setPrix(e.target.value)}/></label><label className="text-xs">Acompte demandé<input className="field" type="number" min={0} value={acompte} onChange={e=>setAcompte(e.target.value)}/></label></div>}
    {vers==="acompte"&&<label className="text-xs">Acompte demandé FCFA<input className="field" type="number" min={0} value={acompte} onChange={e=>setAcompte(e.target.value)}/></label>}
    {statut==="acompte"&&vers==="production"&&<label className="text-xs">Acompte reçu FCFA<input className="field" type="number" min={0} value={recu} onChange={e=>setRecu(e.target.value)} placeholder={String(o.acompte_demande??"")}/></label>}
    {["devis","confirmee","etude"].includes(vers)&&<label className="text-xs">Date de livraison estimée<input className="field" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>}
    {["precisions","devis","annulee"].includes(vers)&&<textarea className="field" maxLength={1000} placeholder={vers==="annulee"?"Motif (obligatoire)":vers==="precisions"?"Question au client (ex. autre tissu proposé)":"Message joint au devis (tissu, délai…)"} value={note} onChange={e=>setNote(e.target.value)}/>}
    <button className="btn-or w-full py-2" disabled={busy||(vers==="devis"&&prix==="")||(vers==="annulee"&&note.trim().length<2)} onClick={()=>void go({vers,note:note||undefined,prix:prix!==""&&["devis","confirmee"].includes(vers)?Number(prix):undefined,acompte_demande:acompte!==""&&["devis","confirmee","acompte"].includes(vers)?Number(acompte):undefined,acompte_recu:recu!==""?Number(recu):undefined,date:["devis","confirmee","etude"].includes(vers)?date:undefined})}>{busy?<Loader2 className="h-4 w-4 animate-spin"/>:null} Valider : {LIB_STATUT[vers]}</button>
   </div>}
   {(o.etapes_historique?.length??0)>0&&<details className="text-xs text-muted-foreground"><summary>Historique</summary>{o.etapes_historique!.map((h,i)=><p key={i} className="py-0.5">{new Date(h.date).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"})} · {LIB_STATUT[(h.statut??"")as Statut]??h.etape??""}{h.role?" · "+({gerant:"gérant",employe:"employé",client:"client"} as Record<string,string>)[h.role]:""}{h.note?" · "+h.note:""}</p>)}</details>}
  </>}
 </div>;
}

/** Bibliothèque de l'atelier : broderie déjà acquise ou à acquérir, achat seulement après confirmation explicite. */
function BroderieCommande({itemId}:{itemId:string}){
 const cat=useCatalogue(),achats=useAchats(true),{data:profil}=useProfile(),qc=useQueryClient(),[ouvert,setOuvert]=useState(false),[busy,setBusy]=useState(false);
 const m=cat.data?.find(x=>x.id===itemId),acquis=achats.data?.some(a=>a.item_id===itemId);
 if(!m||achats.isLoading)return null;
 async function acheter(){setBusy(true);try{const r=await acheterModele({data:{itemId}});if(!r.ok){toast.error(r.message);return;}toast.success("Broderie ajoutée à votre bibliothèque");setOuvert(false);await Promise.all([qc.invalidateQueries({queryKey:["achats"]}),qc.invalidateQueries({queryKey:["profil"]})]);}catch(e){toast.error(e instanceof Error?e.message:"Achat impossible");}finally{setBusy(false);}}
 const manque=!!profil&&!profil.admin&&profil.credits<m.price_credits;
 return <div className="flex items-center gap-3 rounded-xl border border-white/10 p-2">{m.preview_path&&<img src={m.preview_path} alt="" className="h-12 w-12 rounded-lg bg-[#101422] object-contain"/>}<div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{m.title}</p><p className={"text-[11px] "+(acquis?"text-emerald-300":"text-amber-300")}>{acquis?"Broderie déjà acquise":"Broderie à acquérir · "+m.price_credits+" crédit"+(m.price_credits>1?"s":"")}</p></div>
  {acquis?<Link to="/catalogue/$slug" params={{slug:m.slug}} className="chip px-2 py-1 text-xs"><Download className="h-3.5 w-3.5"/>DST/EXP</Link>:<button className="btn-or px-3 py-1.5 text-xs" onClick={()=>setOuvert(true)}><ShoppingBag className="h-3.5 w-3.5"/>Acquérir</button>}
  <Dialog open={ouvert} onOpenChange={setOuvert}><DialogContent className="max-w-sm rounded-3xl border-white/10 bg-[oklch(0.22_0.04_272)]"><DialogHeader><DialogTitle>Acquérir « {m.title} » ?</DialogTitle><DialogDescription>{profil?.admin?"Compte administrateur : aucun crédit débité.":`${m.price_credits} crédit${m.price_credits>1?"s":""} seront débités de votre solde (${profil?.credits??"…"}). La broderie reste dans votre bibliothèque pour vos prochaines commandes.`}</DialogDescription></DialogHeader>{manque?<Link to="/compte" className="btn-or w-full py-3">Recharger mes crédits</Link>:<button className="btn-or w-full py-3" disabled={busy} onClick={()=>void acheter()}>{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<Check className="h-4 w-4"/>} Confirmer l'achat</button>}</DialogContent></Dialog>
 </div>;
}

/** Tableau Kanban : une colonne par état, défilement horizontal. */
export function Kanban({commandes,titreClient,ouvrir,today}:{commandes:Commande[];titreClient:(id:string)=>string;ouvrir:(id:string)=>void;today:string}){
 return <div className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-3">{STATUTS.map(s=>{const rows=commandes.filter(o=>o.statut===s).sort((a,b)=>Number(b.prioritaire)-Number(a.prioritaire)||a.date_promise.localeCompare(b.date_promise));return <div key={s} className="w-56 shrink-0 rounded-2xl bg-secondary/40 p-2"><p className={"mb-2 flex justify-between px-1 text-xs font-bold "+(COULEUR_STATUT[s]??"")}><span>{LIB_STATUT[s]}</span><span>{rows.length}</span></p><div className="space-y-2">{rows.map(o=><button key={o.id} onClick={()=>ouvrir(o.id)} className={"w-full rounded-xl border bg-card p-2 text-left text-xs "+(o.prioritaire?"border-rose-400/60":"border-white/10")}><p className="font-semibold">{o.numero}</p><p className="truncate text-muted-foreground">{titreClient(o.client_id)} · {o.description||o.modele}</p><p className={o.date_promise<today&&!["prete","livree","annulee"].includes(o.statut)?"text-rose-300":"text-muted-foreground"}>{new Date(o.date_promise).toLocaleDateString("fr-FR")}{o.prioritaire?" · Prioritaire":""}</p></button>)}</div></div>;})}</div>;
}
export function ChoixVue({vue,setVue}:{vue:"liste"|"kanban";setVue:(v:"liste"|"kanban")=>void}){
 return <div className="flex gap-2">{(["liste","kanban"] as const).map(v=><button key={v} className={"chip "+(vue===v?"!border-primary !text-primary":"")} onClick={()=>setVue(v)}>{v==="liste"?<List className="h-4 w-4"/>:<LayoutGrid className="h-4 w-4"/>}{v==="liste"?"Liste":"Kanban"}</button>)}</div>;
}

/** Catalogue choisi par l'atelier, présenté selon son réglage. Jamais de crédits ni de fichier machine. */
export function CatalogueClient({aid}:{aid:string}){
 const q=useQuery({queryKey:["vitrine",aid],queryFn:async()=>JSON.parse(await vitrine({data:{action:"lire",atelier:aid}})) as Vitrine});
 const [choix,setChoix]=useState(""),[vue,setVue]=useState<"tenue"|"broderie">("tenue");
 const mode=q.data?.atelier.mode??"tenues";
 useEffect(()=>{if(mode==="broderies")setVue("broderie");if(mode==="tenues")setVue("tenue");},[mode]);
 if(q.isLoading)return <p>Chargement du catalogue…</p>;
 if(q.isError||!q.data)return <p className="card-atelier p-4">Catalogue indisponible. <button className="text-primary" onClick={()=>void q.refetch()}>Réessayer</button></p>;
 const {atelier:a,modeles}=q.data,sel=modeles.find(m=>m.id===choix);
 const bascule=mode==="les_deux"&&<div className="flex gap-2">{(["tenue","broderie"] as const).map(v=><button key={v} className={"chip "+(vue===v?"!border-primary !text-primary":"")} aria-pressed={vue===v} onClick={()=>setVue(v)}>{v==="tenue"?<Shirt className="h-4 w-4"/>:<ScanLine className="h-4 w-4"/>}{v==="tenue"?"Tenue portée":"Broderie seule"}</button>)}</div>;
 if(sel)return <div className="space-y-3">{bascule}<FicheTenue key={sel.id+vue} t={{...sel,broderie:{...sel.broderie,credits:0}}} visuel={vue} retour={()=>setChoix("")}/></div>;
 return <section className="space-y-3">{(a.description||a.horaires||a.specialites||a.adresse)&&<div className="card-atelier space-y-1 p-4 text-sm">{a.description&&<p>{a.description}</p>}{a.specialites&&<p><b>Spécialités :</b> {a.specialites}</p>}{a.horaires&&<p><b>Horaires :</b> {a.horaires}</p>}{(a.adresse||a.ville)&&<p><b>Adresse :</b> {[a.adresse,a.ville].filter(Boolean).join(", ")}</p>}</div>}
  {bascule}
  {!modeles.length?<p className="card-atelier p-5 text-center text-sm text-muted-foreground">Votre atelier prépare sa sélection de modèles.</p>:<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{modeles.map(m=>{const img=vue==="broderie"&&m.broderie.apercu?m.broderie.apercu:m.photo||m.broderie.apercu||"";return <button key={m.id} onClick={()=>setChoix(m.id)} className="overflow-hidden rounded-2xl border border-white/10 bg-card text-left"><img src={img} alt={m.titre} loading="lazy" className={"aspect-[3/4] w-full "+(vue==="broderie"?"bg-[#101422] object-contain p-2":"object-cover")}/><div className="p-2"><p className="text-sm font-semibold">{vue==="broderie"?m.broderie.titre:m.titre}</p><p className="text-xs text-primary">{fcfa(m.prix)} · confection</p></div></button>;})}</div>}
 </section>;
}

/** Vitrine et présentation du catalogue (gérant). */
export function ReglagesVitrine({aid}:{aid:string}){
 const q=useQuery({queryKey:["vitrine",aid],queryFn:async()=>JSON.parse(await vitrine({data:{action:"lire",atelier:aid}})) as Vitrine});
 const a=q.data?.atelier,[f,setF]=useState<{description:string;horaires:string;specialites:string;adresse:string;ville:string;mode:"broderies"|"tenues"|"les_deux"}|null>(null),[busy,setBusy]=useState(false),qc=useQueryClient();
 useEffect(()=>{if(a&&!f)setF({description:a.description,horaires:a.horaires,specialites:a.specialites,adresse:a.adresse??"",ville:a.ville??"",mode:a.mode});},[a,f]);
 if(!f)return null;
 async function save(){setBusy(true);try{await vitrine({data:{action:"enregistrer",atelier:aid,...f!}});await qc.invalidateQueries({queryKey:["vitrine",aid]});toast.success("Vitrine enregistrée");}catch(e){toast.error(e instanceof Error?e.message:"Enregistrement impossible");}finally{setBusy(false);}}
 const champ=(k:"description"|"horaires"|"specialites"|"adresse"|"ville",ph:string)=><input className="field" placeholder={ph} value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/>;
 return <div className="card-atelier space-y-3 p-4"><h3 className="font-display text-xl">Vitrine pour vos clients</h3><textarea className="field" maxLength={600} placeholder="Présentation de votre atelier" value={f.description} onChange={e=>setF({...f,description:e.target.value})}/>{champ("specialites","Spécialités (ex. grands boubous, bazin brodé)")}{champ("horaires","Horaires (ex. lun-sam 8h-19h)")}{champ("adresse","Adresse")}{champ("ville","Ville")}
  <fieldset><legend className="mb-2 text-sm font-semibold">Présentation du catalogue client</legend>{([["tenues","Tenues portées (mockups), recommandé"],["broderies","Broderies seules"],["les_deux","Les deux, le client bascule (tenues d'abord)"]] as const).map(([v,l])=><label key={v} className="flex items-center gap-2 py-1 text-sm"><input type="radio" name="mode" checked={f.mode===v} onChange={()=>setF({...f,mode:v})}/>{l}</label>)}<p className="text-xs text-muted-foreground">Les modèles affichés sont ceux que vous proposez dans « Mes modèles ».</p></fieldset>
  <button className="btn-or w-full py-3" disabled={busy} onClick={()=>void save()}>Enregistrer la vitrine</button>
  <details className="rounded-xl border border-white/10 p-3"><summary className="cursor-pointer text-sm font-semibold">Aperçu : ce que voient vos clients</summary><div className="mt-3"><CatalogueClient aid={aid}/></div></details></div>;
}
