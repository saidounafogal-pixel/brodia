import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogOut, Coins, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/lib/profile";

export const Route = createFileRoute("/_authenticated/compte")({ component: Compte });

// Paiement Mobile Money : à brancher (Chariow, comme MY FSS). En attendant, recharge via WhatsApp.
const WHATSAPP_RECHARGE = "";

function Compte() {
  const { data: p } = useProfile();
  const nav = useNavigate();
  return (
    <div className="space-y-4 animate-float-in">
      <h1 className="font-display text-[1.9rem] font-bold">Mon compte</h1>
      <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/25 via-card to-card p-6">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/25 blur-3xl" />
        <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Coins className="h-4 w-4" />Crédits disponibles</p>
        <p className="mt-1 font-display text-6xl font-bold">{p?.credits ?? "…"}</p>
        <p className="mt-1 text-sm text-muted-foreground">1 crédit = 1 broderie numérisée (fichier DST + EXP)</p>
        <div className="stitch-line mt-5 rounded-full opacity-70" />
      </div>
      <a href={WHATSAPP_RECHARGE ? `https://wa.me/${WHATSAPP_RECHARGE}?text=${encodeURIComponent("Bonjour, je veux recharger mes crédits BrodIA (" + (p?.email ?? "") + ")")}` : undefined}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-lg font-bold text-primary-foreground">
        <MessageCircle className="h-5 w-5" /> Recharger mes crédits
      </a>
      <div className="space-y-1 rounded-3xl border border-border bg-card p-5 text-sm">
        <Ligne k="Nom" v={p?.full_name} /><Ligne k="Atelier" v={p?.atelier} /><Ligne k="Téléphone" v={p?.phone} /><Ligne k="E-mail" v={p?.email} />
      </div>
      <button onClick={async () => { await supabase.auth.signOut(); await nav({ to: "/" }); }} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border py-3 font-semibold text-muted-foreground">
        <LogOut className="h-4 w-4" /> Se déconnecter
      </button>
    </div>
  );
}

function Ligne({ k, v }: { k: string; v?: string | null | undefined }) {
  return <div className="flex justify-between gap-4 border-b border-border py-2.5 last:border-0"><span className="text-muted-foreground">{k}</span><span className="truncate font-semibold">{v || "—"}</span></div>;
}
