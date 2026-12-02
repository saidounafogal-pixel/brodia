import { Link, useRouterState } from "@tanstack/react-router";
import { ScanLine, Layers, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { useProfile } from "@/lib/profile";

const TABS = [
  { to: "/numeriser", label: "Numériser", icon: ScanLine },
  { to: "/broderies", label: "Mes broderies", icon: Layers },
  { to: "/compte", label: "Compte", icon: UserRound },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { data: profile } = useProfile();
  return (
    <div className="min-h-screen pb-28">
      <header className="sticky top-0 z-30 glass border-x-0 border-t-0">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <Logo />
          <Link to="/compte" className="rounded-full bg-primary/15 px-3 py-1.5 text-sm font-semibold text-primary">
            {profile ? `${profile.credits} crédit${profile.credits > 1 ? "s" : ""}` : "…"}
          </Link>
        </div>
        <div className="stitch-line opacity-70" />
      </header>
      <main className="mx-auto max-w-xl px-4 pt-5">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md justify-around rounded-[1.6rem] glass px-2 py-2 shadow-2xl">
          {TABS.map(({ to, label, icon: Icon }) => {
            const on = path.startsWith(to);
            return (
              <Link key={to} to={to} className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition ${on ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
