import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Bell, CheckCheck, FolderDown, ScanLine, Settings, LayoutDashboard, LifeBuoy, LogOut, UserRound, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/lib/profile";
import { Piece } from "./ui-brodia";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";

type Notif = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

function depuis(d: string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Cloche : notifications de l'app, mises à jour en direct. */
export function Cloche({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const { data } = useQuery({
    queryKey: ["notifications", userId],
    queryFn: async () => {
      const { data } = await supabase.from("notifications").select("id,title,body,link,read_at,created_at").order("created_at", { ascending: false }).limit(30);
      return (data ?? []) as Notif[];
    },
    refetchInterval: 120_000,
  });
  useEffect(() => {
    const ch = supabase.channel(`notif-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
        void qc.invalidateQueries({ queryKey: ["notifications", userId] });
        void qc.invalidateQueries({ queryKey: ["profil"] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [userId, qc]);
  const nonLues = (data ?? []).filter((n) => !n.read_at).length;
  async function lire(id?: string) {
    await supabase.rpc("lire_notifications", id ? { _id: id } : {});
    await qc.invalidateQueries({ queryKey: ["notifications", userId] });
  }
  return (
    <Popover>
      <PopoverTrigger aria-label={nonLues ? `${nonLues} notification(s) non lue(s)` : "Notifications"} className="relative grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-foreground transition hover:bg-white/[0.08] active:scale-95">
        <Bell className="h-[18px] w-[18px]" />
        {nonLues > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[oklch(0.64_0.2_25)] px-1 text-[10px] font-extrabold text-white ring-2 ring-[oklch(0.13_0.012_45)]">{nonLues > 9 ? "9+" : nonLues}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="w-[min(92vw,22rem)] overflow-hidden rounded-2xl border-white/10 bg-[oklch(0.17_0.012_45/0.97)] p-0 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <p className="font-display text-base font-semibold">Notifications</p>
          {nonLues > 0 && <button onClick={() => void lire()} className="flex items-center gap-1 text-xs font-semibold text-primary"><CheckCheck className="h-3.5 w-3.5" />Tout lire</button>}
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {!data?.length ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">Aucune notification pour l'instant.</p>
          ) : data.map((n) => (
            <button key={n.id} onClick={() => { void lire(n.id); if (n.link) router.history.push(n.link); }}
              className={`flex w-full gap-3 border-b border-white/[0.05] px-4 py-3 text-left transition last:border-0 hover:bg-white/[0.04] ${n.read_at ? "opacity-70" : ""}`}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-primary"}`} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-snug">{n.title}</span>
                {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>}
                <span className="mt-1 block text-[10px] uppercase tracking-wide text-muted-foreground/70">{depuis(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function initiales(nom?: string | null, email?: string) {
  const b = (nom || email || "?").trim().split(/\s+/).map((m) => m[0]).join("").slice(0, 2);
  return b.toUpperCase();
}

/** Menu profil : compte, fichiers, recharge, support, administration, déconnexion. */
export function MenuProfil() {
  const { data: p } = useProfile();
  const nav = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Mon profil" className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[oklch(0.8_0.19_58)] to-[oklch(0.66_0.13_65)] text-sm font-extrabold text-[oklch(0.16_0.012_45)] shadow-lg shadow-primary/20 ring-2 ring-white/10 transition active:scale-95">
        {initiales(p?.full_name, p?.email)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="w-64 rounded-2xl border-white/10 bg-[oklch(0.17_0.012_45/0.97)] p-1.5 backdrop-blur-xl">
        <DropdownMenuLabel className="px-3 py-2">
          <p className="truncate font-display text-base font-semibold">{p?.full_name || p?.atelier || "Mon atelier"}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{p?.email}</p>
          {(p?.espace === "atelier" || p?.espace === "admin") && <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2 py-0.5 text-xs font-bold text-primary"><Piece className="h-4 w-4" />{p?.admin ? "Illimité · admin" : p?.test ? "Phase de test · gratuit" : `${p?.credits ?? "…"} crédit${(p?.credits ?? 0) > 1 ? "s" : ""}`}</p>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-white/[0.07]" />
        <DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5" onSelect={() => void nav({ to: "/compte" })}><UserRound className="h-4 w-4" />Mon compte</DropdownMenuItem>
        {(p?.espace === "atelier" || p?.espace === "admin") && <>{!p?.test&&<DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5" onSelect={() => void nav({ to: "/compte" })}><Wallet className="h-4 w-4" />Recharger mes crédits</DropdownMenuItem>}
        <DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5" onSelect={() => void nav({ to: "/fichiers" })}><FolderDown className="h-4 w-4" />Mes fichiers</DropdownMenuItem>
        <DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5" onSelect={() => void nav({ to: "/numeriser" })}><ScanLine className="h-4 w-4" />Numériser une broderie</DropdownMenuItem>
        {p?.monAtelier && p.monAtelier.role !== "client" && <DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5" onSelect={() => void nav({ to: "/atelier", search: { tab: "reglages" } })}><Settings className="h-4 w-4" />Réglages de l'atelier</DropdownMenuItem>}</>}
        <DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5" onSelect={() => void nav({ to: "/support", search: { t: "" } })}><LifeBuoy className="h-4 w-4" />Support client</DropdownMenuItem>
        {p?.admin && <DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5 text-primary" onSelect={() => void nav({ to: "/admin" })}><LayoutDashboard className="h-4 w-4" />Administration</DropdownMenuItem>}
        <DropdownMenuSeparator className="bg-white/[0.07]" />
        <DropdownMenuItem className="gap-2.5 rounded-xl px-3 py-2.5 text-muted-foreground" onSelect={async () => { await supabase.auth.signOut(); await nav({ to: "/" }); }}><LogOut className="h-4 w-4" />Se déconnecter</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PastilleCredits() {
  const { data: p } = useProfile();
  return (
    <Link to="/compte" aria-label="Mes crédits" className="flex h-10 items-center gap-1.5 rounded-full border border-primary/35 bg-gradient-to-b from-primary/20 to-primary/5 pl-1.5 pr-3 text-sm font-extrabold text-primary transition active:scale-95">
      <Piece className="h-7 w-7" />{p ? (p.illimite ? "∞" : p.credits) : "…"}
    </Link>
  );
}
