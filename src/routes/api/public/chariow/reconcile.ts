import { createFileRoute } from "@tanstack/react-router";

// Relit auprès de Chariow les commandes en attente des dernières 48 h (webhook perdu), comme MY FSS.
// Appelée toutes les 10 minutes par une tâche planifiée Supabase. Sans secret : elle ne fait que
// revérifier des ventes auprès de Chariow (jamais de crédit sans vente confirmée), et ne s'exécute
// pas plus d'une fois toutes les 5 minutes pour éviter les abus.
export const Route = createFileRoute("/api/public/chariow/reconcile")({
  server: {
    handlers: {
      POST: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: dernier } = await supabaseAdmin.from("app_settings").select("value").eq("key", "chariow_reconcile").maybeSingle();
        const avant = Number((dernier?.value as { t?: number } | null)?.t ?? 0);
        if (Date.now() - avant < 5 * 60_000) return Response.json({ skipped: true });
        await supabaseAdmin.from("app_settings").upsert({ key: "chariow_reconcile", value: { t: Date.now() }, updated_at: new Date().toISOString() });

        const { processVerifiedSale } = await import("@/lib/payments/verify.server");
        const since = new Date(Date.now() - 48 * 3600_000).toISOString();
        const { data } = await supabaseAdmin.from("orders").select("id,chariow_sale_id").eq("status", "pending").not("chariow_sale_id", "is", null).gte("created_at", since).limit(50);
        let checked = 0;
        for (const o of data ?? []) {
          await processVerifiedSale(o.chariow_sale_id!, o.id).catch(() => null);
          checked++;
        }
        await supabaseAdmin.from("orders").update({ status: "cancelled", note: "Expiré sans paiement" }).eq("status", "pending").lt("created_at", since);
        return Response.json({ checked });
      },
    },
  },
});
