import {useMemo,useState} from "react";
import {FileDown,Printer,ReceiptText,MessageCircle,Undo2} from "lucide-react";
import {CATEGORIES,LIB_CATEGORIE} from "@/lib/atelier/saas";
import {useGestion,Etat} from "./saas-gestion";
import {Segments,wa} from "./ui";

const argent=(n:number)=>Math.round(n).toLocaleString("fr-FR")+" FCFA";
const jour=(d:Date)=>d.toLocaleDateString("en-CA",{timeZone:"Africa/Niamey"});
const fr=(s:string)=>new Date(s+(s.length===10?"T12:00:00":"")).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});
const MODES={especes:"Espèces",mobile:"Mobile Money",virement:"Virement",autre:"Autre"} as const;
const TYPES={recette:"Autre recette",depense:"Dépense",encaissement:"Paiement client",remboursement:"Remboursement"} as const;
const AVANT_CONFIRMATION=["annulee","nouvelle","etude","precisions","devis"];
const entree=(t:string)=>t==="recette"||t==="encaissement";
const echap=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));

type Operation={id:string;type:keyof typeof TYPES;montant:number;libelle:string;mode:keyof typeof MODES;date_operation:string;cree_le:string;categorie:typeof CATEGORIES[number]|null;annulee:boolean;motif_annulation:string|null;commande_id:string|null;numero:string|null};
type CommandeF={id:string;numero:string;prix_total:number;acompte:number;reste:number|null;statut:string;cree_le:string;client:string;client_id:string;telephone:string;couts:number};
type Finance={operations:Operation[];reste:number;commandes:CommandeF[];atelier:{nom:string;telephone:string;adresse:string;ville:string}};
type Periode="jour"|"semaine"|"mois";

/** Bornes [debut, fin] incluses, au format AAAA-MM-JJ, heure de Niamey. */
function bornes(p:Periode,ref:string):[string,string]{
 const d=new Date(ref+"T12:00:00Z");
 if(p==="jour")return [ref,ref];
 if(p==="semaine"){const k=(d.getUTCDay()+6)%7;const a=new Date(d);a.setUTCDate(d.getUTCDate()-k);const b=new Date(a);b.setUTCDate(a.getUTCDate()+6);return [a.toISOString().slice(0,10),b.toISOString().slice(0,10)];}
 const a=ref.slice(0,8)+"01",b=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0));return [a,b.toISOString().slice(0,10)];
}

