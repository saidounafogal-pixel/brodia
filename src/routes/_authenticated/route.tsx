import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth", search: { mode: "login" } });
    // compte créé avec Google : profil (prénom, nom, WhatsApp) à compléter une fois
    const { data: p } = await supabase.from("profiles").select("full_name,phone").eq("id", data.session.user.id).maybeSingle();
    if (p && !(p.full_name && p.full_name.trim().length >= 3 && p.phone)) throw redirect({ to: "/bienvenue" });
    // présence du jour (utilisateurs actifs), une fois par jour et par appareil
    const jour = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem("brodia-actif") !== jour) {
        void supabase.rpc("touch_activity").then(({ error }) => { if (!error) localStorage.setItem("brodia-actif", jour); });
      }
    } catch { /* stockage indisponible */ }
  },
  component: () => <AppShell><Outlet /></AppShell>,
});
