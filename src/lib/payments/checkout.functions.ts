import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPlausiblePhone, normalizePhoneNumber } from "./phone";

/** Crée la commande d'un pack de crédits et renvoie le lien de paiement Chariow (Mobile Money / carte). */
export const initiateCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const v = z.object({ pack: z.string().min(2).max(40), countryCode: z.string().length(2), phone: z.string().min(6).max(25), retour: z.string().regex(/^[a-z0-9-]{1,80}$/).optional() }).parse(input);
    const phone = normalizePhoneNumber(v.countryCode, v.phone);
    if (!isPlausiblePhone(phone)) throw new Error("Numéro de téléphone invalide.");
    return { pack: v.pack, countryCode: v.countryCode.toUpperCase(), phone, retour: v.retour };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const role=await (supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>)("espace_utilisateur",{p_user:context.userId});if(role.error||(role.data!=="atelier"&&role.data!=="admin"))throw Error("Réservé aux ateliers.");
    const { createCheckout, chariowConfigured } = await import("./chariow.server");
    if (!chariowConfigured()) return { ok: false as const, message: "Le paiement en ligne arrive très bientôt." };
    const { data: pack } = await supabaseAdmin.from("credit_packs").select("*").eq("code", data.pack).eq("active", true).maybeSingle();
    if (!pack?.chariow_product_id) return { ok: false as const, message: "Ce pack n'est pas encore disponible au paiement." };
    const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", context.userId).maybeSingle();
    const email = (context.claims as { email?: string }).email ?? "";
    if (!email) return { ok: false as const, message: "Adresse e-mail manquante sur ton compte." };
    const [first, ...rest] = (profile?.full_name || "Client BrodIA").trim().split(/\s+/);

    const { data: order, error } = await supabaseAdmin.from("orders")
      .insert({ user_id: context.userId, pack_code: pack.code, credits: pack.credits, amount_xof: pack.price_xof, customer_email: email })
      .select("id").single();
    if (error || !order) return { ok: false as const, message: "Impossible de créer la commande." };

    const origin = new URL(getRequest().url).origin;
    const res = await createCheckout({
      product_id: pack.chariow_product_id, email, first_name: first || "Client", last_name: rest.join(" ") || "BrodIA",
      phone: { country_code: data.countryCode, number: data.phone },
      redirect_url: `${origin}/paiement?commande=${order.id}${data.retour ? `&retour=${data.retour}` : ""}`,
      custom_metadata: { order_ref: order.id },
    });
    if (res.ok && res.data.saleId) await supabaseAdmin.from("orders").update({ chariow_sale_id: res.data.saleId }).eq("id", order.id);
    // Vente déjà réglée (montant nul / déjà achetée) : on la vérifie tout de suite au lieu d'ouvrir un paiement (comme MY FSS).
    if (res.ok && !res.data.url && res.data.saleId && (res.data.step === "completed" || res.data.step === "already_purchased")) {
      const { processVerifiedSale } = await import("./verify.server");
      await processVerifiedSale(res.data.saleId, order.id).catch(() => null);
      return { ok: true as const, url: `${origin}/paiement?commande=${order.id}${data.retour ? `&retour=${data.retour}` : ""}`, orderId: order.id };
    }
    if (!res.ok || !res.data.url) {
      await supabaseAdmin.from("orders").update({ status: "failed", note: res.ok ? "URL absente" : res.message }).eq("id", order.id);
      return { ok: false as const, message: res.ok ? "Lien de paiement indisponible." : res.message };
    }
    return { ok: true as const, url: res.data.url, orderId: order.id };
  });

export const getOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin.from("orders").select("id,status,chariow_sale_id,user_id,credits").eq("id", data.orderId).maybeSingle();
    if (!order || order.user_id !== context.userId) return null;
    if (order.status === "pending" && order.chariow_sale_id) {
      const { processVerifiedSale } = await import("./verify.server");
      await processVerifiedSale(order.chariow_sale_id, order.id).catch(() => null);
      const { data: again } = await supabaseAdmin.from("orders").select("status").eq("id", order.id).maybeSingle();
      return { status: again?.status ?? order.status, credits: order.credits };
    }
    return { status: order.status, credits: order.credits };
  });

/** Packs payables en ligne : clé Chariow présente côté serveur ET identifiant de produit renseigné dans l'admin. */
export const getPaymentAvailability = createServerFn({ method: "GET" }).handler(async () => {
  const { chariowConfigured } = await import("./chariow.server");
  if (!chariowConfigured()) return { available: false, packs: [] as string[] };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("credit_packs").select("code").eq("active", true).not("chariow_product_id", "is", null);
  const packs = (data ?? []).map((p) => p.code);
  return { available: packs.length > 0, packs };
});

/** Relit les commandes en attente (48 h) du client connecté : rattrape un webhook perdu sans tâche planifiée. */
export const verifierMesCommandes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { processVerifiedSale } = await import("./verify.server");
    const since = new Date(Date.now() - 48 * 3600_000).toISOString();
    const { data } = await supabaseAdmin.from("orders").select("id,chariow_sale_id").eq("user_id", context.userId).eq("status", "pending").not("chariow_sale_id", "is", null).gte("created_at", since).limit(5);
    let credites = 0;
    for (const o of data ?? []) {
      const r = await processVerifiedSale(o.chariow_sale_id!, o.id).catch(() => null);
      if (r?.reason === "success") credites++;
    }
    return { credites };
  });
