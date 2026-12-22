import { InstallPrompt } from "@/components/InstallPrompt";
import {memoriserCampagne} from "@/lib/atelier/campagne";
import {createFileRoute,Link,useNavigate} from "@tanstack/react-router";
import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ArrowRight,Check,ClipboardList,MapPin,MessageCircle,Ruler,Scissors,Search,Shirt,Sparkles,Store,Wallet,Flag,Play,Inbox} from "lucide-react";
import {Logo} from "@/components/Logo";
import {useSession} from "@/hooks/use-session";
import {useTenues} from "@/components/catalogue-tenues";
import {ChoixProfil} from "@/components/choix-profil";

export const Route=createFileRoute("/")({component:Accueil,head:()=>({meta:[{title:"BrodIA · La couture sur mesure, à portée de main"},{name:"description",content:"Choisissez une tenue brodée, confiez-la à un atelier près de chez vous et suivez sa confection. Ateliers : clients, mesures, commandes et finances dans une seule application."}]})});

/** Fait apparaître les blocs au défilement. */
function useApparition(){useEffect(()=>{const el=[...document.querySelectorAll<HTMLElement>(".reveal")];if(!("IntersectionObserver" in window)){el.forEach(e=>e.classList.add("visible"));return;}const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("visible");io.unobserve(e.target);}}),{threshold:.12,rootMargin:"0px 0px -40px 0px"});el.forEach(e=>io.observe(e));return ()=>io.disconnect();});}

const LARGEUR_MAQUETTE=1200;
const useIso=typeof window==="undefined"?useEffect:useLayoutEffect;
/** Facteur de réduction : 1 sur grand écran, largeur de l'écran / 1200 sur téléphone et tablette. */
function useEchelle(){const [k,setK]=useState<number|null>(null);useIso(()=>{const f=()=>setK(Math.min(1,document.documentElement.clientWidth/LARGEUR_MAQUETTE));f();window.addEventListener("resize",f);return ()=>window.removeEventListener("resize",f);},[]);return k;}

const Echelle=createContext(1);
/**
 * Seuls les boutons « Commencer » compensent en partie la réduction de la page :
 * sur téléphone ils restent grands et faciles à toucher.
 */
function BoutonCommencer({onClick,className,max=2.4,children}:{onClick:()=>void;className:string;max?:number;children:ReactNode}){
 const k=useContext(Echelle),z=Math.min(max,1/k);
 return <button onClick={onClick} style={{zoom:z}} className={"btn-or "+className}>{children}</button>;
}

function Accueil(){
 const session=useSession(),nav=useNavigate(),tenues=useTenues(),[choix,setChoix]=useState(false);
 useEffect(memoriserCampagne,[]);
 useEffect(()=>{if(session)void nav({to:"/catalogue"});},[session,nav]);
 useApparition();
 const photos=(tenues.data??[]).map(t=>({src:t.photo,titre:t.broderie.titre||"Modèle BrodIA"})).filter(p=>!!p.src);
 const commencer=()=>setChoix(true),k=useEchelle();
 return <div className="relative min-h-screen overflow-x-clip">
  <Brume/>
  <Echelle.Provider value={k??1}><div style={{zoom:k??1,visibility:k==null?"hidden":undefined}}>
  <Entete commencer={commencer}/>
  <main>
   <Hero photos={photos} commencer={commencer}/>
   {photos.length>3&&<Defile photos={photos}/>}
   <Etapes/>
   <Ateliers commencer={commencer}/>
   <Final commencer={commencer}/>
  </main>
  <Pied/>
  </div></Echelle.Provider>
  {choix&&<ChoixProfil onFermer={()=>setChoix(false)}/>}
  {!choix && <InstallPrompt />}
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
   <nav className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[.03] p-1 text-sm font-semibold backdrop-blur">
    {[["#modeles","Modèles"],["#comment","Comment ça marche"],["#ateliers","Pour les ateliers"]].map(([h,l])=><a key={h} href={h} className="rounded-full px-4 py-2 text-muted-foreground transition hover:bg-white/5 hover:text-foreground">{l}</a>)}
   </nav>
   <div className="flex items-center gap-2"><Link to="/auth" search={{mode:"login"}} className="block rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground">Connexion</Link><BoutonCommencer onClick={commencer} max={1.8} className="rounded-full px-6 py-3 text-base">Commencer</BoutonCommencer></div>
  </div>
 </header>;
}

