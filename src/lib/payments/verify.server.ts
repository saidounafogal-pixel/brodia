import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getSaleById, saleAmount, saleCurrency } from "./chariow.server";

const PAID = ["completed", "paid", "succeeded", "success"];
const FAILED = ["failed", "abandoned", "cancelled", "canceled", "expired"];

/** Relit la vente auprès de Chariow (jamais confiance au webhook ni à l'URL de retour),
 *  puis crédite le pack une seule fois (verrou processed_sales). Même logique que MY FSS. */
export async function processVerifiedSale(saleId: string, orderRef?: string | null) {
  const saleRes = await getSaleById(saleId);
  if (!saleRes.ok || !saleRes.data) return { handled: false, reason: "sale_not_found" };
  const sale = saleRes.data;
  const status = String(sale.status ?? sale.payment?.status ?? "").toLowerCase();

  const { data: done } = await supabaseAdmin.from("processed_sales").select("chariow_sale_id").eq("chariow_sale_id", saleId).maybeSingle();
  if (done) return { handled: true, reason: "already_processed" };

  const ref = sale.custom_metadata?.order_ref || orderRef;
  let order = null as null | { id: string; user_id: string; status: string; credits: number; amount_xof: number; pack_code: string };
  if (ref && /^[0-9a-f-]{36}$/i.test(ref)) ({ data: order } = await supabaseAdmin.from("orders").select("*").eq("id", ref).maybeSingle());
  if (!order) ({ data: order } = await supabaseAdmin.from("orders").select("*").eq("chariow_sale_id", saleId).maybeSingle());
  // Dernier recours (comme MY FSS) : commande en attente (48 h) du même e-mail client, uniquement si elle est unique.
  const email = String(sale.customer?.email ?? "").trim().toLowerCase();
  if (!order && email) {
    const { data: candidates } = await supabaseAdmin.from("orders").select("*")
      .eq("status", "pending").is("chariow_sale_id", null).ilike("customer_email", email)
      .gte("created_at", new Date(Date.now() - 48 * 3600_000).toISOString())
      .order("created_at", { ascending: false }).limit(2);
    if (candidates?.length === 1) order = candidates[0]!;
  }
  if (!order) return { handled: false, reason: "no_matching_order" };
  if (order.status === "completed") return { handled: true, reason: "order_already_completed" };

  if (FAILED.includes(status)) {
    await supabaseAdmin.from("orders").update({ status: "failed", chariow_sale_id: saleId, updated_at: new Date().toISOString() }).eq("id", order.id);
    return { handled: true, reason: `sale_${status}` };
  }
  if (!PAID.includes(status)) return { handled: true, reason: `in_progress_${status}` };

  const amount = saleAmount(sale) ?? 0;
  if (saleCurrency(sale) !== "XOF" || amount < order.amount_xof) {
    await supabaseAdmin.from("orders").update({ status: "review", note: `Montant ${amount} ${saleCurrency(sale)} non conforme`, chariow_sale_id: saleId }).eq("id", order.id);
    return { handled: false, reason: "amount_mismatch" };
  }

  const { error: lockErr } = await supabaseAdmin.from("processed_sales").insert({ chariow_sale_id: saleId, outcome: "completed" });
  if (lockErr) return { handled: true, reason: "already_processed" };

  await supabaseAdmin.rpc("add_credits", { _user_id: order.user_id, _delta: order.credits, _reason: "achat_pack", _ref: `chariow:${saleId}` });
  await supabaseAdmin.from("payments").upsert(
    { provider: "chariow", provider_ref: saleId, user_id: order.user_id, order_id: order.id, amount_xof: amount, credits: order.credits, status: "succeeded" },
    { onConflict: "provider,provider_ref" },
  );
  await supabaseAdmin.from("orders").update({ status: "completed", chariow_sale_id: saleId, paid_amount_xof: amount, updated_at: new Date().toISOString() }).eq("id", order.id);
  return { handled: true, reason: "success" };
}
