import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { FORMATS_MAITRES, BUCKET_MAITRES, cheminMaitre, lireBase64, verifierFormat, manifeste, type ManifesteMaitre } from "./catalogue-maitres";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function adminClient(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (data !== true) throw new Error("Accès réservé à l'administrateur.");
  return supabaseAdmin;
}

type Db = Awaited<ReturnType<typeof adminClient>>;
async function journal(db: Db, adminId: string, action: string, cible: string | null, details?: unknown) {
  await db.from("admin_logs").insert({ admin_id: adminId, action, cible, details: (details ?? null) as Json });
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
    const { data: calls } = ids.length ? await db.from("ai_calls").select("design_id,input_tokens,output_tokens,cost_usd").in("design_id", ids) : { data: [] };
    const tok = new Map<string, { in: number; out: number; usd: number }>();
    type Appel = { design_id: string | null; input_tokens: number; output_tokens: number; cost_usd: number | null };
    for (const c of (calls ?? []) as unknown as Appel[]) {
      const t = tok.get(c.design_id!) ?? { in: 0, out: 0, usd: 0 };
      t.in += c.input_tokens; t.out += c.output_tokens; t.usd += Number(c.cost_usd ?? 0); tok.set(c.design_id!, t);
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
    sort_order: z.number().int().min(0).max(10000).optional(), tags: z.array(z.string().max(30)).max(12).optional(),
    category: z.enum(["col", "plastron", "motif", "bordure", "manche", "ensemble"]).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { id, ...rest } = data;
    const champs = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    const { error } = await db.from("catalogue_items").update({ ...champs, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw new Error("Mise à jour impossible.");
    await journal(db, context.userId, "modele_modifie", id, champs);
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
    await journal(db, context.userId, "modele_publie_depuis_numerisation", item.id, { designId: d.id, title: data.title });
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
    const { error } = await db.rpc("add_credits", { _user_id: data.userId, _delta: data.delta, _reason: data.motif || "geste_admin", _ref: `admin:${context.userId}:${Date.now()}` });
    if (error) throw new Error("Crédits non modifiés.");
    await journal(db, context.userId, "credits", data.userId, { delta: data.delta, motif: data.motif });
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
    await journal(db, context.userId, "pack_modifie", data.code, data);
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
    await journal(db, context.userId, "reglage", data.key, { value: data.value });
    return { ok: true };
  });

/** Coefficients du prix automatique des numérisations (complexité du fichier produit). */
export const adminTarifNumerisation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ base: z.number().min(0).max(100), par10kPoints: z.number().min(0).max(100), parCouleurSup: z.number().min(0).max(100), par100Coupes: z.number().min(0).max(100), parEmplacementSup: z.number().min(0).max(100), parDollarIA: z.number().min(0).max(1000), min: z.number().int().min(1).max(100), max: z.number().int().min(1).max(100) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const value = { ...data, max: Math.max(data.min, data.max) };
    const { error } = await db.from("app_settings").upsert({ key: "tarif_numerisation", value, updated_at: new Date().toISOString() });
    if (error) throw new Error("Tarif non enregistré.");
    await journal(db, context.userId, "reglage", "tarif_numerisation", value);
    return { ok: true };
  });

export const estAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    return { admin: data === true };
  });

// ---------------------------------------------------------------------------
// Pilotage complet
// ---------------------------------------------------------------------------

/** Toutes les statistiques (argent, utilisateurs, numérisations, catalogue, IA, crédits, séries par jour). */
export const adminStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ jours: z.number().int().min(1).max(3650) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { data: s, error } = await db.rpc("admin_stats", { p_days: data.jours });
    if (error) throw new Error("Statistiques indisponibles.");
    return JSON.stringify(s);
  });

