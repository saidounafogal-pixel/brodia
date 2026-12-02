import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPlausiblePhone, normalizePhoneNumber } from "./phone";

/** Crée la commande d'un pack de crédits et renvoie le lien de paiement Chariow (Mobile Money / carte). */
export const initiateCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const v = z.object({ pack: z.string().min(2).max(40), countryCode: z.string().length(2), phone: z.string().min(6).max(25) }).parse(input);
    const phone = normalizePhoneNumber(v.countryCode, v.phone);
    if (!isPlausiblePhone(phone)) throw new Error("Numéro de téléphone invalide.");
    return { pack: v.pack, countryCode: v.countryCode.toUpperCase(), phone };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
      redirect_url: `${origin}/paiement?commande=${order.id}`,
      custom_metadata: { order_ref: order.id },
    });
    if (res.ok && res.data.saleId) await supabaseAdmin.from("orders").update({ chariow_sale_id: res.data.saleId }).eq("id", order.id);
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

export const getPaymentAvailability = createServerFn({ method: "GET" }).handler(async () => {
  const { chariowConfigured } = await import("./chariow.server");
  return { available: chariowConfigured() };
});
