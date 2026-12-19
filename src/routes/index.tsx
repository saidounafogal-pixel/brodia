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

/*
 * La landing garde la même structure sur tous les écrans (colonnes côte à côte) :
 * les tailles suivent la largeur de l'écran (clamp + vw), et seuls le logo, les grands titres,
 * les images et les boutons sont affichés.
 */
const BORD="px-[clamp(0.9rem,4vw,2.5rem)]";
const LARGE="mx-auto max-w-6xl "+BORD;
const T2="font-display font-bold leading-[1.05] text-[clamp(1.25rem,5.2vw,3.2rem)]";

function Entete({commencer}:{commencer:()=>void}){
 const [haut,setHaut]=useState(true);
 useEffect(()=>{const f=()=>setHaut(window.scrollY<12);f();window.addEventListener("scroll",f,{passive:true});return ()=>window.removeEventListener("scroll",f);},[]);
 return <header className={"sticky top-0 z-40 transition-all duration-300 "+(haut?"":"border-b border-white/[.06] bg-[oklch(0.1_0.006_45/0.72)] backdrop-blur-xl")}>
  <div className={LARGE+" flex items-center justify-between gap-3 py-[clamp(0.6rem,2.2vw,1rem)]"}>
   <Logo/>
   <div className="flex items-center gap-2"><Link to="/auth" search={{mode:"login"}} className="hidden rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground md:block">Connexion</Link><button onClick={commencer} className="btn-or rounded-full px-[clamp(0.9rem,3.5vw,1.4rem)] py-[clamp(0.45rem,1.6vw,0.7rem)] text-[clamp(0.8rem,2.8vw,0.95rem)]">Commencer</button></div>
  </div>
 </header>;
}

function Hero({photos,commencer}:{photos:{src:string;titre:string}[];commencer:()=>void}){
 const [a,b,c]=[photos[0],photos[1],photos[2]];
 return <section className={LARGE+" grid grid-cols-[1.05fr_1fr] items-center gap-[clamp(0.5rem,3vw,2rem)] pb-[clamp(1.5rem,7vw,6rem)] pt-[clamp(0.5rem,3vw,2.5rem)]"}>
  <div className="relative z-20 animate-float-in">
   <h1 className="font-display font-bold leading-[0.98] text-[clamp(1.75rem,8.6vw,5.4rem)] drop-shadow-[0_6px_30px_rgba(0,0,0,.9)]">La couture africaine, <span className="neon-text">à portée de main.</span></h1>
   <button onClick={commencer} className="btn-or mt-[clamp(1rem,5vw,2.75rem)] rounded-[clamp(0.9rem,3vw,1.6rem)] px-[clamp(1.1rem,5.5vw,3rem)] py-[clamp(0.75rem,3.4vw,1.5rem)] text-[clamp(1rem,4.6vw,1.6rem)]">Commencer <ArrowRight className="h-[1.1em] w-[1.1em]"/></button>
  </div>
  <div className="relative h-[clamp(14rem,68vw,38rem)]">
   <div aria-hidden className="absolute left-1/2 top-1/2 h-[90%] w-[90%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.68_0.21_42/0.6),transparent_65%)] blur-3xl"/>
   <Polaroid p={b} className="left-[-4%] top-[8%] w-[54%] [--r:-9deg]" delai="-2s"/>
   <Polaroid p={c} className="right-[-4%] top-[2%] w-[54%] [--r:8deg]" delai="-4s"/>
   <Polaroid p={a} className="left-1/2 top-[20%] z-10 -ml-[31%] w-[62%] [--r:-2deg]" delai="0s" avant/>
  </div>
 </section>;
}
/** Photo façon polaroïd : cadre clair, marge basse plus large, légère inclinaison qui flotte. */
function Polaroid({p,className,delai,avant}:{p:{src:string;titre:string}|undefined;className:string;delai:string;avant?:boolean}){
 return <figure className={"absolute animate-flotte rounded-[4px] bg-[#f4efe8] p-[4%] pb-[16%] "+(avant?"shadow-[0_0_60px_-10px_oklch(0.7_0.19_45/0.7),0_30px_60px_-25px_rgba(0,0,0,.95)] ":"shadow-[0_30px_60px_-25px_rgba(0,0,0,.95),0_0_0_1px_rgba(0,0,0,.2)] ")+className} style={{animationDelay:delai}}>
  {p?<img src={p.src} alt={p.titre} className="aspect-[3/4] w-full rounded-[2px] object-cover object-top" loading="eager"/>:<div className="aspect-[3/4] w-full rounded-[2px] bg-[linear-gradient(160deg,oklch(0.3_0.03_45),oklch(0.16_0.01_45))]"/>}
 </figure>;
}

function Defile({photos}:{photos:{src:string;titre:string}[]}){
 const l=[...photos.slice(0,10),...photos.slice(0,10)];
 return <section id="modeles" className="scroll-mt-24 py-[clamp(1rem,4vw,2.5rem)]">
  <div className={"reveal "+LARGE+" mb-[clamp(0.8rem,3vw,2rem)]"}><h2 className={T2}>Des modèles brodés, <span className="neon-text">prêts à coudre</span></h2></div>
  <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)]">
   <div className="flex w-max animate-defile gap-[clamp(0.5rem,1.6vw,1rem)] hover:[animation-play-state:paused]">{l.map((p,i)=><Link key={i} to="/catalogue" className="group relative w-[clamp(6.5rem,24vw,15rem)] shrink-0 overflow-hidden rounded-[clamp(0.7rem,2.5vw,1.5rem)] border border-[oklch(0.72_0.19_45/0.3)] shadow-[0_0_30px_-14px_oklch(0.7_0.19_45/0.6)]"><img src={p.src} alt={p.titre} loading="lazy" className="aspect-[3/4] w-full object-cover object-top transition duration-700 group-hover:scale-105"/></Link>)}</div>
  </div>
 </section>;
}

