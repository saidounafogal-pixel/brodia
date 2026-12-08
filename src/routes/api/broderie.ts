import { createFileRoute } from "@tanstack/react-router";

/** Fin de numérisation : enregistre les fichiers (DST, EXP, aperçu, photo) dans le stockage privé.
 *  (Le remboursement d'une analyse ratée est décidé uniquement côté serveur, dans /api/ia.) */
export const Route = createFileRoute("/api/broderie")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { getUserFromRequest } = await import("@/lib/auth.server");
        const user = await getUserFromRequest(request);
        if (!user) return Response.json({ error: "Non connecté." }, { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const form = await request.formData();
        const id = String(form.get("designId") ?? "");
        const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,status").eq("id", id).maybeSingle();
        if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });

        if (d.status !== "analyse") return Response.json({ error: "Broderie déjà enregistrée." }, { status: 409 });

        const files: Record<string, [string, string]> = {
          dst: ["broderie.dst", "application/octet-stream"],
          exp: ["broderie.exp", "application/octet-stream"],
          preview: ["apercu.png", "image/png"],
          source: ["photo.jpg", "image/jpeg"],
        };
        const paths: Record<string, string> = {};
        for (const [field, [name, type]] of Object.entries(files)) {
          const f = form.get(field);
          if (!(f instanceof File) || f.size === 0 || f.size > 12 * 1024 * 1024) {
            if (field === "dst") return Response.json({ error: "Fichier DST manquant." }, { status: 400 });
            continue;
          }
          const path = `${user.userId}/${id}/${name}`;
          const { error } = await supabaseAdmin.storage.from("designs").upload(path, f, { contentType: type, upsert: true });
          if (error) return Response.json({ error: "Enregistrement impossible." }, { status: 500 });
          paths[field] = path;
        }
        let stats: any = {}, plan: any = null;
        try { stats = JSON.parse(String(form.get("stats") ?? "{}")); } catch { /* ignoré */ }
        try { plan = JSON.parse(String(form.get("plan") ?? "null")); } catch { /* ignoré */ }
        try { const c = JSON.parse(String(form.get("controle") ?? "null")); if (c && typeof c === "object") stats.controle = c; } catch { /* ignoré */ }
        await supabaseAdmin.from("designs").update({
          status: "pret",
          dst_path: paths["dst"] ?? null, exp_path: paths["exp"] ?? null,
          preview_path: paths["preview"] ?? null, source_path: paths["source"] ?? null,
          width_mm: Number(stats.largeur_mm) || null, height_mm: Number(stats.hauteur_mm) || null,
          points: Number(stats.points) || null, threads: stats.ordre_aiguilles ?? null, stats, plan,
          updated_at: new Date().toISOString(),
        }).eq("id", id);
        return Response.json({ ok: true });
      },
    },
  },
});
