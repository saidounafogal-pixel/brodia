import {memoriserCampagne} from "@/lib/atelier/campagne";
import {createFileRoute,Link,useNavigate} from "@tanstack/react-router";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {ArrowRight,ClipboardList,MapPin,MessageCircle,Ruler,Search,Shirt,Store,Wallet,Flag,Play} from "lucide-react";
import {Logo} from "@/components/Logo";
import {useSession} from "@/hooks/use-session";
import {useTenues} from "@/components/catalogue-tenues";
import {ChoixProfil} from "@/components/choix-profil";

export const Route=createFileRoute("/")({component:Accueil,head:()=>({meta:[{title:"BrodIA · La couture sur mesure, à portée de main"},{name:"description",content:"Choisissez une tenue brodée, confiez-la à un atelier près de chez vous et suivez sa confection. Ateliers : clients, mesures, commandes et finances dans une seule application."}]})});

/** Fait apparaître les blocs au défilement. */
function useApparition(){useEffect(()=>{const el=[...document.querySelectorAll<HTMLElement>(".reveal")];if(!("IntersectionObserver" in window)){el.forEach(e=>e.classList.add("visible"));return;}const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("visible");io.unobserve(e.target);}}),{threshold:.12,rootMargin:"0px 0px -40px 0px"});el.forEach(e=>io.observe(e));return ()=>io.disconnect();});}

function Accueil(){
 const session=useSession(),nav=useNavigate(),tenues=useTenues(),[choix,setChoix]=useState(false);
 useEffect(memoriserCampagne,[]);
 useEffect(()=>{if(session)void nav({to:"/catalogue"});},[session,nav]);
 useApparition();
 const photos=(tenues.data??[]).map(t=>({src:t.photo,titre:t.broderie.titre||"Modèle BrodIA"})).filter(p=>!!p.src);
 const commencer=()=>setChoix(true);
 return <div className="relative min-h-screen overflow-x-clip">
  <Brume/>
  <Entete commencer={commencer}/>
  <main>
   <Hero photos={photos} commencer={commencer}/>
   {photos.length>3&&<Defile photos={photos}/>}
   <Etapes/>
   <Ateliers commencer={commencer}/>
   <Final commencer={commencer}/>
  </main>
  <Pied/>
  {choix&&<ChoixProfil onFermer={()=>setChoix(false)}/>}
 </div>;
}

function Brume(){return <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[120vh] overflow-hidden">
 <div className="animate-brume absolute -right-[20%] -top-[25%] h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(circle,oklch(0.66_0.21_42/0.55),transparent_62%)] blur-3xl"/>
 <div className="animate-brume absolute -left-[25%] top-[30%] h-[60vh] w-[60vh] rounded-full bg-[radial-gradient(circle,oklch(0.55_0.2_35/0.28),transparent_65%)] blur-3xl [animation-delay:-6s]"/>
 <div className="absolute inset-0 bg-[radial-gradient(oklch(1_0_0/0.05)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"/>
</div>;}

function Entete({commencer}:{commencer:()=>void}){
 const [haut,setHaut]=useState(true);
 useEffect(()=>{const f=()=>setHaut(window.scrollY<12);f();window.addEventListener("scroll",f,{passive:true});return ()=>window.removeEventListener("scroll",f);},[]);
 return <header className={"sticky top-0 z-40 transition-all duration-300 "+(haut?"":"border-b border-white/[.06] bg-[oklch(0.1_0.006_45/0.72)] backdrop-blur-xl")}>
  <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
   <Logo/>
   <nav className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[.03] p-1 text-sm font-semibold backdrop-blur md:flex">
    {[["#modeles","Modèles"],["#comment","Comment ça marche"],["#ateliers","Pour les ateliers"]].map(([h,l])=><a key={h} href={h} className="rounded-full px-4 py-2 text-muted-foreground transition hover:bg-white/5 hover:text-foreground">{l}</a>)}
   </nav>
   <div className="flex items-center gap-2"><Link to="/auth" search={{mode:"login"}} className="hidden rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground sm:block">Connexion</Link><button onClick={commencer} className="btn-or rounded-full px-5 py-2.5 text-sm">Commencer</button></div>
  </div>
 </header>;
}

