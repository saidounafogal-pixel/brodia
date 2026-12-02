import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function adminClient(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (data !== true) throw new Error("Accès réservé à l'administrateur.");
  return supabaseAdmin;
}

const since = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();

/** Tableau de bord : utilisateurs, numérisations, ventes, revenus, consommation de l'IA. */
export const adminApercu = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const count = async (t: "profiles" | "designs" | "purchases" | "orders", f?: (q: any) => any) => {
      let q: any = db.from(t).select("*", { count: "exact", head: true });
      if (f) q = f(q);
      const { count: c, error } = await q;
      if (error) throw error;
      return c ?? 0;
    };
    const [users, users7, designs, designs7, achats, commandesOk] = await Promise.all([
      count("profiles"), count("profiles", (q) => q.gte("created_at", since(7))),
      count("designs", (q) => q.eq("status", "pret")), count("designs", (q) => q.eq("status", "pret").gte("created_at", since(7))),
      count("purchases"), count("orders", (q) => q.eq("status", "completed")),
    ]);
    const { data: pays } = await db.from("payments").select("amount_xof,credits,created_at").order("created_at", { ascending: false }).limit(1000);
    const revenus = (pays ?? []).reduce((s, p) => s + p.amount_xof, 0);
    const revenus30 = (pays ?? []).filter((p) => p.created_at >= since(30)).reduce((s, p) => s + p.amount_xof, 0);
    const { data: calls } = await db.from("ai_calls").select("design_id,input_tokens,output_tokens,ok,kind,created_at").gte("created_at", since(30)).limit(5000);
    const tokIn = (calls ?? []).reduce((s, c) => s + c.input_tokens, 0);
    const tokOut = (calls ?? []).reduce((s, c) => s + c.output_tokens, 0);
    const designsIA = new Set((calls ?? []).map((c) => c.design_id).filter(Boolean)).size;
    const echecs = (calls ?? []).filter((c) => !c.ok).length;
    const { data: prix } = await db.from("app_settings").select("key,value").in("key", ["prix_ia_entree_usd_mtok", "prix_ia_sortie_usd_mtok", "taux_usd_xof"]);
    const P = Object.fromEntries((prix ?? []).map((p) => [p.key, Number(p.value)]));
    const pin = P["prix_ia_entree_usd_mtok"], pout = P["prix_ia_sortie_usd_mtok"], taux = P["taux_usd_xof"] || 600;
    const coutUsd = pin && pout ? (tokIn / 1e6) * pin + (tokOut / 1e6) * pout : null;
    return {
      users, users7, designs, designs7, achats, commandesOk, revenus, revenus30,
      ia: {
        appels30: calls?.length ?? 0, echecs30: echecs, tokIn, tokOut, designsIA,
        coutUsd30: coutUsd, coutXof30: coutUsd === null ? null : Math.round(coutUsd * taux),
        coutXofParBroderie: coutUsd === null || !designsIA ? null : Math.round((coutUsd * taux) / designsIA),
        tokParBroderie: designsIA ? { in: Math.round(tokIn / designsIA), out: Math.round(tokOut / designsIA) } : null,
      },
    };
  });

export const adminNumerisations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const { data } = await db.from("designs").select("id,user_id,title,status,points,width_mm,height_mm,corrections,preview_path,created_at").order("created_at", { ascending: false }).limit(60);
    const ids = (data ?? []).map((d) => d.id);
    const { data: calls } = ids.length ? await db.from("ai_calls").select("design_id,input_tokens,output_tokens").in("design_id", ids) : { data: [] };
    const tok = new Map<string, { in: number; out: number }>();
    for (const c of calls ?? []) {
      const t = tok.get(c.design_id!) ?? { in: 0, out: 0 };
      t.in += c.input_tokens; t.out += c.output_tokens; tok.set(c.design_id!, t);
    }
    const previews = await Promise.all((data ?? []).map(async (d) => {
      if (!d.preview_path) return null;
      const { data: s } = await db.storage.from("designs").createSignedUrl(d.preview_path, 3600);
      return s?.signedUrl ?? null;
    }));
    return (data ?? []).map((d, i) => ({ ...d, apercu: previews[i], jetons: tok.get(d.id) ?? null }));
  });

export const adminCatalogue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const { data } = await db.from("catalogue_items").select("*").order("sort_order");
    return data ?? [];
  });