function Hero({photos,commencer}:{photos:{src:string;titre:string}[];commencer:()=>void}){
 const [a,b,c]=[photos[0],photos[1],photos[2]];
 return <section className="mx-auto grid max-w-6xl grid-cols-[1.05fr_1fr] items-center gap-12 px-5 pb-28 pt-14">
  <div className="relative z-10 space-y-7 animate-float-in">
   <p className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-primary"><Sparkles className="h-3.5 w-3.5"/>Couture sur mesure · Niger</p>
   <h1 className="font-display text-7xl font-bold leading-[1.02]">La couture africaine, <span className="neon-text">à portée de main.</span></h1>
   <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">Choisissez une tenue brodée, confiez-la à un atelier près de chez vous et suivez sa confection jusqu'à la livraison. Ateliers : clients, mesures, commandes et finances réunis dans une seule application.</p>
   <div className="flex flex-wrap items-center gap-4"><BoutonCommencer onClick={commencer} className="rounded-[1.4rem] px-11 py-6 text-2xl shadow-[0_0_50px_-6px_oklch(0.7_0.19_45/0.9)]">Commencer <ArrowRight className="h-7 w-7"/></BoutonCommencer><Link to="/catalogue" className="btn-ligne rounded-2xl px-7 py-4 text-lg">Voir les modèles</Link></div>
   <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">{["Compte client gratuit","Mesures gardées par l'atelier","Suivi en 3 étapes"].map(t=><li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-primary"/>{t}</li>)}</ul>
  </div>
  <div className="relative mx-auto h-[36rem] w-full max-w-md">
   <div aria-hidden className="absolute left-1/2 top-1/2 h-[80%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.68_0.21_42/0.55),transparent_65%)] blur-3xl"/>
   <Photo p={b} className="left-0 top-10 w-[52%] [--r:-7deg]" delai="-2s"/>
   <Photo p={c} className="right-0 top-0 w-[52%] [--r:6deg]" delai="-4s"/>
   <Photo p={a} className="left-1/2 top-20 z-10 -ml-[30%] w-[60%] neon-ring" delai="0s"/>
   <div className="absolute bottom-6 -left-6 z-20 w-56 animate-flotte rounded-2xl border border-white/10 bg-[oklch(0.12_0.008_45/0.82)] p-3 backdrop-blur-xl [animation-delay:-3s]">
    <p className="text-[11px] font-semibold text-muted-foreground">Commande ATE-0012</p>
    <div className="mt-2 flex items-center justify-between">{[Inbox,Scissors,Flag].map((I,i)=><span key={i} className="flex items-center"><span className={"grid h-7 w-7 place-items-center rounded-full "+(i<2?"bg-primary text-primary-foreground":"border-2 border-primary text-primary animate-route-pulse")}>{i<2?<Check className="h-3.5 w-3.5" strokeWidth={3}/>:<I className="h-3.5 w-3.5"/>}</span>{i<2&&<span className="mx-1 h-0.5 w-6 rounded bg-primary"/>}</span>)}</div>
    <p className="mt-2 text-xs font-bold">Presque terminée</p>
   </div>
   <div className="absolute -right-6 top-[58%] z-20 flex animate-flotte items-center gap-2 rounded-2xl border border-white/10 bg-[oklch(0.12_0.008_45/0.82)] px-3 py-2 backdrop-blur-xl [animation-delay:-5s]"><span className="grid h-8 w-8 place-items-center rounded-xl bg-primary/15 text-primary"><Ruler className="h-4 w-4"/></span><span><b className="block text-sm leading-tight">Mesures enregistrées</b><span className="text-[11px] text-muted-foreground">Boubou · 12 mesures</span></span></div>
  </div>
 </section>;
}
function Photo({p,className,delai}:{p:{src:string;titre:string}|undefined;className:string;delai:string}){
 return <div className={"absolute animate-flotte overflow-hidden rounded-[1.75rem] border border-white/10 shadow-[0_40px_80px_-30px_rgba(0,0,0,.95)] "+className} style={{animationDelay:delai}}>
  {p?<img src={p.src} alt={p.titre} className="aspect-[3/4] w-full object-cover object-top" loading="eager"/>:<div className="aspect-[3/4] w-full bg-[linear-gradient(160deg,oklch(0.22_0.02_45),oklch(0.14_0.01_45))]"/>}
  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent"/>
 </div>;
}

