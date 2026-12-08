import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Achat d'un modèle du catalogue avec des crédits (atomique, côté base). */
export const acheterModele = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ itemId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("buy_item", { _user_id: context.userId, _item_id: data.itemId });
    if (error) {
      if (/CREDITS_EPUISES/.test(error.message)) return { ok: false as const, code: "credits", message: "Crédits insuffisants pour ce modèle." };
      if (/MODELE_INDISPONIBLE/.test(error.message)) return { ok: false as const, code: "indispo", message: "Ce modèle n'est plus disponible." };
      return { ok: false as const, code: "erreur", message: "Achat impossible pour le moment." };
    }
    return { ok: true as const, deja: r === "DEJA_ACHETE" };
  });

/** Plan source d'un modèle acheté : le fichier machine est fabriqué dans le téléphone, à la taille choisie. */
export const planModele = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ itemId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: achat }, { data: admin }] = await Promise.all([
      supabaseAdmin.from("purchases").select("id").eq("user_id", context.userId).eq("item_id", data.itemId).maybeSingle(),
      supabaseAdmin.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    if (!achat && admin !== true) throw new Error("Modèle non acheté.");
    const { data: item } = await supabaseAdmin.from("catalogue_items").select("slug,title,width_mm,fabric").eq("id", data.itemId).maybeSingle();
    if (!item) throw new Error("Modèle introuvable.");
    const { data: src } = await supabaseAdmin.from("catalogue_sources").select("plan,width_mm").eq("item_id", data.itemId).maybeSingle();
    if (src) return { title: item.title, slug: item.slug, plan: JSON.stringify(src.plan), width: Number(src.width_mm) };
    throw new Error("Fichier source manquant.");
  });

/** Lien de téléchargement signé (10 min) pour un fichier d'une de mes numérisations. */
export const lienFichier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ designId: z.string().uuid(), format: z.enum(["dst", "exp", "preview", "source"]), emplacement: z.number().int().min(0).max(6).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: d } = await supabaseAdmin.from("designs").select("user_id,title,dst_path,exp_path,preview_path,source_path,stats").eq("id", data.designId).maybeSingle();
    if (!d || d.user_id !== context.userId) throw new Error("Fichier introuvable.");
    const emp = data.emplacement ? ((d.stats as { emplacements?: Record<string, string>[] } | null)?.emplacements?.[data.emplacement] ?? null) : null;
    const path = emp ? emp[data.format] : { dst: d.dst_path, exp: d.exp_path, preview: d.preview_path, source: d.source_path }[data.format];
    if (!path) throw new Error("Fichier indisponible.");
    const nom = `${(d.title || "broderie").replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 40)}${emp?.["nom"] ? "_" + emp["nom"] : ""}.${data.format === "preview" ? "png" : data.format === "source" ? "jpg" : data.format}`;
    const { data: s, error } = await supabaseAdmin.storage.from("designs").createSignedUrl(path, 600, { download: nom });
    if (error || !s) throw new Error("Lien indisponible.");
    return { url: s.signedUrl };
  });
