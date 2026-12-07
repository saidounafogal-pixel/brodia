import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminPacks, adminMajPack, adminMajReglage } from "@/lib/admin.functions";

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
      <p className="font-display text-lg font-semibold">Packs de crédits</p>
      <p className="text-sm text-muted-foreground">Prix, crédits et identifiant produit Chariow de chaque pack. Un pack inactif disparaît de la page de paiement.</p>
      <div className="grid gap-3 lg:grid-cols-3">{data.packs.map((p) => <PackForm key={p.code} pack={p} onSave={savePack} />)}</div>
      <p className="pt-2 font-display text-lg font-semibold">Réglages</p>
      {([
        ["credits_bienvenue", "Crédits offerts à l'inscription"],
        ["whatsapp_support", "Numéro WhatsApp du support (ex. 22790000000)"],
        ["prix_ia_entree_usd_mtok", "Prix API : $ par million de jetons d'entrée"],
        ["prix_ia_sortie_usd_mtok", "Prix API : $ par million de jetons de sortie"],
        ["taux_usd_xof", "Taux de change $ → F CFA"],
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
        <label className="col-span-2">Prix (F CFA)<input className="field mt-1" type="number" value={p.price_xof} onChange={(e) => setP({ ...p, price_xof: e.target.value })} /></label>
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
