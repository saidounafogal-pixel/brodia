import { createFileRoute } from "@tanstack/react-router";

// Webhook Chariow Pulse : on ne fait jamais confiance au contenu reçu.
// Seul l'identifiant de vente sert à relire la vente auprès de l'API Chariow.
export const Route = createFileRoute("/api/public/chariow/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const text = (await request.text()).slice(0, 100_000);
        let payload: any = {};
        try { payload = JSON.parse(text); } catch { payload = { raw: text }; }
        const { isChariowSaleId: isSaleId } = await import("@/lib/payments/chariow.server");
        const saleId = [payload?.sale?.id, payload?.data?.sale?.id, payload?.data?.sale_id, payload?.sale_id, payload?.data?.id, payload?.id].find(isSaleId) ?? null;
        const orderRef = payload?.sale?.custom_metadata?.order_ref || payload?.data?.custom_metadata?.order_ref || payload?.custom_metadata?.order_ref || null;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: log } = await supabaseAdmin.from("webhook_raw_logs")
          .insert({ source: "chariow", payload, extracted_sale_id: saleId, note: saleId ? null : "événement sans vente (ignoré)" })
          .select("id").single();
        if (saleId) {
          try {
            const { processVerifiedSale } = await import("@/lib/payments/verify.server");
            const r = await processVerifiedSale(saleId, typeof orderRef === "string" ? orderRef : null);
            if (!r.handled && log) await supabaseAdmin.from("webhook_raw_logs").update({ needs_manual_review: true, note: r.reason }).eq("id", log.id);
          } catch (e) {
            console.error("[chariow webhook]", e);
            if (log) await supabaseAdmin.from("webhook_raw_logs").update({ needs_manual_review: true, note: "erreur de traitement" }).eq("id", log.id);
          }
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});
