import { Link, useRouterState } from "@tanstack/react-router";
import { Store, ScanLine, FolderDown, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { Piece } from "./ui-brodia";
import { useProfile } from "@/lib/profile";
import { useSession } from "@/hooks/use-session";

const TABS = [
  { to: "/catalogue", label: "Catalogue", icon: Store },
  { to: "/numeriser", label: "Numériser", icon: ScanLine },
  { to: "/fichiers", label: "Mes fichiers", icon: FolderDown },
  { to: "/compte", label: "Compte", icon: UserRound },
] as const;

export function AppShell({ children, large = false }: { children: ReactNode; large?: boolean }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const session = useSession();
  const { data: profile } = useProfile();
  return (
    <div className="min-h-screen pb-32">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[oklch(0.17_0.035_272/0.78)] backdrop-blur-xl">
        <div className={`mx-auto flex ${large ? "max-w-6xl" : "max-w-xl"} items-center justify-between px-4 py-3`}>
          <Link to={session ? "/catalogue" : "/"}><Logo /></Link>
          {session === null ? (
            <Link to="/auth" search={{ mode: "login" }} className="btn-or px-4 py-2 text-sm">Se connecter</Link>
          ) : (
            <Link to="/compte" className="flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 py-1.5 pl-1.5 pr-3.5 text-sm font-bold text-primary">
              <Piece className="h-6 w-6" />{profile ? (profile.admin ? "∞" : profile.credits) : "…"}
            </Link>
          )}
        </div>
      </header>
      <main className={`mx-auto ${large ? "max-w-6xl px-3 pt-5 sm:px-4" : "max-w-xl px-4 pt-6"}`}>{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md justify-around gap-1 rounded-[1.7rem] border border-white/10 bg-[oklch(0.22_0.04_272/0.86)] p-1.5 shadow-[0_20px_50px_-15px_rgba(0,0,0,.8)] backdrop-blur-xl">
          {TABS.map(({ to, label, icon: Icon }) => {
            const on = path === to || path.startsWith(to + "/");
            return (
              <Link key={to} to={to} className={`relative flex flex-1 flex-col items-center gap-1 rounded-[1.3rem] py-2 text-[10.5px] font-bold transition ${on ? "text-primary-foreground" : "text-muted-foreground"}`}>
                {on && <span className="absolute inset-0 rounded-[1.3rem] bg-gradient-to-b from-[oklch(0.86_0.12_82)] to-[oklch(0.74_0.14_72)] shadow-lg shadow-primary/25" />}
                <Icon className="relative h-[22px] w-[22px]" strokeWidth={on ? 2.4 : 2} />
                <span className="relative">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
