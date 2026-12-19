import {useEffect} from "react";
import {Link} from "@tanstack/react-router";
import {ArrowRight,Check,Scissors,ShoppingBag,X} from "lucide-react";

const CARTES=[
 {type:"client" as const,icone:ShoppingBag,titre:"Je veux faire coudre",texte:"Choisissez une tenue brodée et confiez-la à un atelier près de chez vous.",points:["Catalogue de modèles brodés","Atelier proche de chez vous","Suivi de la confection en direct"],action:"Continuer comme client"},
 {type:"atelier" as const,icone:Scissors,titre:"Je suis un atelier",texte:"Gérez vos clients, vos mesures et vos commandes dans une seule application.",points:["Clients, mesures et commandes","Messagerie et carte de l'atelier","Finances et fichiers de broderie"],action:"Créer mon atelier"},
];

/** Les deux cartes « client » ou « atelier », qui apparaissent en zoom. En superposition ou dans une page. */
export function ChoixProfil({onFermer,enPage=false}:{onFermer?:()=>void;enPage?:boolean}){
 useEffect(()=>{if(enPage||!onFermer)return;const avant=document.body.style.overflow;document.body.style.overflow="hidden";const k=(e:KeyboardEvent)=>{if(e.key==="Escape")onFermer();};window.addEventListener("keydown",k);return ()=>{document.body.style.overflow=avant;window.removeEventListener("keydown",k);};},[enPage,onFermer]);
 const contenu=<div className="relative mx-auto w-full max-w-4xl">
  <div className="mb-8 text-center animate-zoom">
   <p className="mx-auto mb-3 w-fit rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.2em] text-primary">Bienvenue sur BrodIA</p>
   <h2 className="font-display text-3xl font-bold sm:text-5xl">Comment souhaitez-vous <span className="neon-text">utiliser BrodIA</span> ?</h2>
  </div>
  <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
   {CARTES.map((c,i)=><Link key={c.type} to="/auth" search={{mode:"signup",type:c.type}} style={{animationDelay:`${120+i*140}ms`}}
    className="group animate-zoom relative overflow-hidden rounded-[2rem] border border-white/10 bg-[linear-gradient(165deg,oklch(0.19_0.012_45/0.95),oklch(0.12_0.008_45/0.95))] p-6 text-left shadow-[0_30px_80px_-30px_rgba(0,0,0,.9)] transition duration-500 hover:-translate-y-1 hover:border-primary/60 hover:shadow-[0_0_0_1px_oklch(0.7_0.19_45/0.5),0_30px_90px_-25px_oklch(0.7_0.19_45/0.55)] focus-visible:outline-2 focus-visible:outline-primary sm:p-8">
    <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[radial-gradient(circle,oklch(0.7_0.19_45/0.35),transparent_70%)] opacity-60 blur-2xl transition duration-700 group-hover:opacity-100"/>
    <span className="relative grid h-16 w-16 place-items-center rounded-2xl bg-[linear-gradient(160deg,oklch(0.78_0.17_55),oklch(0.62_0.21_38))] text-[oklch(0.14_0.01_45)] shadow-[0_0_40px_-6px_oklch(0.7_0.19_45/0.8)]"><c.icone className="h-8 w-8"/></span>
    <h3 className="relative mt-6 font-display text-2xl font-bold sm:text-3xl">{c.titre}</h3>
    <p className="relative mt-2 text-muted-foreground">{c.texte}</p>
    <ul className="relative mt-5 space-y-2">{c.points.map(p=><li key={p} className="flex items-center gap-2.5 text-sm"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Check className="h-3 w-3" strokeWidth={3}/></span>{p}</li>)}</ul>
    <span className="relative mt-7 inline-flex items-center gap-2 font-bold text-primary">{c.action}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1"/></span>
   </Link>)}
  </div>
  <p className="mt-8 text-center text-sm text-muted-foreground animate-zoom" style={{animationDelay:"420ms"}}>Déjà inscrit ? <Link to="/auth" search={{mode:"login"}} className="font-semibold text-primary">Se connecter</Link></p>
 </div>;
 if(enPage)return contenu;
 return <div role="dialog" aria-modal="true" aria-label="Choisir un type de compte" className="fixed inset-0 z-[80] overflow-y-auto bg-[oklch(0.08_0.006_45/0.88)] px-4 py-10 backdrop-blur-xl sm:grid sm:place-items-center">
  <div aria-hidden className="pointer-events-none fixed left-1/2 top-1/3 h-[38rem] w-[38rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.65_0.2_42/0.28),transparent_65%)] blur-3xl animate-brume"/>
  {onFermer&&<button onClick={onFermer} aria-label="Fermer" className="fixed right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-white/5 backdrop-blur"><X className="h-5 w-5"/></button>}
  {contenu}
 </div>;
}