function Etapes(){
 const e=[{i:Search,t:"Choisissez",u:"votre tenue"},{i:Store,t:"Choisissez",u:"votre atelier"},{i:Flag,t:"Suivez",u:"la confection"}];
 return <section id="comment" className={LARGE+" scroll-mt-24 py-[clamp(1.5rem,6vw,5rem)]"}>
  <h2 className={"reveal text-center "+T2}>Votre tenue en <span className="neon-text">trois étapes</span></h2>
  <div className="foyer mt-[clamp(1rem,5vw,3.5rem)] grid grid-cols-3 gap-[clamp(0.45rem,2vw,1.25rem)]">
   {e.map(({i:I,t,u},k)=><div key={u} className="reveal braise flex flex-col items-center p-[clamp(0.6rem,3vw,1.75rem)] text-center" style={{transitionDelay:`${k*120}ms`}}>
    <span className="icone-braise relative h-[clamp(2.4rem,11vw,5rem)] w-[clamp(2.4rem,11vw,5rem)] rounded-[clamp(0.7rem,3vw,1.25rem)]"><I className="h-1/2 w-1/2"/><span className="absolute -right-[0.4em] -top-[0.4em] grid h-[1.6em] w-[1.6em] place-items-center rounded-full bg-[oklch(0.12_0.008_45)] text-[clamp(0.6rem,2.4vw,0.9rem)] font-bold text-primary ring-1 ring-primary/60">{k+1}</span></span>
    <h3 className="mt-[clamp(0.5rem,2.4vw,1.25rem)] font-display font-bold leading-tight text-[clamp(0.8rem,3.4vw,1.35rem)]">{t} <span className="text-primary">{u}</span></h3>
   </div>)}
  </div>
 </section>;
}

function Ateliers({commencer}:{commencer:()=>void}){
 const f=[{i:Ruler,t:"Clients",u:"et mesures"},{i:ClipboardList,t:"Commandes",u:"simplifiées"},{i:MessageCircle,t:"Messagerie",u:"clients"},{i:MapPin,t:"Carte",u:"de l'atelier"},{i:Wallet,t:"Finances",u:"et reçus"},{i:Shirt,t:"Broderies",u:"prêtes"}];
 return <section id="ateliers" className="relative scroll-mt-24 py-[clamp(1.5rem,6vw,5rem)]">
  <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[80%] w-[90%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse,oklch(0.6_0.2_40/0.16),transparent_65%)] blur-3xl"/>
  <div className={LARGE+" relative grid grid-cols-[0.9fr_1.1fr] items-center gap-[clamp(0.75rem,4vw,3rem)]"}>
   <div className="reveal">
    <h2 className={T2}>Tout votre atelier dans <span className="neon-text">une seule application</span></h2>
    <button onClick={commencer} className="btn-or mt-[clamp(0.9rem,4vw,2rem)] rounded-[clamp(0.8rem,2.6vw,1.2rem)] px-[clamp(0.8rem,4vw,1.75rem)] py-[clamp(0.6rem,2.6vw,1rem)] text-[clamp(0.8rem,3.4vw,1.15rem)]">Créer mon atelier <ArrowRight className="h-[1.1em] w-[1.1em]"/></button>
   </div>
   <div className="foyer grid grid-cols-2 gap-[clamp(0.4rem,1.8vw,1rem)]">{f.map(({i:I,t,u},k)=><div key={t} className="reveal braise flex flex-col items-center p-[clamp(0.5rem,2.4vw,1.25rem)] text-center" style={{transitionDelay:`${k*70}ms`}}>
    <span className="icone-braise h-[clamp(1.9rem,8.5vw,3.5rem)] w-[clamp(1.9rem,8.5vw,3.5rem)] rounded-[clamp(0.55rem,2.2vw,1rem)]"><I className="h-1/2 w-1/2"/></span>
    <h3 className="mt-[clamp(0.35rem,1.8vw,1rem)] font-bold leading-tight text-[clamp(0.66rem,2.9vw,1.05rem)]">{t} <span className="text-primary">{u}</span></h3>
   </div>)}</div>
  </div>
 </section>;
}

function Final({commencer}:{commencer:()=>void}){
 return <section className={LARGE+" pb-[clamp(1.5rem,6vw,5rem)] pt-[clamp(0.5rem,2vw,1.5rem)]"}>
  <div className="reveal braise overflow-hidden px-[clamp(1rem,5vw,3rem)] py-[clamp(1.75rem,8vw,5rem)] text-center">
   <h2 className={"relative "+T2}>Prêt à <span className="neon-text">commencer</span> ?</h2>
   <button onClick={commencer} className="btn-or relative mt-[clamp(1rem,4.5vw,2rem)] rounded-[clamp(0.9rem,3vw,1.4rem)] px-[clamp(1.4rem,6vw,2.5rem)] py-[clamp(0.8rem,3.2vw,1.1rem)] text-[clamp(1rem,4.2vw,1.25rem)]"><Play className="h-[1em] w-[1em]"/>Commencer</button>
  </div>
 </section>;
}

function Pied(){return <footer className="border-t border-white/[.06]"><div className={LARGE+" flex items-center justify-between py-[clamp(1rem,4vw,2rem)]"}><Logo/><Link to="/auth" search={{mode:"login"}} className="text-[clamp(0.8rem,3vw,0.95rem)] font-semibold text-muted-foreground hover:text-foreground">Connexion</Link></div></footer>;}