/** Liste enrichie des utilisateurs : contact, crédits, dépenses, activité, statut. */
export const adminClients = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const [{ data: profils }, auth, { data: roles }, { data: des }, { data: ach }, { data: pay }, { data: act }] = await Promise.all([
      db.from("profiles").select("*").order("created_at", { ascending: false }).limit(5000),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      db.from("user_roles").select("user_id,role").eq("role", "admin"),
      db.from("designs").select("user_id").eq("status", "pret").limit(50000),
      db.from("purchases").select("user_id").limit(50000),
      db.from("payments").select("user_id,amount_xof").eq("status", "succeeded").limit(50000),
      db.from("activity_days").select("user_id,day").order("day", { ascending: false }).limit(50000),
    ]);
    const compte = <T extends { user_id: string | null }>(rows: T[] | null, val?: (r: T) => number) => {
      const m = new Map<string, number>();
      for (const r of rows ?? []) if (r.user_id) m.set(r.user_id, (m.get(r.user_id) ?? 0) + (val ? val(r) : 1));
      return m;
    };
    const nbDes = compte(des), nbAch = compte(ach), paye = compte(pay, (r) => r.amount_xof);
    const derniere = new Map<string, string>();
    for (const a of act ?? []) if (!derniere.has(a.user_id)) derniere.set(a.user_id, a.day);
    const admins = new Set((roles ?? []).map((r) => r.user_id));
    const users = new Map((auth.data?.users ?? []).map((u) => [u.id, u]));
    return (profils ?? []).map((p) => {
      const u = users.get(p.id);
      return {
        id: p.id, prenom: p.first_name, nom: p.last_name, full_name: p.full_name, atelier: p.atelier, phone: p.phone, pays: p.country,
        credits: p.credits, created_at: p.created_at, email: u?.email ?? "", fournisseur: (u?.app_metadata?.["provider"] as string) ?? "email",
        derniere_connexion: u?.last_sign_in_at ?? null, derniere_activite: derniere.get(p.id) ?? null,
        suspendu: !!(u?.banned_until && new Date(u.banned_until) > new Date()), admin: admins.has(p.id),
        numerisations: nbDes.get(p.id) ?? 0, achats: nbAch.get(p.id) ?? 0, paye_xof: paye.get(p.id) ?? 0,
      };
    });
  });

/** Fiche complète d'un utilisateur : mouvements de crédits, numérisations, achats, commandes. */
export const adminFicheClient = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ userId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const [{ data: ledger }, { data: designs }, { data: achats }, { data: commandes }] = await Promise.all([
      db.from("credit_ledger").select("delta,reason,created_at").eq("user_id", data.userId).order("created_at", { ascending: false }).limit(100),
      db.from("designs").select("id,title,status,points,width_mm,height_mm,credit_refunded,created_at").eq("user_id", data.userId).order("created_at", { ascending: false }).limit(50),
      db.from("purchases").select("price_credits,created_at,catalogue_items(title)").eq("user_id", data.userId).order("created_at", { ascending: false }).limit(50),
      db.from("orders").select("pack_code,credits,amount_xof,status,created_at").eq("user_id", data.userId).order("created_at", { ascending: false }).limit(50),
    ]);
    return { ledger: ledger ?? [], designs: designs ?? [], achats: achats ?? [], commandes: commandes ?? [] };
  });

export const adminSuspendre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ userId: z.string().uuid(), suspendre: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.userId === context.userId) throw new Error("Impossible de vous suspendre vous-même.");
    const db = await adminClient(context.userId);
    const { error } = await db.auth.admin.updateUserById(data.userId, { ban_duration: data.suspendre ? "876000h" : "none" });
    if (error) throw new Error("Action impossible.");
    await journal(db, context.userId, data.suspendre ? "compte_suspendu" : "compte_reactive", data.userId);
    return { ok: true };
  });

export const adminRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ userId: z.string().uuid(), admin: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.userId === context.userId && !data.admin) throw new Error("Vous ne pouvez pas retirer vos propres droits.");
    const db = await adminClient(context.userId);
    const { error } = data.admin
      ? await db.from("user_roles").insert({ user_id: data.userId, role: "admin" })
      : await db.from("user_roles").delete().eq("user_id", data.userId).eq("role", "admin");
    if (error && !/duplicate/i.test(error.message)) throw new Error("Action impossible.");
    await journal(db, context.userId, data.admin ? "admin_ajoute" : "admin_retire", data.userId);
    return { ok: true };
  });

/** Commandes et paiements (toutes, avec le client). */
export const adminCommandes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const { data: o } = await db.from("orders").select("*").order("created_at", { ascending: false }).limit(1000);
    const ids = [...new Set((o ?? []).map((x) => x.user_id))];
    const { data: p } = ids.length ? await db.from("profiles").select("id,full_name,phone").in("id", ids) : { data: [] };
    const noms = new Map((p ?? []).map((x) => [x.id, x]));
    return (o ?? []).map((x) => ({ ...x, client: noms.get(x.user_id)?.full_name ?? null, phone: noms.get(x.user_id)?.phone ?? null }));
  });