/** Accueil : uniquement le grand titre, des polaroïds superposés et un grand bouton « Commencer », même composition sur téléphone et sur ordinateur. */
function Hero({photos,commencer}:{photos:{src:string;titre:string}[];commencer:()=>void}){
 const [a,b,c]=[photos[0],photos[1],photos[2]];
 return <section className="relative mx-auto max-w-6xl px-5 pb-14 pt-2 sm:pt-8 lg:grid lg:min-h-[80vh] lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-6 lg:pb-24">
  <div className="relative z-20 animate-float-in text-center lg:text-left">
   <h1 className="font-display text-[3.1rem] font-bold leading-[0.98] drop-shadow-[0_6px_30px_rgba(0,0,0,.9)] sm:text-7xl lg:text-[5.4rem]">La couture africaine, <span className="neon-text">à portée de main.</span></h1>
   <button onClick={commencer} className="btn-or mt-10 hidden rounded-[1.6rem] px-12 py-6 text-2xl lg:inline-flex">Commencer <ArrowRight className="h-7 w-7"/></button>
  </div>
  <div className="relative mx-auto -mt-10 h-[27rem] w-full max-w-[24rem] sm:-mt-6 sm:h-[33rem] sm:max-w-md lg:mt-0 lg:h-[38rem] lg:max-w-none">
   <div aria-hidden className="absolute left-1/2 top-1/2 h-[85%] w-[85%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.68_0.21_42/0.6),transparent_65%)] blur-3xl"/>
   <Polaroid p={b} className="left-[-2%] top-[10%] w-[50%] [--r:-9deg]" delai="-2s"/>
   <Polaroid p={c} className="right-[-2%] top-[4%] w-[50%] [--r:8deg]" delai="-4s"/>
   <Polaroid p={a} className="left-1/2 top-[22%] z-10 w-[58%] -ml-[29%] [--r:-2deg]" delai="0s" avant/>
  </div>
  <div className="relative z-20 -mt-6 lg:hidden"><button onClick={commencer} className="btn-or w-full rounded-[1.6rem] py-6 text-2xl">Commencer <ArrowRight className="h-7 w-7"/></button></div>
 </section>;
}
/** Photo façon polaroïd : cadre clair, marge basse plus large, légère inclinaison qui flotte. */
function Polaroid({p,className,delai,avant}:{p:{src:string;titre:string}|undefined;className:string;delai:string;avant?:boolean}){
 return <figure className={"absolute animate-flotte rounded-[6px] bg-[#f4efe8] p-2 pb-9 shadow-[0_40px_70px_-25px_rgba(0,0,0,.95),0_0_0_1px_rgba(0,0,0,.2)] sm:p-2.5 sm:pb-12 "+(avant?"shadow-[0_0_60px_-10px_oklch(0.7_0.19_45/0.7),0_40px_70px_-25px_rgba(0,0,0,.95)] ":"")+className} style={{animationDelay:delai}}>
  {p?<img src={p.src} alt={p.titre} className="aspect-[3/4] w-full rounded-[2px] object-cover object-top" loading="eager"/>:<div className="aspect-[3/4] w-full rounded-[2px] bg-[linear-gradient(160deg,oklch(0.3_0.03_45),oklch(0.16_0.01_45))]"/>}
 </figure>;
}

