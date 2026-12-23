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

        // Retouche (supprimer, alléger, taille) d'une broderie déjà prête : fichiers remplacés, sans IA ni crédit.
        if (form.get("retouche") === "1") {
          if (d.status !== "pret") return Response.json({ error: "Broderie pas encore terminée." }, { status: 409 });
          const maj: Record<string, string> = {};
          for (const [champ, nom, type] of [["dst", "broderie.dst", "application/octet-stream"], ["exp", "broderie.exp", "application/octet-stream"], ["preview", "apercu.png", "image/png"]] as const) {
            const f = form.get(champ);
            if (!(f instanceof File) || f.size === 0 || f.size > 12 * 1024 * 1024) return Response.json({ error: "Fichier retouché manquant." }, { status: 400 });
            const path = `${user.userId}/${id}/${nom}`;
            const { error } = await supabaseAdmin.storage.from("designs").upload(path, f, { contentType: type, upsert: true });
            if (error) return Response.json({ error: "Enregistrement impossible." }, { status: 500 });
            maj[champ] = path;
          }
          const { data: avant } = await supabaseAdmin.from("designs").select("stats").eq("id", id).maybeSingle();
          let stats: any = {}, plan: any = null;
          try { stats = JSON.parse(String(form.get("stats") ?? "{}")); } catch { /* ignoré */ }
          try { plan = JSON.parse(String(form.get("plan") ?? "null")); } catch { /* ignoré */ }
          const ancien = (avant?.stats ?? {}) as Record<string, unknown>;
          if (ancien["controle"]) stats.controle = ancien["controle"];
          if (ancien["emplacements"]) stats.emplacements = ancien["emplacements"];
          stats.retouche = new Date().toISOString();
          await supabaseAdmin.from("designs").update({
            dst_path: maj["dst"] ?? null, exp_path: maj["exp"] ?? null, preview_path: maj["preview"] ?? null,
            width_mm: Number(stats.largeur_mm) || null, height_mm: Number(stats.hauteur_mm) || null,
            points: Number(stats.points) || null, threads: stats.ordre_aiguilles ?? null, stats, ...(plan ? { plan } : {}),
            updated_at: new Date().toISOString(),
          }).eq("id", id).eq("user_id", user.userId);
          return Response.json({ ok: true });
        }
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
        // autres emplacements du vêtement (manches, dos…) : un fichier par cadre de machine
        const emplacements: { nom: string; stats?: unknown; dst?: string; exp?: string; preview?: string }[] = [];
        try { const e = JSON.parse(String(form.get("emplacements") ?? "[]")); if (Array.isArray(e)) for (const x of e.slice(0, 6)) emplacements.push({ nom: String(x?.nom ?? "").slice(0, 30), stats: x?.stats }); } catch { /* ignoré */ }
        for (let n = 1; n < emplacements.length; n++) {
          for (const [champ, ext, type] of [["dst", "dst", "application/octet-stream"], ["exp", "exp", "application/octet-stream"], ["preview", "png", "image/png"]] as const) {
            const f = form.get(`${champ}_${n}`);
            if (!(f instanceof File) || f.size === 0 || f.size > 12 * 1024 * 1024) continue;
            const path = `${user.userId}/${id}/emplacement-${n}.${ext}`;
            const { error } = await supabaseAdmin.storage.from("designs").upload(path, f, { contentType: type, upsert: true });
            if (!error) emplacements[n]![champ] = path;
          }
        }
        let stats: any = {}, plan: any = null;
        try { stats = JSON.parse(String(form.get("stats") ?? "{}")); } catch { /* ignoré */ }
        try { plan = JSON.parse(String(form.get("plan") ?? "null")); } catch { /* ignoré */ }
        try { const c = JSON.parse(String(form.get("controle") ?? "null")); if (c && typeof c === "object") stats.controle = c; } catch { /* ignoré */ }
        if (emplacements.length > 1) stats.emplacements = emplacements;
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
