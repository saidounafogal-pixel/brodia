import { atelierUrl } from "@/lib/site-url";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays, CheckCircle2, ClipboardList, Copy, CreditCard, Link2, MessageCircle, PackageCheck, Plus, QrCode, Scissors, Share2, Shirt, Store, Users, Wallet } from "lucide-react";
import { AfficheInvitation } from "./AfficheInvitation";
import { toast } from "sonner";
import type { Carnet, Commande } from "@/lib/atelier/types";
import { MODELES } from "@/lib/atelier/mesures";
import { Avatar } from "./marque";
import { BadgeStatut, GROUPES, fdate } from "./ui";
import { BandeauFerme } from "./saas-gestion";
import type { Nav } from "./espace-atelier";

const surface = "min-w-0 rounded-2xl border border-white/[.1] bg-[#191817]";
const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const secondaire = action + " border border-white/[.13] bg-white/[.025] hover:bg-white/[.07]";
const primaire = action + " bg-primary text-primary-foreground hover:brightness-110";
const todayNiamey = () => new Date().toLocaleDateString("en-CA", {timeZone: "Africa/Niamey"});
const estRetard = (o: Commande, today: string) => Boolean(o.date_promise && o.date_promise < today && !["prete","livree","annulee"].includes(o.statut));
const clientNom = (d: Carnet, id: string) => { const c = d.clients.find(c => c.id === id); return c ? c.prenom + " " + c.nom : "Client"; };

/** Dashboard metrics are disjoint and use the same groups as the order view. */
export function syntheseAtelier(d: Carnet, today: string) {
  const traite = d.commandes.filter(o => GROUPES.find(g => g.cle === "traiter")!.statuts.includes(o.statut));
  const cours = d.commandes.filter(o => GROUPES.find(g => g.cle === "cours")!.statuts.includes(o.statut));
  const pretes = d.commandes.filter(o => o.statut === "prete");
  const retards = d.commandes.filter(o => estRetard(o,today));
  const urgentes = [...new Map([...retards,...d.commandes.filter(o => o.prioritaire && !["livree","annulee"].includes(o.statut)),...traite,...pretes].map(o => [o.id,o])).values()].sort((a,b) =>
      Number(estRetard(b,today)) - Number(estRetard(a,today)) ||
      Number(!!b.prioritaire) - Number(!!a.prioritaire) ||
      (a.date_promise || "9999").localeCompare(b.date_promise || "9999"));
  const reste = d.commandes.filter(o => o.statut !== "annulee" && o.decision === "acceptee").reduce((s,o) => s + Math.max(0,o.reste ?? 0),0);
  return { demandes:traite.length, confection:cours.length, pretes:pretes.length, retards:retards.length, clients:d.clients.length, urgentes, reste };
}

