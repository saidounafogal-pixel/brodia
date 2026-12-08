import { createFileRoute } from "@tanstack/react-router";

/** Inscription directe, sans e-mail de confirmation (comme MY FSS : « tout doit être simplifié »). */
export const Route = createFileRoute("/api/inscription")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let b: { email?: string; password?: string; full_name?: string; atelier?: string; phone?: string; country?: string };
        try { b = await request.json(); } catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
        const email = String(b.email ?? "").trim().toLowerCase();
        const password = String(b.password ?? "");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ error: "Adresse e-mail invalide." }, { status: 400 });
        if (password.length < 6) return Response.json({ error: "Mot de passe : 6 caractères minimum." }, { status: 400 });
        const full_name = String(b.full_name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
        const [first_name = "", ...reste] = full_name.split(" ");
        const last_name = reste.join(" ");
        const phone = String(b.phone ?? "").replace(/[^\d+]/g, "").slice(0, 20);
        if (full_name.length < 3) return Response.json({ error: "Indiquez votre nom complet." }, { status: 400 });
        if (!/^\+\d{8,16}$/.test(phone)) return Response.json({ error: "Numéro WhatsApp invalide." }, { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.auth.admin.createUser({
          email, password, email_confirm: true,
          user_metadata: {
            first_name, last_name, full_name, phone,
            country: String(b.country ?? "NE").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) || "NE",
            atelier: String(b.atelier ?? "").trim().slice(0, 80),
          },
        });
        if (error) {
          const exists = /already|exists|registered/i.test(error.message);
          return Response.json({ error: exists ? "Un compte existe déjà avec cet e-mail. Connecte-toi." : "Inscription impossible pour le moment." }, { status: exists ? 409 : 500 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
