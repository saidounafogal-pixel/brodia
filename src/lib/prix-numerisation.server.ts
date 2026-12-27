/** Calcul serveur du prix d'une numérisation : relit les DST enregistrés et le coût IA réel. */
import { mesurerDST, prixNumerisation, lireTarif, type DetailPrix } from "./tarif-numerisation";

type Db = { from: (t: string) => any }; // client Supabase service

export async function calculerPrix(db: Db, designId: string, dsts: Uint8Array[]): Promise<DetailPrix & { tarif: ReturnType<typeof lireTarif> }> {
  const mesures = dsts.map((b) => mesurerDST(b));
  const [{ data: reglage }, { data: appels }] = await Promise.all([
    db.from("app_settings").select("value").eq("key", "tarif_numerisation").maybeSingle(),
    db.from("ai_calls").select("cost_usd").eq("design_id", designId).limit(500),
  ]);
  const cout = ((appels ?? []) as { cost_usd: number | null }[]).reduce((s, a) => s + (Number(a.cost_usd) || 0), 0);
  const tarif = lireTarif(reglage?.value);
  return { ...prixNumerisation(mesures, cout, tarif), tarif };
}
