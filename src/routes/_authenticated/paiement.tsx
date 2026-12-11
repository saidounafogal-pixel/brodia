import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { getOrderStatus } from "@/lib/payments/checkout.functions";

export const Route = createFileRoute("/_authenticated/paiement")({
  validateSearch: (s: Record<string, unknown>) => ({ commande: typeof s["commande"] === "string" ? s["commande"] : "", retour: typeof s["retour"] === "string" && /^[a-z0-9-]{1,80}$/.test(s["retour"]) ? s["retour"] : "" }),
  component: Retour,
});

/** Retour de paiement : on ne fait jamais confiance à l'URL, on relit la vente côté serveur. */
function Retour() {
  const { commande, retour } = Route.useSearch();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["commande", commande],
    queryFn: () => getOrderStatus({ data: { orderId: commande } }),
    enabled: !!commande,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 3000 : false),
  });
  useEffect(() => { if (data?.status === "completed") void qc.invalidateQueries({ queryKey: ["profil"] }); }, [data?.status]);
  const ok = data?.status === "completed", ko = data && ["failed", "cancelled"].includes(data.status);
  return (
    <div className="flex min-h-[65vh] flex-col items-center justify-center text-center animate-float-in">
      {ok ? <CheckCircle2 className="h-20 w-20 text-emerald-400" /> : ko ? <XCircle className="h-20 w-20 text-destructive" /> : <Loader2 className="h-16 w-16 animate-spin text-primary" />}
      <h1 className="mt-6 font-display text-3xl font-bold">{ok ? "Paiement confirmé" : ko ? "Paiement non abouti" : "Vérification du paiement…"}</h1>
      <p className="mt-2 max-w-xs text-muted-foreground">
        {ok ? `${data?.credits ?? ""} crédits ont été ajoutés à votre compte.` : ko ? "Aucun montant n'a été crédité. Vous pouvez réessayer." : "Cela prend généralement quelques secondes après la validation sur votre téléphone."}
      </p>
      {retour
        ? <Link to="/catalogue/$slug" params={{ slug: retour }} className="btn-or mt-8 px-6 py-3.5">{ok ? "Revenir au modèle et l'acheter" : "Revenir au modèle"}</Link>
        : <Link to={ok ? "/catalogue" : "/compte"} className="btn-or mt-8 px-6 py-3.5">{ok ? "Choisir un modèle" : "Retour au compte"}</Link>}
    </div>
  );
}