/** Valider à la main une commande payée (ex. paiement reçu hors Chariow) : crédite une seule fois. */
export const adminValiderCommande = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderId: z.string().uuid(), note: z.string().max(200).default("") }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { data: o } = await db.from("orders").select("*").eq("id", data.orderId).maybeSingle();
    if (!o) throw new Error("Commande introuvable.");
    if (o.status === "completed") throw new Error("Commande déjà validée.");
    const ref = `manuel:${o.id}`;
    const { error: e1 } = await db.from("payments").insert({ provider: "manuel", provider_ref: ref, user_id: o.user_id, order_id: o.id, amount_xof: o.amount_xof, credits: o.credits, status: "succeeded" });
    if (e1) throw new Error("Déjà enregistré.");
    await db.rpc("add_credits", { _user_id: o.user_id, _delta: o.credits, _reason: "achat_pack", _ref: ref });
    await db.from("orders").update({ status: "completed", paid_amount_xof: o.amount_xof, note: data.note || "Validée manuellement", updated_at: new Date().toISOString() }).eq("id", o.id);
    await journal(db, context.userId, "commande_validee_manuellement", o.id, { montant: o.amount_xof, credits: o.credits });
    return { ok: true };
  });

/** Appels à l'IA (coût, durée, erreurs) pour le suivi technique. */
export const adminAppelsIA = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const { data } = await db.from("ai_calls").select("*").order("created_at", { ascending: false }).limit(300);
    return data ?? [];
  });

/** Journaux : actions admin, webhooks de paiement, ventes traitées. */
export const adminJournaux = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminClient(context.userId);
    const [{ data: actions }, { data: webhooks }, { data: ventes }] = await Promise.all([
      db.from("admin_logs").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("webhook_raw_logs").select("id,source,extracted_sale_id,needs_manual_review,note,created_at").order("created_at", { ascending: false }).limit(200),
      db.from("processed_sales").select("*").order("created_at", { ascending: false }).limit(200),
    ]);
    return JSON.stringify({ actions: actions ?? [], webhooks: webhooks ?? [], ventes: ventes ?? [] });
  });

export const adminMarquerWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    await db.from("webhook_raw_logs").update({ needs_manual_review: false }).eq("id", data.id);
    await journal(db, context.userId, "webhook_traite", data.id);
    return { ok: true };
  });

const CATS = ["col", "plastron", "motif", "bordure", "manche", "ensemble"] as const;

/** Ajoute un modèle à la bibliothèque à partir d'un tracé fait dans le navigateur de l'admin. */
export const adminCreerModele = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    title: z.string().min(2).max(80), description: z.string().max(400).default(""), category: z.enum(CATS),
    price_credits: z.number().int().min(0).max(100), published: z.boolean(), featured: z.boolean(),
    tags: z.array(z.string().max(30)).max(12).default([]),
    plan: z.string().max(3_000_000), width_mm: z.number().min(20).max(400), height_mm: z.number().min(10).max(400),
    points: z.number().int().min(0), threads: z.array(z.string().max(9)).max(20), stats: z.record(z.unknown()).default({}),
    apercuPng: z.string().max(4_000_000),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    let plan: unknown;
    try { plan = JSON.parse(data.plan); } catch { throw new Error("Plan invalide."); }
    const base = data.title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "modele";
    const slug = `${base}-${Math.random().toString(36).slice(2, 7)}`;
    const png = Uint8Array.from(atob(data.apercuPng.replace(/^data:image\/\w+;base64,/, "")), (c) => c.charCodeAt(0));
    const { error: eu } = await db.storage.from("catalogue").upload(`${slug}.png`, png, { contentType: "image/png", upsert: true });
    if (eu) throw new Error("Aperçu non enregistré.");
    const preview = db.storage.from("catalogue").getPublicUrl(`${slug}.png`).data.publicUrl;
    const { data: max } = await db.from("catalogue_items").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const { data: item, error } = await db.from("catalogue_items").insert({
      slug, title: data.title, description: data.description, category: data.category, price_credits: data.price_credits,
      tags: data.tags, width_mm: data.width_mm, height_mm: data.height_mm, points: data.points, threads: data.threads, stats: data.stats as never,
      preview_path: preview, published: data.published, featured: data.featured, sort_order: (max?.sort_order ?? 0) + 1, created_by: context.userId,
    }).select("id").single();
    if (error || !item) throw new Error("Modèle non créé.");
    const { error: es } = await db.from("catalogue_sources").insert({ item_id: item.id, plan: plan as never, width_mm: data.width_mm });
    if (es) { await db.from("catalogue_items").delete().eq("id", item.id); throw new Error("Plan non enregistré."); }
    await journal(db, context.userId, "modele_ajoute", item.id, { title: data.title, price: data.price_credits });
    return { ok: true, id: item.id, slug };
  });