export function AccueilStudio({ d, aller, gerant }: {d:Carnet; aller:(n:Nav)=>void; gerant:boolean}) {
  const today = todayNiamey();
  const stats = syntheseAtelier(d,today);
  const chiffres = [
    {label:"Demandes", nombre:stats.demandes, icon:ClipboardList, nav:{tab:"commandes",g:"traiter"}},
    {label:"En confection", nombre:stats.confection, icon:Scissors, nav:{tab:"commandes",g:"cours"}},
    {label:"Prêtes à livrer", nombre:stats.pretes, icon:PackageCheck, nav:{tab:"commandes",g:"pretes"}},
    {label:"Clients", nombre:stats.clients, icon:Users, nav:{tab:"clients"}},
  ];
  return <div className="space-y-4 sm:space-y-5" data-studio-dashboard>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[25px] font-bold leading-tight tracking-tight sm:text-[30px] xl:text-[34px]">Bonjour<span className="hidden sm:inline">, votre atelier</span></h1>
        <p className="mt-1 text-[13px] capitalize text-muted-foreground sm:text-sm">{new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",timeZone:"Africa/Niamey"})}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <button className={primaire+" min-w-0 flex-1 whitespace-nowrap sm:flex-none sm:px-4"} onClick={()=>aller({tab:"clients",action:"commande"})}><Plus className="size-[18px] shrink-0"/>Nouvelle commande</button>
        <button aria-label="Ajouter un client" className={secondaire+" shrink-0 sm:px-4"} onClick={()=>aller({tab:"clients",action:"client"})}><Plus className="size-[18px]"/><span>Client</span></button>
      </div>
    </div>
    <section aria-label="Votre atelier" className="relative hidden min-h-[170px] overflow-hidden rounded-2xl border border-white/[.12] bg-[#161412] sm:flex sm:items-center xl:min-h-[208px]">
      <img src="/atelier/studio-tailleur-v1.webp" alt="" width={1500} height={500} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-[center_48%]"/>
      <div className="absolute inset-0 bg-gradient-to-r from-[#100f0e] via-[#100f0e]/75 to-transparent"/>
      <div className="relative max-w-[62%] px-6 py-7 xl:px-9">
        <h2 className="font-display text-[26px] font-bold leading-[1.12] tracking-tight xl:text-[34px]">Votre atelier,<br/>en un coup d’œil.</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/75 xl:text-base">Pilotez vos commandes et vos livraisons.</p>
      </div>
    </section>
    <section aria-label="Indicateurs de l’atelier" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
      {chiffres.map(t=><button key={t.label} onClick={()=>aller(t.nav)} className={surface+" group flex min-h-[84px] items-center gap-2.5 p-3 text-left transition-colors hover:border-primary/45 hover:bg-[#211d19] focus-visible:outline-2 focus-visible:outline-primary sm:gap-3 sm:p-4"}>
        <t.icon aria-hidden="true" className="size-6 shrink-0 text-primary sm:size-7" strokeWidth={1.7}/>
        <div className="min-w-0 flex-1"><p className="text-[11px] font-medium leading-tight text-[#d0cbc5] sm:text-[12px]">{t.label}</p><p className="mt-1 font-display text-[25px] font-semibold leading-none tabular-nums sm:text-[28px]">{t.nombre}</p></div>
        <ArrowUpRight aria-hidden="true" className="hidden size-3.5 shrink-0 text-muted-foreground transition group-hover:text-primary xl:block"/>
      </button>)}
    </section>
    {gerant&&<BandeauFerme aid={d.atelier.id} ouvrir={()=>aller({tab:"abonnement"})}/>}
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <section className={surface+" self-start overflow-hidden"} aria-labelledby="studio-priorites">
        <div className="flex items-center justify-between gap-2 border-b border-white/[.08] px-4 py-4 sm:px-5">
          <div className="min-w-0"><h2 id="studio-priorites" className="font-display text-[18px] font-semibold tracking-tight sm:text-[20px]">À traiter en priorité</h2>{stats.retards>0&&<p className="mt-1 text-xs text-rose-300">{stats.retards} commande{stats.retards>1?"s":""} en retard</p>}</div>
          <button className="flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline" onClick={()=>aller({tab:"commandes"})}>Tout voir<ArrowRight className="size-3.5"/></button>
        </div>
        {stats.urgentes.length>0?<div className="divide-y divide-white/[.08]">
          {stats.urgentes.slice(0,6).map(o=>{
            const retard=estRetard(o,today), nom=clientNom(d,o.client_id);
            return <button key={o.id} className="flex w-full items-center gap-3 px-3 py-3.5 text-left transition-colors hover:bg-white/[.035] sm:px-5" onClick={()=>aller({tab:"commandes",o:o.id})}>
              {o.personnalisation?.photo?<img src={o.personnalisation.photo} className="h-14 w-12 shrink-0 rounded-xl bg-white/[.05] object-cover" alt="" loading="lazy"/>:<Avatar nom={nom} taille={45}/>}
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{nom}</p><p className="truncate text-xs text-muted-foreground">{o.personnalisation?.titre??MODELES[o.modele]?.nom??o.modele}</p>{o.date_promise&&<p className={"mt-1 flex items-center gap-1 text-[11px] "+(retard?"text-rose-300":"text-[#b8b3ad]")}><CalendarDays className="size-3 shrink-0"/>{fdate(o.date_promise)}</p>}</div>
              {retard?<span className="shrink-0 rounded-lg bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-300">En retard</span>:<BadgeStatut statut={o.statut}/>}
            </button>;
          })}
        </div>:<div className="flex flex-col items-center px-4 py-8 text-center sm:py-10"><span className="mb-3 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><CheckCircle2 className="size-6" strokeWidth={1.7}/></span><p className="font-semibold">Tout est à jour</p><p className="mt-1 max-w-xs text-sm leading-relaxed text-muted-foreground">Les demandes et livraisons à traiter apparaîtront ici.</p><button className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary" onClick={()=>aller({tab:"commandes"})}>Voir les commandes<ArrowRight className="size-4"/></button></div>}
      </section>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-1">
        {gerant&&<section className={surface+" p-4 sm:p-5"} aria-label="Finances">
          <div className="flex items-center gap-3"><Wallet className="size-6 shrink-0 text-primary" strokeWidth={1.7}/><p className="text-sm font-semibold text-[#d0cbc5]">Reste à encaisser</p></div>
          <p className="mt-3 break-words font-display text-[25px] font-bold leading-tight tabular-nums sm:text-[29px]">{stats.reste.toLocaleString("fr-FR")} <span className="text-base font-semibold">FCFA</span></p>
          <button className="mt-1 flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline" onClick={()=>aller({tab:"finance"})}>Voir les finances<ArrowRight className="size-4"/></button>
        </section>}
        <button className={surface+" flex min-h-14 items-center gap-3 px-4 py-3 text-left text-sm font-semibold transition-colors hover:border-primary/45"} onClick={()=>aller({tab:"mon_catalogue"})}><Shirt className="size-5 shrink-0 text-primary"/><span className="min-w-0 flex-1">Mon catalogue<span className="block text-xs font-normal text-muted-foreground">Ajoutez vos modèles, choisissez ce que voient vos clients</span></span><ArrowRight className="size-4 shrink-0 text-muted-foreground"/></button>
        <InviterClients slug={d.atelier.slug} nom={d.atelier.nom} logo={d.atelier.logo_path??null} ville={d.atelier.ville??null}/>
        {gerant&&<button className={surface+" flex min-h-14 items-center gap-3 px-4 py-3 text-left text-sm font-semibold transition-colors hover:border-primary/45 sm:col-span-2 xl:col-span-1"} onClick={()=>aller({tab:"abonnement"})}><CreditCard className="size-5 shrink-0 text-primary"/><span className="min-w-0 flex-1">Abonnement & visibilité</span><ArrowRight className="size-4 shrink-0 text-muted-foreground"/></button>}
      </div>
    </div>
  </div>;
}

function InviterClients({slug,nom,logo,ville}:{slug:string;nom:string;logo:string|null;ville:string|null}){
  const lien=atelierUrl(slug);
  const [affiche,setAffiche]=useState(false);
  const message=`Bonjour ! Commandez vos tenues chez ${nom} depuis votre téléphone : choisissez votre modèle, suivez votre commande et écrivez-nous. Installez l'application ici : ${lien}`;
  async function copier(){try{await navigator.clipboard.writeText(lien);toast.success("Lien copié");}catch{toast.error("Copie indisponible. Retrouvez votre lien ci-dessous.");}}
  const boutonInvitation="flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/[.13] px-1.5 py-2 text-center text-[11px] font-semibold transition-colors hover:border-primary/60 hover:bg-primary/5";
  return <section className={surface+" space-y-3 p-4 sm:p-5"} aria-label="Votre boutique en ligne">
    <div className="flex items-start gap-3"><Store className="mt-0.5 size-6 shrink-0 text-primary" strokeWidth={1.7}/><div className="min-w-0"><h2 className="font-display text-[17px] font-semibold leading-tight">Votre boutique en ligne</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Invitez vos clients à découvrir vos modèles et passer commande.</p></div></div>
    <div className="grid grid-cols-3 gap-2">
      <a href={"https://wa.me/?text="+encodeURIComponent(message)} target="_blank" rel="noreferrer" className={boutonInvitation}><MessageCircle className="size-5"/>WhatsApp</a>
      <button type="button" onClick={()=>setAffiche(true)} aria-haspopup="dialog" aria-expanded={affiche} className={boutonInvitation+" border-primary/40 bg-primary/10 text-primary"}><QrCode className="size-5"/>Affiche QR</button>
      <button onClick={()=>void copier()} className={boutonInvitation}><Copy className="size-5"/>Copier le lien</button>
    </div>
    <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"><Link2 className="size-3.5 shrink-0"/><a href={lien} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate hover:text-primary" title={lien}>{lien.replace(/^https?:\/\//,"")}</a>{typeof navigator!=="undefined"&&"share" in navigator&&<button aria-label="Partager votre boutique" onClick={()=>void navigator.share({title:nom,text:message,url:lien}).catch(()=>{})} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/[.07]"><Share2 className="size-4"/></button>}</div>
    <AfficheInvitation ouvert={affiche} onFermer={()=>setAffiche(false)} identite={{slug,nom,logo,ville}}/>
  </section>;
}