function Defile({photos}:{photos:{src:string;titre:string}[]}){
 const l=[...photos.slice(0,10),...photos.slice(0,10)];
 return <section id="modeles" className="scroll-mt-24 py-10">
  <div className="reveal mx-auto mb-8 flex max-w-6xl flex-wrap items-end justify-between gap-4 px-5"><Titre sur="La collection" titre={<>Des modèles brodés, <span className="neon-text">prêts à coudre</span></>}/><Link to="/catalogue" className="btn-ligne rounded-full px-5 py-2.5 text-sm">Tout le catalogue <ArrowRight className="h-4 w-4"/></Link></div>
  <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
   <div className="flex w-max animate-defile gap-4 hover:[animation-play-state:paused]">{l.map((p,i)=><Link key={i} to="/catalogue" className="group relative w-60 shrink-0 overflow-hidden rounded-[1.5rem] border border-white/10"><img src={p.src} alt={p.titre} loading="lazy" className="aspect-[3/4] w-full object-cover object-top transition duration-700 group-hover:scale-105"/><div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-10"><p className="line-clamp-1 text-sm font-semibold">{p.titre}</p></div></Link>)}</div>
  </div>
 </section>;
}

function Titre({sur,titre,centre}:{sur:string;titre:ReactNode;centre?:boolean}){return <div className={centre?"mx-auto max-w-2xl text-center":""}><p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-primary">{sur}</p><h2 className="font-display text-5xl font-bold leading-tight">{titre}</h2></div>;}

function Etapes(){
 const e=[{i:Search,t:"Choisissez votre tenue",p:"Parcourez les modèles brodés, portés et photographiés."},{i:Store,t:"Choisissez votre atelier",p:"Un atelier vérifié près de chez vous prend vos mesures."},{i:Flag,t:"Suivez la confection",p:"Reçue, en confection, terminée : vous êtes prévenu à chaque étape."}];
 return <section id="comment" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
  <div className="reveal"><Titre centre sur="Comment ça marche" titre={<>Votre tenue en <span className="neon-text">trois étapes</span></>}/></div>
  <div className="relative mt-14 grid grid-cols-3 gap-5">
   <div aria-hidden className="absolute left-[16%] right-[16%] top-10 block h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"/>
   {e.map(({i:I,t,p},k)=><div key={t} className="reveal relative rounded-[1.75rem] border border-white/[.08] bg-[oklch(0.15_0.01_45/0.7)] p-6 text-center backdrop-blur" style={{transitionDelay:`${k*120}ms`}}>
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
  <div className="relative mx-auto grid max-w-6xl grid-cols-[1fr_1.1fr] items-center gap-12 px-5">
   <div className="reveal space-y-6">
    <Titre sur="Pour les ateliers" titre={<>Tout votre atelier dans <span className="neon-text">une seule application</span></>}/>
    <p className="text-lg text-muted-foreground">Vos clients installent l'application à partir de votre lien et commandent chez vous. Vous gardez la main sur tout : mesures, délais, paiements et échanges.</p>
    <button onClick={commencer} className="btn-or rounded-2xl px-7 py-4 text-lg">Créer mon atelier <ArrowRight className="h-5 w-5"/></button>
   </div>
   <div className="grid grid-cols-2 gap-3">{f.map(({i:I,t,p},k)=><div key={t} className="reveal group rounded-[1.5rem] border border-white/[.08] bg-[oklch(0.15_0.01_45/0.75)] p-5 backdrop-blur transition duration-500 hover:border-primary/50 hover:shadow-[0_0_50px_-18px_oklch(0.7_0.19_45/0.7)]" style={{transitionDelay:`${k*70}ms`}}>
    <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/12 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground"><I className="h-5 w-5"/></span>
    <h3 className="mt-4 font-bold">{t}</h3><p className="mt-1 text-sm text-muted-foreground">{p}</p>
   </div>)}</div>
  </div>
 </section>;
}

function Final({commencer}:{commencer:()=>void}){
 const ref=useRef<HTMLDivElement>(null);
 return <section className="mx-auto max-w-6xl px-5 pb-20 pt-6">
  <div ref={ref} className="reveal relative overflow-hidden rounded-[2.25rem] border border-primary/30 bg-[linear-gradient(160deg,oklch(0.18_0.02_45),oklch(0.11_0.008_45))] px-12 py-20 text-center">
   <div aria-hidden className="animate-brume pointer-events-none absolute -bottom-1/2 left-1/2 h-[30rem] w-[30rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.68_0.21_42/0.5),transparent_65%)] blur-3xl"/>
   <h2 className="relative font-display text-5xl font-bold">Prêt à <span className="neon-text">commencer</span> ?</h2>
   <p className="relative mx-auto mt-4 max-w-xl text-muted-foreground">Créez votre compte en une minute, que vous cherchiez une tenue ou que vous teniez un atelier.</p>
   <div className="relative mt-8 flex justify-center"><BoutonCommencer onClick={commencer} className="rounded-[1.4rem] px-11 py-6 text-2xl shadow-[0_0_50px_-6px_oklch(0.7_0.19_45/0.9)]"><Play className="h-7 w-7"/>Commencer</BoutonCommencer></div>
  </div>
 </section>;
}

function Pied(){return <footer className="border-t border-white/[.06]"><div className="mx-auto flex max-w-6xl flex-row items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground"><Logo/><p>Fait à Niamey pour les ateliers d'Afrique.</p><div className="flex gap-5"><Link to="/catalogue" className="hover:text-foreground">Modèles</Link><Link to="/auth" search={{mode:"login"}} className="hover:text-foreground">Connexion</Link></div></div></footer>;}