/** Supprime un modèle jamais vendu ; un modèle déjà acheté est seulement retiré de la vente. */
export const adminSupprimerModele = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { count, error: erreurAchats } = await db.from("purchases").select("*", { count: "exact", head: true }).eq("item_id", data.id);
    if (erreurAchats || count===null) throw Error("Impossible de vérifier les achats.");
    if (count > 0) {
      await db.from("catalogue_items").update({ published: false, featured: false }).eq("id", data.id);
      await journal(db, context.userId, "modele_retire", data.id, { raison: "déjà acheté" });
      return { supprime: false };
    }
    const {data:source,error:sourceError}=await db.from("catalogue_sources").select("plan").eq("item_id",data.id).maybeSingle();
    if(sourceError)throw Error("Source indisponible.");
    if(manifeste(source?.plan)){
      const {error}=await db.from("catalogue_items").update({published:false,featured:false}).eq("id",data.id);
      if(error)throw Error("Retrait impossible.");
      return {supprime:false};
    }
    await db.from("catalogue_sources").delete().eq("item_id", data.id);
    await db.from("catalogue_items").delete().eq("id", data.id);
    await journal(db, context.userId, "modele_supprime", data.id);
    return { supprime: true };
  });

/** Import administrateur : les fichiers validés restent intacts, aucune IA ni retracé.
 * Publication en brouillon uniquement, après enregistrement de toutes les sources. */
