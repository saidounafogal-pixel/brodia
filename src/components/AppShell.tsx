import { Link, useRouterState } from "@tanstack/react-router";
import { Store, ScanLine, FolderDown, UserRound, Scissors } from "lucide-react";
import type { ReactNode } from "react";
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
  const session = useSession();
  const { data: profil } = useProfile();
  const client = !!session && profil?.espace === "client";
  // Le client final d'un atelier ne voit ni numérisation, ni fichiers machine, ni crédits.
  const tabs = client ? [{to:"/atelier" as const,label:"Mon atelier",icon:Scissors}, TABS[3]] : session ? [...TABS.slice(0,3), {to:"/atelier" as const,label:"Atelier",icon:Scissors}, TABS[3]] : TABS;
  const largeur = large ? "max-w-6xl" : "max-w-xl";
  return (
    <div className="min-h-screen pb-36">
      {/* Barre du haut flottante : logo, crédits, notifications, profil */}
      <header className="sticky top-0 z-40 px-3 pt-[max(10px,env(safe-area-inset-top))]">
        <div className={`mx-auto flex ${largeur} items-center justify-between gap-2 rounded-full border border-white/[0.09] bg-[oklch(0.2_0.04_272/0.72)] py-1.5 pl-2 pr-1.5 shadow-[0_18px_40px_-20px_rgba(0,0,0,.9)] backdrop-blur-2xl`}>
          <Link to={client ? "/atelier" : session ? "/catalogue" : "/"} className="pl-1"><Logo /></Link>
          {session === null ? (
            <Link to="/auth" search={{ mode: "login" }} className="btn-or px-4 py-2 text-sm">Se connecter</Link>
          ) : session ? (
            <div className="flex items-center gap-1.5">
              {!client && <PastilleCredits />}
              <Cloche userId={session.user.id} />
              <MenuProfil />
            </div>
          ) : <span className="h-10" />}
        </div>
      </header>
      <main className={`mx-auto ${large ? "max-w-6xl px-3 pt-5 sm:px-4" : "max-w-xl px-4 pt-5"}`}>{children}</main>
      {/* Barre du bas flottante */}
      <nav className="fixed inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] z-40 px-4">
        <div className="mx-auto flex max-w-sm items-center justify-between gap-1 rounded-full border border-white/[0.1] bg-[oklch(0.2_0.04_272/0.8)] p-1.5 shadow-[0_24px_50px_-18px_rgba(0,0,0,.95),inset_0_1px_0_rgba(255,255,255,.06)] backdrop-blur-2xl">
          {tabs.map(({ to, label, icon: Icon }) => {
            const on = path === to || path.startsWith(to + "/");
            return (
              <Link key={to} to={to} aria-current={on ? "page" : undefined} className={`relative flex h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold tracking-wide transition active:scale-95 ${on ? "text-[oklch(0.2_0.04_272)]" : "text-muted-foreground hover:text-foreground"}`}>
                {on && <span className="absolute inset-0 rounded-full bg-gradient-to-b from-[oklch(0.88_0.11_84)] to-[oklch(0.72_0.14_70)] shadow-[0_8px_20px_-8px_oklch(0.79_0.135_78)]" />}
                <Icon className="relative h-[21px] w-[21px]" strokeWidth={on ? 2.4 : 1.9} />
                <span className="relative">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
