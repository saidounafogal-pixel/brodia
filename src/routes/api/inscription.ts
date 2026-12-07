import { createFileRoute } from "@tanstack/react-router";

/** Inscription directe, sans e-mail de confirmation (comme MY FSS : « tout doit être simplifié »). */
export const Route = createFileRoute("/api/inscription")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let b: { email?: string; password?: string; first_name?: string; last_name?: string; atelier?: string; phone?: string; country?: string };
        try { b = await request.json(); } catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
        const email = String(b.email ?? "").trim().toLowerCase();
        const password = String(b.password ?? "");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ error: "Adresse e-mail invalide." }, { status: 400 });
        if (password.length < 6) return Response.json({ error: "Mot de passe : 6 caractères minimum." }, { status: 400 });
        const first_name = String(b.first_name ?? "").trim().slice(0, 40);
        const last_name = String(b.last_name ?? "").trim().slice(0, 40);
        const phone = String(b.phone ?? "").replace(/[^\d+]/g, "").slice(0, 20);
        if (!first_name || !last_name) return Response.json({ error: "Prénom et nom obligatoires." }, { status: 400 });
        if (!/^\+\d{8,16}$/.test(phone)) return Response.json({ error: "Numéro WhatsApp invalide." }, { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.auth.admin.createUser({
          email, password, email_confirm: true,
          user_metadata: {
            first_name, last_name, full_name: `${first_name} ${last_name}`, phone,
            country: String(b.country ?? "NE").toUpperCase().slice(0, 2),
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