export const adminImporterMaitre = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((i:unknown)=>z.object({
    reference:z.string().regex(/^BRD-[0-9]{3,8}$/).optional(),
    title:z.string().trim().min(2).max(80),description:z.string().max(400),category:z.enum(CATS),
    tags:z.array(z.string().max(30)).max(12),price_credits:z.number().int().min(0).max(100),
    threads:z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).min(1).max(20),
    fabric:z.string().regex(/^#[0-9a-f]{6}$/i),
    fichiers:z.array(z.object({format:z.enum(FORMATS_MAITRES),base64:z.string().max(1333336)})).min(1).max(5),
    apercuPng:z.string().max(1333400),accord:z.literal(true),
  }).parse(i))
  .handler(async({data,context})=>{
    const db=await adminClient(context.userId);
    const {lireDST,dimensionsDST}=await import("./broderie/lire-dst");
    const fichiers=data.fichiers.map(f=>({...f,bytes:lireBase64(f.base64)}));
    if(new Set(fichiers.map(f=>f.format)).size!==fichiers.length||fichiers.reduce((s,f)=>s+f.bytes.length,0)>3_000_000)throw Error("Pack dupliqué ou trop lourd (3 Mo maximum).");
    for(const f of fichiers)verifierFormat(f.format,f.bytes);
    const dst=fichiers.find(f=>f.format==="dst");if(!dst)throw Error("DST maître obligatoire.");
    const pattern=lireDST(dst.bytes,data.threads,data.fabric),mesures=dimensionsDST(pattern);
    if(mesures.width_mm<=0||mesures.height_mm<=0||mesures.width_mm>2000||mesures.height_mm>2000)throw Error("Dimensions hors limites.");
    const png=lireBase64(data.apercuPng.replace(/^data:image\/png;base64,/,""));
    if(![137,80,78,71,13,10,26,10].every((v,i)=>png[i]===v))throw Error("Aperçu PNG invalide.");
    const id=crypto.randomUUID();
    const base=data.title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"modele";
    const slug=data.reference?data.reference.toLowerCase():base+"-"+id.slice(0,8);
    if(data.reference){const {data:existant,error}=await db.from("catalogue_items").select("id").eq("slug",slug).maybeSingle();if(error)throw Error("Vérification de la référence impossible.");if(existant)throw Error("Référence déjà importée : "+data.reference);}
    const manifest:ManifesteMaitre={type:"maitre-v1",fichiers:{}};
    const uploaded:string[]=[];let preview=false,created=false;
    try{
      for(const f of fichiers){
        const path=cheminMaitre(id,f.format);
        const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",f.bytes));
        const sha256=Array.from(hash,v=>v.toString(16).padStart(2,"0")).join("");
        const {error}=await db.storage.from(BUCKET_MAITRES).upload(path,f.bytes,{contentType:"application/octet-stream",upsert:false});
        if(error)throw Error("Stockage privé indisponible : "+f.format+". Vérifiez la migration.");
        uploaded.push(path);manifest.fichiers[f.format]={path,sha256,octets:f.bytes.length};
      }
      const {error:ep}=await db.storage.from("catalogue").upload(slug+".png",png,{contentType:"image/png",upsert:false});
      if(ep)throw Error("Aperçu non enregistré.");preview=true;
      const {data:max}=await db.from("catalogue_items").select("sort_order").order("sort_order",{ascending:false}).limit(1).maybeSingle();
      const {error:ei}=await db.from("catalogue_items").insert({id,slug,title:data.title,description:data.description,category:data.category,
        tags:data.tags,price_credits:data.price_credits,...mesures,threads:data.threads,fabric:data.fabric,
        stats:{source:"maitre-v1",formats:fichiers.map(f=>f.format),...(data.reference?{reference:data.reference}:{})} as Json,
        preview_path:db.storage.from("catalogue").getPublicUrl(slug+".png").data.publicUrl,published:false,featured:false,
        sort_order:(max?.sort_order??0)+1,created_by:context.userId});
      if(ei)throw Error("Modèle non enregistré.");created=true;
      const {error:es}=await db.from("catalogue_sources").insert({item_id:id,plan:manifest as unknown as NonNullable<Json>,width_mm:mesures.width_mm});
      if(es)throw Error("Manifeste non enregistré.");
    }catch(e){
      if(created)await db.from("catalogue_items").delete().eq("id",id);
      if(preview)await db.storage.from("catalogue").remove([slug+".png"]);
      if(uploaded.length)await db.storage.from(BUCKET_MAITRES).remove(uploaded);
      throw e;
    }
    await journal(db,context.userId,"modele_maitre_importe",id,{formats:fichiers.map(f=>f.format)});
    return {id,slug};
  });

// ---------------------------------------------------------------------------
// Pilotage des ateliers et des commandes de couture (hors abonnements)
// ---------------------------------------------------------------------------

/** Activation, santé des ateliers, commandes de couture, régions et actions à traiter. */
export const adminPilotage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ jours: z.number().int().min(1).max(3650), region: z.string().regex(/^NE-\d$/).nullable(), tests: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { data: r, error } = await (db.rpc as unknown as (n: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)("admin_pilotage", { p: { jours: data.jours, region: data.region, tests: data.tests } });
    if (error) throw new Error("Pilotage indisponible.");
    return JSON.stringify(r);
  });

/** Marque ou démarque un atelier comme compte de test (exclu des statistiques par défaut). */
export const adminAtelierTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ atelier: z.string().uuid(), test: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { error } = await (db.rpc as unknown as (n: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)("admin_pilotage", { p: { action: "test", atelier: data.atelier, test: data.test } });
    if (error) throw new Error("Modification impossible.");
    return { ok: true };
  });

/** Phase de test : tout gratuit pour les ateliers, avec un nombre maximum de nouveaux modèles et de numérisations par jour. */
export const adminPhaseTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ actif: z.boolean(), dst_par_jour: z.number().int().min(0).max(50), numerisations_par_jour: z.number().int().min(0).max(50) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await adminClient(context.userId);
    const { error } = await db.from("app_settings").upsert({ key: "phase_test", value: data, updated_at: new Date().toISOString() });
    if (error) throw new Error("Réglage non enregistré.");
    await journal(db, context.userId, "reglage", "phase_test", data);
    return { ok: true };
  });