export const adminMajModele = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    id: z.string().uuid(), title: z.string().min(2).max(80).optional(), description: z.string().max(400).optional(),
    price_credits: z.number().int().min(0).max(100).optional(), published: z.boolean().optional(), featured: z.boolean().optional(),
    category: z.enum(["col", "plastron", "motif", "bordure", "manche", "ensemble"]).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { id, ...rest } = data;
    const champs = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    const { error } = await db.from("catalogue_items").update({ ...champs, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw new Error("Mise à jour impossible.");
    return { ok: true };
  });

/** Publie une de mes numérisations dans le catalogue (plan + aperçu public). */
export const adminPublierNumerisation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    designId: z.string().uuid(), title: z.string().min(2).max(80), description: z.string().max(400).default(""),
    category: z.enum(["col", "plastron", "motif", "bordure", "manche", "ensemble"]), price_credits: z.number().int().min(0).max(100),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { data: d } = await db.from("designs").select("*").eq("id", data.designId).maybeSingle();
    if (!d || d.status !== "pret" || !d.plan) throw new Error("Numérisation incomplète.");
    const slug = (data.title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "modele") + "-" + d.id.slice(0, 6);
    let preview: string | null = null;
    if (d.preview_path) {
      const { data: file } = await db.storage.from("designs").download(d.preview_path);
      if (file) {
        const path = `${slug}.png`;
        const { error } = await db.storage.from("catalogue").upload(path, file, { contentType: "image/png", upsert: true });
        if (!error) preview = db.storage.from("catalogue").getPublicUrl(path).data.publicUrl;
      }
    }
    const stats = (d.stats ?? {}) as { fils?: string[] };
    const { data: item, error } = await db.from("catalogue_items").insert({
      slug, title: data.title, description: data.description, category: data.category, price_credits: data.price_credits,
      width_mm: d.width_mm, height_mm: d.height_mm, points: d.points, threads: stats.fils ?? d.threads, stats: d.stats,
      preview_path: preview, published: false, source_design_id: d.id, created_by: context.userId,
    }).select("id").single();
    if (error || !item) throw new Error("Publication impossible.");
    await db.from("catalogue_sources").insert({ item_id: item.id, plan: d.plan, width_mm: d.width_mm ?? 150 });
    return { ok: true, id: item.id };
  });

export const adminUtilisateurs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const { data: profils } = await db.from("profiles").select("*").order("created_at", { ascending: false }).limit(200);
    const { data: auth } = await db.auth.admin.listUsers({ page: 1, perPage: 200 });
    const emails = new Map((auth?.users ?? []).map((u) => [u.id, u.email ?? ""]));
    return (profils ?? []).map((p) => ({ ...p, email: emails.get(p.id) ?? "" }));
  });

export const adminAjouterCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ userId: z.string().uuid(), delta: z.number().int().min(-500).max(500), motif: z.string().max(80).default("geste_admin") }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    await db.rpc("add_credits", { _user_id: data.userId, _delta: data.delta, _reason: data.motif || "geste_admin", _ref: `admin:${context.userId}:${Date.now()}` });
    return { ok: true };
  });

export const adminPacks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const [{ data: packs }, { data: settings }] = await Promise.all([
      db.from("credit_packs").select("*").order("sort_order"),
      db.from("app_settings").select("key,value"),
    ]);
    return { packs: packs ?? [], settings: Object.fromEntries((settings ?? []).map((s) => [s.key, s.value])) };
  });

export const adminMajPack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    code: z.string(), name: z.string().min(2).max(40), credits: z.number().int().min(1).max(1000),
    price_xof: z.number().int().min(0).max(10_000_000), chariow_product_id: z.string().max(120).nullable(), active: z.boolean(), highlight: z.boolean(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { error } = await db.from("credit_packs").update({ ...data, chariow_product_id: data.chariow_product_id || null }).eq("code", data.code);
    if (error) throw new Error("Mise à jour impossible.");
    return { ok: true };
  });

const REGLAGES = ["credits_bienvenue", "passes_correction", "whatsapp_support", "prix_ia_entree_usd_mtok", "prix_ia_sortie_usd_mtok", "taux_usd_xof"] as const;
export const adminMajReglage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ key: z.enum(REGLAGES), value: z.union([z.number(), z.string()]) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { error } = await db.from("app_settings").upsert({ key: data.key, value: data.value, updated_at: new Date().toISOString() });
    if (error) throw new Error("Réglage non enregistré.");
    return { ok: true };
  });

export const estAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    return { admin: data === true };
  });