function Defile({photos}:{photos:{src:string;titre:string}[]}){
 const l=[...photos.slice(0,10),...photos.slice(0,10)];
 return <section id="modeles" className="scroll-mt-24 py-10">
  <div className="reveal mx-auto mb-8 flex max-w-6xl flex-wrap items-end justify-between gap-4 px-5"><Titre sur="La collection" titre={<>Des modèles brodés, <span className="neon-text">prêts à coudre</span></>}/><Link to="/catalogue" className="btn-ligne rounded-full px-5 py-2.5 text-sm">Tout le catalogue <ArrowRight className="h-4 w-4"/></Link></div>
  <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
   <div className="flex w-max animate-defile gap-4 hover:[animation-play-state:paused]">{l.map((p,i)=><Link key={i} to="/catalogue" className="group relative w-48 shrink-0 overflow-hidden rounded-[1.5rem] border border-white/10 sm:w-60"><img src={p.src} alt={p.titre} loading="lazy" className="aspect-[3/4] w-full object-cover object-top transition duration-700 group-hover:scale-105"/><div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-10"><p className="line-clamp-1 text-sm font-semibold">{p.titre}</p></div></Link>)}</div>
  </div>
 </section>;
}

function Titre({sur,titre,centre}:{sur:string;titre:ReactNode;centre?:boolean}){return <div className={centre?"mx-auto max-w-2xl text-center":""}><p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-primary">{sur}</p><h2 className="font-display text-3xl font-bold leading-tight sm:text-5xl">{titre}</h2></div>;}

function Etapes(){
 const e=[{i:Search,t:"Choisissez votre tenue",p:"Parcourez les modèles brodés, portés et photographiés."},{i:Store,t:"Choisissez votre atelier",p:"Un atelier vérifié près de chez vous prend vos mesures."},{i:Flag,t:"Suivez la confection",p:"Reçue, en confection, terminée : vous êtes prévenu à chaque étape."}];
 return <section id="comment" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
  <div className="reveal"><Titre centre sur="Comment ça marche" titre={<>Votre tenue en <span className="neon-text">trois étapes</span></>}/></div>
  <div className="foyer relative mt-14 grid gap-5 md:grid-cols-3">
   <div aria-hidden className="absolute left-[16%] right-[16%] top-10 hidden h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent md:block"/>
   {e.map(({i:I,t,p},k)=><div key={t} className="reveal braise p-6 text-center" style={{transitionDelay:`${k*120}ms`}}>
    <span className="relative mx-auto grid h-20 w-20 place-items-center rounded-full border border-primary/40 bg-[oklch(0.12_0.008_45)] text-primary shadow-[0_0_40px_-8px_oklch(0.7_0.19_45/0.7)]"><I className="h-8 w-8"/><span className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{k+1}</span></span>
    <h3 className="mt-5 font-display text-xl font-bold">{t}</h3><p className="mt-2 text-sm text-muted-foreground">{p}</p>
   </div>)}
  </div>
 </section>;
}

function Ateliers({commencer}:{commencer:()=>void}){
 const f=[{i:Ruler,t:"Clients et mesures",p:"Chaque client avec ses mensurations, vos propres mesures, saisie rapide."},{i:ClipboardList,t:"Commandes simples",p:"Commencer, terminer, livrer : le client est prévenu automatiquement."},{i:MessageCircle,t:"Messagerie",p:"Échangez avec vos clients dans l'application, sans perdre le fil."},{i:MapPin,t:"Carte de l'atelier",p:"Envoyez votre position et l'itinéraire en un geste."},{i:Wallet,t:"Finances",p:"Paiements, dépenses, restes à encaisser, reçus et rapports."},{i:Shirt,t:"Broderies prêtes",p:"Fichiers DST pour vos machines, à partir du catalogue BrodIA."}];
 return <section id="ateliers" className="relative scroll-mt-24 py-20">
  <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[40rem] w-[60rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse,oklch(0.6_0.2_40/0.16),transparent_65%)] blur-3xl"/>
  <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[1fr_1.1fr]">
   <div className="reveal space-y-6">
    <Titre sur="Pour les ateliers" titre={<>Tout votre atelier dans <span className="neon-text">une seule application</span></>}/>
    <p className="text-lg text-muted-foreground">Vos clients installent l'application à partir de votre lien et commandent chez vous. Vous gardez la main sur tout : mesures, délais, paiements et échanges.</p>
    <button onClick={commencer} className="btn-or rounded-2xl px-7 py-4 text-lg">Créer mon atelier <ArrowRight className="h-5 w-5"/></button>
   </div>
   <div className="foyer grid grid-cols-2 gap-3 sm:gap-4">{f.map(({i:I,t,p},k)=><div key={t} className="reveal braise p-4 text-center sm:p-5" style={{transitionDelay:`${k*70}ms`}}>
    <span className="icone-braise mx-auto h-14 w-14"><I className="h-7 w-7"/></span>
    <h3 className="mt-4 font-bold"><span>{t.split(" ")[0]}</span> <span className="text-primary">{t.split(" ").slice(1).join(" ")}</span></h3><p className="mt-1 text-xs text-muted-foreground sm:text-sm">{p}</p>
   </div>)}</div>
  </div>
 </section>;
}

function Final({commencer}:{commencer:()=>void}){
 const ref=useRef<HTMLDivElement>(null);
 return <section className="mx-auto max-w-6xl px-5 pb-20 pt-6">
  <div ref={ref} className="reveal relative overflow-hidden rounded-[2.25rem] border border-primary/30 bg-[linear-gradient(160deg,oklch(0.18_0.02_45),oklch(0.11_0.008_45))] px-6 py-14 text-center sm:px-12 sm:py-20">
   <div aria-hidden className="animate-brume pointer-events-none absolute -bottom-1/2 left-1/2 h-[30rem] w-[30rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.68_0.21_42/0.5),transparent_65%)] blur-3xl"/>
   <h2 className="relative font-display text-3xl font-bold sm:text-5xl">Prêt à <span className="neon-text">commencer</span> ?</h2>
   <p className="relative mx-auto mt-4 max-w-xl text-muted-foreground">Créez votre compte en une minute, que vous cherchiez une tenue ou que vous teniez un atelier.</p>
   <button onClick={commencer} className="btn-or relative mt-8 rounded-2xl px-8 py-4 text-lg"><Play className="h-5 w-5"/>Commencer</button>
  </div>
 </section>;
}

function Pied(){return <footer className="border-t border-white/[.06]"><div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row"><Logo/><p>Fait à Niamey pour les ateliers d'Afrique.</p><div className="flex gap-5"><Link to="/catalogue" className="hover:text-foreground">Modèles</Link><Link to="/auth" search={{mode:"login"}} className="hover:text-foreground">Connexion</Link></div></div></footer>;}
