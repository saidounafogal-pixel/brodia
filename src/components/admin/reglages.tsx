import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminPacks, adminMajPack, adminMajReglage, adminPhaseTest, adminTarifNumerisation } from "@/lib/admin.functions";
import { lireTarif, prixNumerisation, type TarifNumerisation } from "@/lib/tarif-numerisation";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function Reglages() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-packs"], queryFn: () => adminPacks() });
  const savePack = async (p: any) => {
    try { await adminMajPack({ data: { code: p.code, name: p.name, credits: Number(p.credits), price_xof: Number(p.price_xof), chariow_product_id: p.chariow_product_id || null, active: !!p.active, highlight: !!p.highlight } }); toast.success("Pack enregistré"); await qc.invalidateQueries({ queryKey: ["admin-packs"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
  };
  const saveSetting = async (key: string, value: string) => {
    try { await adminMajReglage({ data: { key: key as never, value: /^\d+(\.\d+)?$/.test(value) ? Number(value) : value } }); toast.success("Réglage enregistré"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
  };
  if (!data) return <div className="skeleton-or h-64 rounded-3xl" />;
  const S = data.settings as Record<string, unknown>;
  return (
    <div className="space-y-4">
      <PhaseTest init={S["phase_test"] as any} onSaved={() => void qc.invalidateQueries({ queryKey: ["admin-packs"] })} />
      <TarifNum init={lireTarif(S["tarif_numerisation"])} onSaved={() => void qc.invalidateQueries({ queryKey: ["admin-packs"] })} />
      <p className="font-display text-lg font-semibold">Packs de crédits</p>
      <p className="text-sm text-muted-foreground">Prix, crédits et identifiant produit Chariow de chaque pack. Un pack inactif disparaît de la page de paiement.</p>
      <div className="grid gap-3 lg:grid-cols-3">{data.packs.map((p) => <PackForm key={p.code} pack={p} onSave={savePack} />)}</div>
      <p className="pt-2 font-display text-lg font-semibold">Réglages</p>
      {([
        ["credits_bienvenue", "Crédits offerts à l'inscription"],
        ["whatsapp_support", "Numéro WhatsApp du support (ex. 22790000000)"],
        ["prix_ia_entree_usd_mtok", "Prix API : $ par million de jetons d'entrée"],
        ["prix_ia_sortie_usd_mtok", "Prix API : $ par million de jetons de sortie"],
        ["taux_usd_xof", "Taux de change $ → FCFA"],
      ] as const).map(([k, label]) => <Reglage key={k} label={label} init={S[k] === undefined ? "" : String(S[k])} onSave={(v) => saveSetting(k, v)} />)}
      <p className="text-xs text-muted-foreground">Chaque modification est enregistrée dans le journal (onglet Journal).</p>
    </div>
  );
}

function PackForm({ pack, onSave }: { pack: any; onSave: (p: any) => void }) {
  const [p, setP] = useState(pack);
  return (
    <div className="card-atelier space-y-2 p-4 text-sm">
      <div className="grid grid-cols-3 gap-2">
        <label className="col-span-3">Nom<input className="field mt-1" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
        <label>Crédits<input className="field mt-1" type="number" value={p.credits} onChange={(e) => setP({ ...p, credits: e.target.value })} /></label>
        <label className="col-span-2">Prix (FCFA)<input className="field mt-1" type="number" value={p.price_xof} onChange={(e) => setP({ ...p, price_xof: e.target.value })} /></label>
        <label className="col-span-3">ID produit Chariow<input className="field mt-1" placeholder="prd_…" value={p.chariow_product_id ?? ""} onChange={(e) => setP({ ...p, chariow_product_id: e.target.value })} /></label>
      </div>
      <div className="flex gap-4 pt-1">
        <label className="flex items-center gap-2"><input type="checkbox" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />Actif</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={p.highlight} onChange={(e) => setP({ ...p, highlight: e.target.checked })} />Mis en avant</label>
      </div>
      <button onClick={() => onSave(p)} className="btn-or w-full py-2.5">Enregistrer</button>
    </div>
  );
}

function Reglage({ label, init, onSave }: { label: string; init: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(init);
  return (
    <div className="card-atelier flex items-end gap-2 p-4 text-sm">
      <label className="flex-1">{label}<input className="field mt-1" value={v} onChange={(e) => setV(e.target.value)} /></label>
      <button onClick={() => onSave(v)} className="btn-or px-4 py-3">OK</button>
    </div>
  );
}

function PhaseTest({ init, onSaved }: { init: any; onSaved: () => void }) {
  const [v, setV] = useState({ actif: !!init?.actif, dst_par_jour: Number(init?.dst_par_jour ?? 2), numerisations_par_jour: Number(init?.numerisations_par_jour ?? 2) });
  const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); try { await adminPhaseTest({ data: v }); toast.success(v.actif ? "Phase de test active" : "Phase de test arrêtée : crédits rétablis"); onSaved(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); } finally { setBusy(false); } }
  return (
    <div className="card-atelier space-y-3 p-4">
      <div className="flex items-center justify-between gap-3"><div><p className="font-display text-lg font-semibold">Phase de test</p><p className="text-sm text-muted-foreground">Active : tout est gratuit pour les ateliers (aucun crédit débité, pas de paiement), avec une limite par jour.</p></div>
        <button className={v.actif ? "btn-or px-4 py-2 text-sm" : "btn-ligne px-4 py-2 text-sm"} onClick={() => setV({ ...v, actif: !v.actif })}>{v.actif ? "Active" : "Arrêtée"}</button></div>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">Nouveaux modèles (DST) par jour<input className="field mt-1" type="number" min={0} max={50} value={v.dst_par_jour} onChange={(e) => setV({ ...v, dst_par_jour: Number(e.target.value) })} /></label>
        <label className="text-sm">Numérisations IA par jour<input className="field mt-1" type="number" min={0} max={50} value={v.numerisations_par_jour} onChange={(e) => setV({ ...v, numerisations_par_jour: Number(e.target.value) })} /></label>
      </div>
      <button className="btn-or w-full py-2.5 text-sm" disabled={busy} onClick={() => void save()}>Enregistrer</button>
    </div>
  );
}

/** Prix automatique des numérisations : coefficients et exemples calculés en direct. */
function TarifNum({ init, onSaved }: { init: TarifNumerisation; onSaved: () => void }) {
  const [t, setT] = useState(init), [busy, setBusy] = useState(false);
  const champs: [keyof TarifNumerisation, string][] = [["base", "Part fixe (crédits)"], ["par10kPoints", "Par tranche de 10 000 points"], ["parCouleurSup", "Par fil supplémentaire"], ["par100Coupes", "Par 100 coupes"], ["parEmplacementSup", "Par emplacement supplémentaire"], ["parDollarIA", "Par dollar de coût IA"], ["min", "Prix minimum"], ["max", "Prix maximum"]];
  const ex = (points: number, couleurs: number, coupes: number) => prixNumerisation([{ points, couleurs, coupes, largeurMm: 0, hauteurMm: 0 }], 0.05, t).prix;
  async function save() { setBusy(true); try { await adminTarifNumerisation({ data: t }); toast.success("Tarif enregistré"); onSaved(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); } finally { setBusy(false); } }
  return (
    <div className="card-atelier space-y-3 p-4 text-sm">
      <p className="font-display text-lg font-semibold">Prix automatique des numérisations</p>
      <p className="text-muted-foreground">Le serveur calcule le prix sur le fichier produit (points, fils, coupes, emplacements, coût IA). 1 crédit d'acompte est pris au lancement et déduit du prix.</p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{champs.map(([k, l]) => <label key={k}>{l}<input className="field mt-1" type="number" step="0.1" min={0} value={t[k]} onChange={(e) => setT({ ...t, [k]: Number(e.target.value) })} /></label>)}</div>
      <p className="text-xs text-muted-foreground">Exemples : petit motif 8 000 pts, 2 fils, 20 coupes = {ex(8000, 2, 20)} cr. · plastron 40 000 pts, 3 fils, 150 coupes = {ex(40000, 3, 150)} cr. · encolure perlée 80 000 pts, 2 fils, 300 coupes = {ex(80000, 2, 300)} cr.</p>
      <button onClick={() => void save()} disabled={busy} className="btn-or w-full py-2.5">Enregistrer le tarif</button>
    </div>
  );
}
