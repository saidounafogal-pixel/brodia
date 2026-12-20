import { Link, useRouterState } from "@tanstack/react-router";
import { Store, ScanLine, FolderDown, UserRound, Scissors, Home, Users, ClipboardList, Ruler, MessageCircle } from "lucide-react";
import { useCouleurAtelier, LogoAtelier } from "./atelier/marque";
import { useEffect, type ReactNode } from "react";
import { Logo } from "./Logo";
import { Cloche, MenuProfil, PastilleCredits } from "./BarreHaut";
import { useSession } from "@/hooks/use-session";
import { useProfile } from "@/lib/profile";

const TABS = [
  { to: "/catalogue", label: "Catalogue", icon: Store },
  { to: "/numeriser", label: "Numériser", icon: ScanLine },
  { to: "/fichiers", label: "Mes fichiers", icon: FolderDown },
  { to: "/compte", label: "Compte", icon: UserRound },
] as const;

export function AppShell({ children, large = false }: { children: ReactNode; large?: boolean }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const onglet = useRouterState({ select: (s) => (s.location.search as { tab?: string }).tab });
  const session = useSession();
  const { data: profil } = useProfile();
  // Pendant le chargement du profil, on reprend le type d'espace de la dernière visite
  // (sinon on affichait brièvement la barre visiteur « Découvrir / Compte »).
  const cle = session ? "brodia-espace-" + session.user.id : "";
  const memo = (():string|null=>{try{return cle&&typeof window!=="undefined"?localStorage.getItem(cle):null;}catch{return null;}})();
  const enAttente = !!session && !profil;
  const genre = !session ? "visiteur" : profil ? (profil.monAtelier && profil.monAtelier.role!=="client" ? "equipe" : profil.espace==="client" ? (profil.monAtelier?"client-a":"client") : (profil.espace==="atelier"||profil.espace==="admin") ? "pro" : "connecte") : memo;
  useEffect(()=>{if(cle&&profil&&genre)try{localStorage.setItem(cle,genre);}catch{/* stockage indisponible */}},[cle,profil,genre]);
  const atelier = session ? profil?.monAtelier ?? null : null;
  const client = genre==="client"||genre==="client-a";
  const pro=genre==="pro";
  const equipe = genre==="equipe";
  // L'interface prend la couleur de l'atelier, pour son équipe comme pour ses clients.
  useCouleurAtelier(atelier?.couleur);
  type Onglet = { to: string; tab?: string; label: string; icon: typeof Store };
  const tabs: Onglet[] = client
    ? [{ to: "/catalogue", label: "Découvrir", icon: Store }, ...(genre==="client-a"?[{ to: "/atelier", tab: "catalogue", label: "Atelier", icon: Scissors }, { to: "/atelier", tab: "commandes", label: "Commandes", icon: ClipboardList }, { to: "/atelier", tab: "atelier", label: "Mon atelier", icon: MessageCircle }]:[]), { to: "/compte", label: "Compte", icon: UserRound }]
    : equipe
    ? [{ to: "/atelier", tab: "accueil", label: "Accueil", icon: Home }, { to: "/atelier", tab: "clients", label: "Clients", icon: Users }, { to: "/atelier", tab: "commandes", label: "Commandes", icon: ClipboardList }, { to: "/catalogue", label: "Catalogue", icon: Store }, { to: "/compte", label: "Compte", icon: UserRound }]
    : session && pro ? [...TABS.slice(0, 3), { to: "/atelier", label: "Atelier", icon: Scissors }, TABS[3]] : [{to:"/catalogue",label:"Découvrir",icon:Store},...(session?[TABS[3]]:[])];
  const actif = (t: Onglet) => t.tab ? path === "/atelier" && (onglet ?? (client ? "catalogue" : "accueil")) === t.tab : path === t.to || path.startsWith(t.to + "/");
  const largeur = large ? "max-w-6xl" : "max-w-xl";
  return (
    <div className="min-h-screen pb-36">
      {/* Barre du haut flottante : logo, crédits, notifications, profil */}
      <header className="sticky top-0 z-40 px-3 pt-[max(10px,env(safe-area-inset-top))]">
        <div className={`mx-auto flex ${largeur} items-center justify-between gap-2 rounded-full border border-[oklch(0.72_0.19_45/0.22)] bg-[oklch(0.11_0.008_45/0.78)] py-1.5 pl-2 pr-1.5 shadow-[0_0_30px_-14px_oklch(0.7_0.19_45/0.6),0_18px_40px_-20px_rgba(0,0,0,.9)] backdrop-blur-2xl`}>
          <Link to={atelier ? "/atelier" : session ? "/catalogue" : "/"} search={{} as never} className="flex min-w-0 items-center gap-2 pl-1">{atelier ? <><LogoAtelier nom={atelier.nom} logo={atelier.logo} couleur={atelier.couleur} taille={34} /><span className="truncate font-display text-[15px] font-bold">{atelier.nom}</span></> : <Logo />}</Link>
          {session === null ? (
            <Link to="/auth" search={{ mode: "login" }} className="btn-or px-4 py-2 text-sm">Se connecter</Link>
          ) : session ? (
            <div className="flex items-center gap-1.5">
              {pro && <PastilleCredits />}
              <Cloche userId={session.user.id} />
              <MenuProfil />
            </div>
          ) : <span className="h-10" />}
        </div>
      </header>
      <main className={`mx-auto ${large ? "max-w-6xl px-3 pt-5 sm:px-4" : "max-w-xl px-4 pt-5"}`}>{children}</main>
      {/* Barre du bas flottante */}
      <nav className="fixed inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] z-40 px-4">
        <div className="mx-auto flex max-w-sm items-center justify-between gap-1 rounded-full border border-[oklch(0.72_0.19_45/0.22)] bg-[oklch(0.11_0.008_45/0.85)] p-1.5 shadow-[0_0_30px_-14px_oklch(0.7_0.19_45/0.6),0_24px_50px_-18px_rgba(0,0,0,.95),inset_0_1px_0_rgba(255,255,255,.06)] backdrop-blur-2xl">
          {enAttente && !memo ? [0,1,2,3,4].map((i)=><span key={i} className="flex h-[54px] flex-1 items-center justify-center"><span className="h-5 w-5 animate-pulse rounded-full bg-white/10"/></span>) : tabs.map((t) => {
            const on = actif(t), Icon = t.icon;
            return (
              <Link key={t.label} to={t.to} search={(t.tab ? { tab: t.tab } : {}) as never} aria-current={on ? "page" : undefined} className={`relative flex h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold tracking-wide transition active:scale-95 ${on ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {on && <span className="absolute inset-0 rounded-full bg-primary shadow-[0_8px_20px_-8px_var(--primary)]" />}
                <Icon className="relative h-[21px] w-[21px]" strokeWidth={on ? 2.4 : 1.9} />
                <span className="relative">{t.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