/** Impression via un cadre invisible : reçu ou rapport, enregistrable en PDF depuis le téléphone. */
function imprimer(titre:string,corps:string){
 const f=document.createElement("iframe");f.style.cssText="position:fixed;width:0;height:0;border:0;right:0;bottom:0";document.body.appendChild(f);
 const doc=f.contentDocument!;doc.open();doc.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${echap(titre)}</title><style>body{font-family:system-ui,sans-serif;color:#111;padding:24px;max-width:720px;margin:auto}h1{font-size:20px;margin:0}h2{font-size:15px;margin:22px 0 8px}table{width:100%;border-collapse:collapse;font-size:13px}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left}td.n,th.n{text-align:right}.m{color:#666;font-size:12px}.total{font-size:18px;font-weight:700}.barre{text-decoration:line-through;color:#999}</style></head><body>${corps}<p class="m" style="margin-top:28px">Document généré avec BrodIA le ${new Date().toLocaleString("fr-FR")}.</p></body></html>`);doc.close();
 setTimeout(()=>{f.contentWindow?.focus();f.contentWindow?.print();setTimeout(()=>f.remove(),60000);},300);
}

export function FinanceAtelier({aid}:{aid:string}){
 const g=useGestion<Finance>({action:"finance",atelier:aid},"finance-"+aid);
 const [periode,setPeriode]=useState<Periode>("mois"),[ref,setRef]=useState(jour(new Date())),[vue,setVue]=useState<"resume"|"clients"|"commandes"|"journal">("resume");
 const data=g.q.data;
 const calc=useMemo(()=>{
  if(!data)return null;
  const [a,b]=bornes(periode,ref),dans=(s:string)=>s.slice(0,10)>=a&&s.slice(0,10)<=b;
  const ops=data.operations.filter(x=>dans(x.date_operation)),valides=ops.filter(x=>!x.annulee);
  const encaisse=valides.filter(x=>x.type==="encaissement").reduce((s,x)=>s+x.montant,0)-valides.filter(x=>x.type==="remboursement").reduce((s,x)=>s+x.montant,0);
  const recettes=valides.filter(x=>x.type==="recette").reduce((s,x)=>s+x.montant,0);
  const depenses=valides.filter(x=>x.type==="depense").reduce((s,x)=>s+x.montant,0);
  const cmdPeriode=data.commandes.filter(c=>dans(jour(new Date(c.cree_le)))&&!AVANT_CONFIRMATION.includes(c.statut));
  const ca=cmdPeriode.reduce((s,c)=>s+c.prix_total,0);
  const parCat=CATEGORIES.map(c=>[c,valides.filter(x=>x.type==="depense"&&x.categorie===c).reduce((s,x)=>s+x.montant,0)] as const).filter(([,n])=>n>0).sort((x,y)=>y[1]-x[1]);
  const parMode=(Object.keys(MODES) as (keyof typeof MODES)[]).map(m=>[m,valides.filter(x=>x.mode===m).reduce((s,x)=>s+(entree(x.type)?x.montant:-x.montant),0)] as const);
  const dus=new Map<string,{client:string;telephone:string;reste:number;commandes:string[]}>();
  for(const c of data.commandes){if(AVANT_CONFIRMATION.includes(c.statut)||!c.reste||c.reste<=0)continue;const e=dus.get(c.client_id)??{client:c.client,telephone:c.telephone,reste:0,commandes:[]};e.reste+=c.reste;e.commandes.push(c.numero);dus.set(c.client_id,e);}
  return {a,b,ops,encaisse,recettes,depenses,ca,cmdPeriode,parCat,parMode,dus:[...dus.values()].sort((x,y)=>y.reste-x.reste)};
 },[data,periode,ref]);
 if(!data||!calc)return <Etat erreur={g.q.isError} refetch={()=>void g.q.refetch()}/>;
 const {a,b,ops,encaisse,recettes,depenses,ca,cmdPeriode,parCat,parMode,dus}=calc;
 const flux=encaisse+recettes-depenses,libellePeriode=a===b?fr(a):fr(a)+" au "+fr(b);

 function csv(){const cellule=(s:string)=>'"'+(/^[=+@-]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"';
  const lignes=[["Date","Type","Catégorie","Libellé","Commande","Montant","Mode","Statut","Motif d'annulation"],...ops.map(x=>[x.date_operation,TYPES[x.type],x.categorie?LIB_CATEGORIE[x.categorie]:"",x.libelle,x.numero??"",String(entree(x.type)?x.montant:-x.montant),MODES[x.mode],x.annulee?"Annulée":"Valide",x.motif_annulation??""])].map(r=>r.map(cellule).join(";")).join("\n");
  const u=URL.createObjectURL(new Blob(["\ufeff"+lignes],{type:"text/csv;charset=utf-8"}));const l=document.createElement("a");l.href=u;l.download=`BrodIA-finances-${a}-${b}.csv`;l.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function rapport(){
  const t=(rows:string[][],tete:string[])=>`<table><tr>${tete.map((h,i)=>`<th${i===tete.length-1?' class="n"':""}>${h}</th>`).join("")}</tr>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i===r.length-1?' class="n"':""}>${c}</td>`).join("")}</tr>`).join("")}</table>`;
  imprimer("Rapport financier",`<h1>${echap(data!.atelier.nom)}</h1><p class="m">Rapport financier du ${libellePeriode}</p>
  ${t([["Chiffre d'affaires confirmé",argent(ca)],["Encaissements clients (net des remboursements)",argent(encaisse)],["Autres recettes",argent(recettes)],["Dépenses",argent(depenses)],["Flux net de trésorerie",argent(flux)],["Résultat estimé (CA confirmé − dépenses)",argent(ca-depenses)],["Reste à encaisser (toutes commandes)",argent(data!.reste)]],["Indicateur","Montant"])}
  <h2>Dépenses par catégorie</h2>${parCat.length?t(parCat.map(([c,n])=>[LIB_CATEGORIE[c],argent(n)]),["Catégorie","Montant"]):"<p class='m'>Aucune dépense.</p>"}
  <h2>Trésorerie par mode de paiement</h2>${t(parMode.map(([m,n])=>[MODES[m],argent(n)]),["Mode","Solde de la période"])}
  <h2>Journal</h2>${ops.length?t(ops.map(x=>[fr(x.date_operation),TYPES[x.type]+(x.categorie?" · "+LIB_CATEGORIE[x.categorie]:""),`<span class="${x.annulee?"barre":""}">${echap(x.libelle)}</span>${x.annulee?` <span class="m">(annulée : ${echap(x.motif_annulation??"")})</span>`:""}`,(entree(x.type)?"+":"−")+argent(x.montant)]),["Date","Type","Libellé","Montant"]):"<p class='m'>Aucune opération.</p>"}`);
 }
 function recu(x:Operation){
  const c=data!.commandes.find(k=>k.id===x.commande_id),at=data!.atelier;
  imprimer("Reçu "+(x.numero??""),`<h1>${echap(at.nom)}</h1><p class="m">${echap([at.adresse,at.ville,at.telephone].filter(Boolean).join(" · "))}</p>
  <h2>Reçu de paiement</h2><table><tr><td>Date</td><td class="n">${fr(x.date_operation)}</td></tr><tr><td>Client</td><td class="n">${echap(c?.client??"")}</td></tr><tr><td>Commande</td><td class="n">${echap(x.numero??"")}</td></tr><tr><td>Mode de paiement</td><td class="n">${MODES[x.mode]}</td></tr>
  <tr><td>${x.type==="remboursement"?"Montant remboursé":"Montant reçu"}</td><td class="n total">${argent(x.montant)}</td></tr>${c?`<tr><td>Prix total</td><td class="n">${argent(c.prix_total)}</td></tr><tr><td>Total déjà payé</td><td class="n">${argent(c.acompte)}</td></tr><tr><td>Reste à payer</td><td class="n">${argent(Math.max(0,c.reste??0))}</td></tr>`:""}</table>
  <p class="m">Référence interne : ${x.id.slice(0,8).toUpperCase()}</p>`);
 }

 return <div className="space-y-5">
  <div className="flex items-start justify-between gap-3"><h1 className="font-display text-2xl font-bold">Finances</h1>
   <div className="flex gap-2"><button className="btn-ligne px-3 py-2 text-sm" onClick={rapport} aria-label="Rapport PDF"><Printer className="h-4 w-4"/>PDF</button><button className="btn-ligne px-3 py-2 text-sm" onClick={csv} aria-label="Export CSV"><FileDown className="h-4 w-4"/>CSV</button></div></div>
  <Segments valeur={periode} options={[{v:"jour",l:"Jour"},{v:"semaine",l:"Semaine"},{v:"mois",l:"Mois"}]} onChange={setPeriode}/>
  <label className="block text-sm text-muted-foreground">{libellePeriode}<input type="date" className="field mt-1" value={ref} onChange={e=>e.target.value&&setRef(e.target.value)}/></label>
  <section className="rounded-3xl bg-primary p-5 text-primary-foreground"><p className="text-sm opacity-80">Flux net de trésorerie</p><p className="font-display text-3xl font-bold">{argent(flux)}</p><p className="mt-1 text-xs opacity-75">Argent réellement entré moins argent sorti sur la période.</p></section>
  <div className="grid grid-cols-2 gap-3">{([["Chiffre d'affaires confirmé",ca,"Commandes confirmées sur la période"],["Encaissements",encaisse+recettes,"Paiements reçus, nets des remboursements"],["Dépenses",depenses,"Tissu, fil, loyer, salaires…"],["Reste à encaisser",data.reste,"Toutes commandes en cours"]] as const).map(([l,n,s])=><div className="rounded-2xl border border-white/10 bg-card p-4" key={l}><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-bold">{argent(n)}</p><p className="mt-1 text-[11px] leading-tight text-muted-foreground">{s}</p></div>)}</div>
  <p className="rounded-2xl bg-white/[.04] px-4 py-3 text-sm">Résultat estimé : <b>{argent(ca-depenses)}</b> <span className="text-muted-foreground">(chiffre d'affaires confirmé moins dépenses ; ce n'est pas un bilan comptable)</span></p>
  <Operation aid={aid} data={data} action={g.action} busy={g.busy}/>
  <Segments valeur={vue} options={[{v:"resume",l:"Résumé"},{v:"clients",l:"Soldes",n:dus.length},{v:"commandes",l:"Marges"},{v:"journal",l:"Journal",n:ops.length}]} onChange={setVue}/>
  {vue==="resume"&&<>
   <section className="rounded-3xl border border-white/10 bg-card p-4"><h2 className="mb-3 font-bold">Dépenses par catégorie</h2>{parCat.length?parCat.map(([c,n])=><div key={c} className="py-1.5"><div className="flex justify-between text-sm"><span>{LIB_CATEGORIE[c]}</span><b>{argent(n)}</b></div><div className="mt-1 h-1.5 rounded-full bg-white/[.06]"><div className="h-1.5 rounded-full bg-primary" style={{width:Math.max(4,n/depenses*100)+"%"}}/></div></div>):<p className="text-sm text-muted-foreground">Aucune dépense sur la période.</p>}</section>
   <section className="rounded-3xl border border-white/10 bg-card p-4"><h2 className="mb-2 font-bold">Caisse, Mobile Money et banque</h2>{parMode.map(([m,n])=><div key={m} className="flex justify-between py-1.5 text-sm"><span>{MODES[m]}</span><b>{argent(n)}</b></div>)}</section>
  </>}
  {vue==="clients"&&(dus.length?<div className="space-y-2">{dus.map(d=><div key={d.telephone+d.client} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-card p-3"><div className="min-w-0"><b className="block truncate">{d.client}</b><p className="text-xs text-muted-foreground">{d.commandes.join(", ")}</p></div><div className="text-right"><b className="block">{argent(d.reste)}</b><a className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300" target="_blank" rel="noreferrer" href={wa(d.telephone,`Bonjour ${d.client}, il reste ${argent(d.reste)} à régler pour votre commande ${d.commandes.join(", ")} chez ${data.atelier.nom}. Merci !`)}><MessageCircle className="h-3.5 w-3.5"/>Relancer</a></div></div>)}</div>:<p className="text-sm text-muted-foreground">Aucun client ne doit d'argent à l'atelier.</p>)}
  {vue==="commandes"&&(cmdPeriode.length?<div className="space-y-2"><p className="text-xs text-muted-foreground">Marge = prix − dépenses rattachées à la commande (tissu, fil…). Rattachez vos dépenses à une commande pour l'affiner.</p>{cmdPeriode.map(c=><div key={c.id} className="rounded-2xl border border-white/10 bg-card p-3 text-sm"><div className="flex justify-between"><b>{c.numero} · {c.client}</b><b className={c.prix_total-c.couts<0?"text-rose-300":"text-emerald-300"}>{argent(c.prix_total-c.couts)}</b></div><p className="text-xs text-muted-foreground">Prix {argent(c.prix_total)} · coûts {argent(c.couts)} · payé {argent(c.acompte)}</p></div>)}</div>:<p className="text-sm text-muted-foreground">Aucune commande confirmée sur la période.</p>)}
  {vue==="journal"&&(ops.length?<div className="space-y-2">{ops.map(x=><div key={x.id} className={"rounded-2xl border border-white/10 bg-card p-3 "+(x.annulee?"opacity-60":"")}>
   <div className="flex justify-between gap-2"><div className="min-w-0"><b className={x.annulee?"line-through":""}>{x.libelle}</b><p className="text-xs text-muted-foreground">{TYPES[x.type]}{x.categorie?" · "+LIB_CATEGORIE[x.categorie]:""}{x.numero?" · "+x.numero:""} · {fr(x.date_operation)} · {MODES[x.mode]}</p></div><b className="shrink-0">{entree(x.type)?"+":"−"}{argent(x.montant)}</b></div>
   {x.annulee?<p className="mt-1 text-xs text-rose-300">Annulée : {x.motif_annulation}</p>:<div className="mt-2 flex gap-3">
    {(x.type==="encaissement"||x.type==="remboursement")&&<button className="inline-flex items-center gap-1 text-xs font-semibold text-primary" onClick={()=>recu(x)}><ReceiptText className="h-3.5 w-3.5"/>Reçu</button>}
    {(x.type==="depense"||x.type==="recette")&&<button disabled={g.busy} className="inline-flex items-center gap-1 text-xs text-muted-foreground" onClick={()=>{const motif=window.prompt("Motif de l'annulation (l'opération restera visible au journal) :");if(motif&&motif.trim().length>=3)void g.action({action:"annuler_operation",atelier:aid,operation:x.id,motif:motif.trim()});}}><Undo2 className="h-3.5 w-3.5"/>Annuler</button>}
   </div>}</div>)}</div>:<p className="text-sm text-muted-foreground">Aucune opération sur la période.</p>)}
  <p className="text-xs text-muted-foreground">Le journal démarre à la mise en service du module. Une opération annulée reste visible avec son motif : rien n'est effacé.</p>
 </div>;
}

function Operation({aid,data,action,busy}:{aid:string;data:Finance;action:ReturnType<typeof useGestion>["action"];busy:boolean}){
 const [type,setType]=useState<keyof typeof TYPES>("depense"),[mode,setMode]=useState<keyof typeof MODES>("especes"),[categorie,setCategorie]=useState<typeof CATEGORIES[number]>("tissu"),[montant,setMontant]=useState(""),[libelle,setLibelle]=useState(""),[commande,setCommande]=useState(""),[requete,setRequete]=useState(()=>crypto.randomUUID()),[ouvert,setOuvert]=useState(false);
 const estPaiement=type==="encaissement"||type==="remboursement";
 const choix=data.commandes.filter(c=>type==="remboursement"?c.acompte>0:type==="encaissement"?(c.reste??0)>0&&!AVANT_CONFIRMATION.includes(c.statut):c.statut!=="annulee");
 if(!ouvert)return <button className="btn-or w-full py-3" onClick={()=>setOuvert(true)}>+ Enregistrer une opération</button>;
 return <form className="space-y-3 rounded-3xl border border-white/10 bg-card p-4" onSubmit={async e=>{e.preventDefault();
  const ok=await action({action:"operation",atelier:aid,type,mode,montant:Number(montant),libelle:estPaiement?"Paiement":libelle,requete,...(commande?{commande}:{}),...(type==="depense"?{categorie}:{})});
  if(ok){setMontant("");setLibelle("");setCommande("");setRequete(crypto.randomUUID());setOuvert(false);}}}>
  <div className="flex items-center justify-between"><h2 className="font-bold">Nouvelle opération</h2><button type="button" className="text-sm text-muted-foreground" onClick={()=>setOuvert(false)}>Fermer</button></div>
  <div className="grid grid-cols-2 gap-2">{(Object.keys(TYPES) as (keyof typeof TYPES)[]).map(t=><button type="button" key={t} onClick={()=>{setType(t);setCommande("");}} className={"rounded-2xl border p-2.5 text-sm "+(type===t?"border-primary bg-primary/10 font-semibold":"border-white/10")}>{TYPES[t]}</button>)}</div>
  {type==="depense"&&<select className="field" value={categorie} onChange={e=>setCategorie(e.target.value as typeof categorie)}>{CATEGORIES.map(c=><option key={c} value={c}>{LIB_CATEGORIE[c]}</option>)}</select>}
  {!estPaiement&&<input className="field" required minLength={2} maxLength={200} placeholder={type==="depense"?"Ex. 6 m de bazin riche":"Libellé"} value={libelle} onChange={e=>setLibelle(e.target.value)}/>}
  <select className="field" required={estPaiement} value={commande} onChange={e=>setCommande(e.target.value)}><option value="">{estPaiement?"Choisir la commande":"Rattacher à une commande (facultatif)"}</option>{choix.map(c=><option key={c.id} value={c.id}>{c.numero} · {c.client}{estPaiement?" · "+argent(type==="remboursement"?c.acompte:c.reste??0):""}</option>)}</select>
  <input className="field" type="number" inputMode="numeric" required min={1} max={100000000} step={1} placeholder="Montant en FCFA" value={montant} onChange={e=>setMontant(e.target.value)}/>
  <div className="grid grid-cols-4 gap-1.5">{(Object.keys(MODES) as (keyof typeof MODES)[]).map(m=><button type="button" key={m} onClick={()=>setMode(m)} className={"rounded-xl border px-1 py-2 text-[11px] "+(mode===m?"border-primary bg-primary/10 font-semibold":"border-white/10")}>{MODES[m]}</button>)}</div>
  <button className="btn-or w-full py-3" disabled={busy}>Enregistrer</button>
 </form>;
}
