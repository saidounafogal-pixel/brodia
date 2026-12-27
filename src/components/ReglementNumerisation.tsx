import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Lock } from "lucide-react";
import { prixMaNumerisation, payerMaNumerisation } from "@/lib/catalogue.functions";

/** Prix d'une numérisation, calculé par le système selon la complexité du fichier produit.
 *  Les fichiers machine (DST, EXP, morceaux) ne s'affichent qu'une fois le prix réglé. */
export function ReglementNumerisation({ designId, version = 0, children }: { designId: string; version?: number; children: ReactNode }) {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["prix-num", designId, version], queryFn: () => prixMaNumerisation({ data: { designId } }) });
  const [confirmer, setConfirmer] = useState(false), [busy, setBusy] = useState(false), [manque, setManque] = useState(0);
  if (isLoading) return <div className="card-atelier flex items-center gap-2 p-4 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Calcul du prix selon la complexité du fichier…</div>;
  if (isError || !data) return <div className="card-atelier p-4 text-sm">Prix indisponible. <button className="text-primary underline" onClick={() => void refetch()}>Réessayer</button></div>;
  if (data.paye) return <>{children}</>;
  const d = data.detail;
  const payer = async () => {
    setBusy(true);
    try {
      const r = await payerMaNumerisation({ data: { designId } });
      if (!r.ok) { setManque("manque" in r ? Number(r.manque) : 0); setConfirmer(false); return; }
      toast.success("Fichier débloqué.");
      await Promise.all([qc.invalidateQueries({ queryKey: ["prix-num", designId] }), qc.invalidateQueries({ queryKey: ["profil"] }), qc.invalidateQueries({ queryKey: ["broderies"] })]);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Paiement impossible."); }
    finally { setBusy(false); }
  };
  return (
    <div className="card-atelier space-y-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4 text-primary" />Fichiers machine</span>
        <span className="rounded-lg bg-primary/15 px-2.5 py-1 font-display text-lg font-bold text-primary">{data.prix} crédit{data.prix > 1 ? "s" : ""}</span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Prix calculé selon le travail réel : {d.points.toLocaleString("fr-FR")} points, {d.couleurs} fil{d.couleurs > 1 ? "s" : ""}, {d.coupes} coupe{d.coupes > 1 ? "s" : ""}{d.emplacements > 1 ? `, ${d.emplacements} emplacements` : ""}. L'acompte d'1 crédit pris au lancement est déduit.
      </p>
      {manque > 0 && (
        <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
          Il vous manque {manque} crédit{manque > 1 ? "s" : ""}. <Link to="/compte" className="font-semibold underline">Recharger mes crédits</Link>, votre fichier reste enregistré dans Mes fichiers.
        </p>
      )}
      {!confirmer ? (
        <button className="btn-or w-full py-3" disabled={busy} onClick={() => setConfirmer(true)}>Débloquer les fichiers DST et EXP</button>
      ) : (
        <div className="space-y-2">
          <p className="text-sm">Confirmer le règlement de {data.prix} crédit{data.prix > 1 ? "s" : ""} (solde actuel : {data.solde}) ?</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ligne py-2.5" disabled={busy} onClick={() => setConfirmer(false)}>Annuler</button>
            <button className="btn-or py-2.5" disabled={busy} onClick={() => void payer()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmer"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Version compacte pour la liste « Mes numérisations ». */
export function BoutonReglement({ designId, children }: { designId: string; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const { data } = useQuery({ queryKey: ["prix-num", designId, 0], queryFn: () => prixMaNumerisation({ data: { designId } }) });
  if (data?.paye) return <>{children}</>;
  if (ouvert) return <div className="mt-2"><ReglementNumerisation designId={designId}>{children}</ReglementNumerisation></div>;
  return <button onClick={() => setOuvert(true)} className="btn-or mt-2 w-full py-2 text-sm"><Lock className="h-4 w-4" />{data ? `Débloquer · ${data.prix} cr.` : "Débloquer"}</button>;
}
