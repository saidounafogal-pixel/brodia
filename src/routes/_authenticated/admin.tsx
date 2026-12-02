import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Users, ScanLine, ShoppingBag, Wallet, Cpu, Plus, Minus, Eye, EyeOff, Star, Upload } from "lucide-react";
import { PageTitle } from "@/components/ui-brodia";
import {
  adminApercu, adminCatalogue, adminMajModele, adminNumerisations, adminPublierNumerisation,
  adminUtilisateurs, adminAjouterCredits, adminPacks, adminMajPack, adminMajReglage, estAdmin,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({ component: Admin });

const ONGLETS = [
  { k: "bord", label: "Tableau de bord" }, { k: "catalogue", label: "Catalogue" }, { k: "numerisations", label: "Numérisations" },
  { k: "clients", label: "Clients" }, { k: "reglages", label: "Tarifs & réglages" },
] as const;
type K = (typeof ONGLETS)[number]["k"];
const fcfa = (n: number) => n.toLocaleString("fr-FR") + " F";

function Admin() {
  const { data: a, isLoading } = useQuery({ queryKey: ["admin"], queryFn: () => estAdmin() });
  const [o, setO] = useState<K>("bord");
  if (isLoading) return null;
  if (!a?.admin) return <p className="py-16 text-center text-muted-foreground">Accès réservé. <Link to="/catalogue" className="text-primary">Retour</Link></p>;
  return (
    <div className="space-y-5">
      <PageTitle eyebrow="Administration" title="Pilotage BrodIA" />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar">
        {ONGLETS.map((x) => <button key={x.k} onClick={() => setO(x.k)} className={`chip ${o === x.k ? "!border-primary !bg-primary !text-primary-foreground" : ""}`}>{x.label}</button>)}
      </div>
      {o === "bord" && <Bord />}
      {o === "catalogue" && <Catalogue />}
      {o === "numerisations" && <Numerisations />}
      {o === "clients" && <Clients />}
      {o === "reglages" && <Reglages />}
    </div>
  );
}

function Kpi({ icon: I, label, value, sub }: { icon: typeof Users; label: string; value: string; sub?: string }) {
  return (
    <div className="card-atelier p-4">
      <I className="h-5 w-5 text-primary" />
      <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="font-display text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Bord() {
  const { data: d, error } = useQuery({ queryKey: ["admin-apercu"], queryFn: () => adminApercu() });
  if (error) return <p className="text-destructive">Données indisponibles.</p>;
  if (!d) return <div className="skeleton-or h-64 rounded-3xl" />;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Kpi icon={Users} label="Clients" value={String(d.users)} sub={`+${d.users7} cette semaine`} />
        <Kpi icon={ScanLine} label="Numérisations" value={String(d.designs)} sub={`+${d.designs7} cette semaine`} />
        <Kpi icon={ShoppingBag} label="Modèles vendus" value={String(d.achats)} />
        <Kpi icon={Wallet} label="Revenus" value={fcfa(d.revenus)} sub={`${fcfa(d.revenus30)} sur 30 j · ${d.commandesOk} paiements`} />
      </div>
      <div className="card-atelier p-5">
        <p className="flex items-center gap-2 font-display text-lg font-semibold"><Cpu className="h-5 w-5 text-primary" />Coût de l'IA (30 jours)</p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-muted-foreground">Appels</p><p className="font-bold">{d.ia.appels30} ({d.ia.echecs30} échecs)</p></div>
          <div><p className="text-muted-foreground">Broderies analysées</p><p className="font-bold">{d.ia.designsIA}</p></div>
          <div><p className="text-muted-foreground">Jetons entrée / sortie</p><p className="font-bold">{(d.ia.tokIn / 1000).toFixed(0)} k / {(d.ia.tokOut / 1000).toFixed(0)} k</p></div>
          <div><p className="text-muted-foreground">Par broderie</p><p className="font-bold">{d.ia.tokParBroderie ? `${(d.ia.tokParBroderie.in / 1000).toFixed(1)} k / ${(d.ia.tokParBroderie.out / 1000).toFixed(1)} k` : "—"}</p></div>
        </div>
        <div className="mt-4 rounded-2xl bg-primary/10 p-4">
          {d.ia.coutXof30 === null ? (
            <p className="text-sm text-muted-foreground">Renseignez le prix de l'API (dollars par million de jetons) dans « Tarifs & réglages » pour voir le coût en F CFA et votre marge par broderie.</p>
          ) : (<>
            <p className="text-sm text-muted-foreground">Coût IA sur 30 jours</p>
            <p className="font-display text-2xl font-bold text-primary">{fcfa(d.ia.coutXof30)}</p>
            <p className="text-sm">≈ <b>{fcfa(d.ia.coutXofParBroderie ?? 0)}</b> par broderie numérisée</p>
          </>)}
        </div>
      </div>
    </div>
  );
}

function Catalogue() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-catalogue"], queryFn: () => adminCatalogue() });
  const maj = async (id: string, champs: Record<string, unknown>) => {
    try { await adminMajModele({ data: { id, ...champs } as never }); await qc.invalidateQueries({ queryKey: ["admin-catalogue"] }); await qc.invalidateQueries({ queryKey: ["catalogue"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Pour ajouter un modèle : numérisez-le (gratuit pour l'admin), puis publiez-le depuis l'onglet « Numérisations ».</p>
      {data?.map((m) => (
        <div key={m.id} className="card-atelier flex gap-3 p-3">
          {m.preview_path ? <img src={m.preview_path} alt="" className="h-24 w-20 rounded-xl object-cover" /> : <div className="h-24 w-20 rounded-xl bg-white/5" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display font-semibold">{m.title}</p>
            <p className="text-xs text-muted-foreground">{m.category} · {m.sales_count} vente{m.sales_count > 1 ? "s" : ""}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-white/10">
                <button className="p-1.5" onClick={() => maj(m.id, { price_credits: Math.max(0, m.price_credits - 1) })}><Minus className="h-3.5 w-3.5" /></button>
                <span className="px-1 text-sm font-bold">{m.price_credits} cr.</span>
                <button className="p-1.5" onClick={() => maj(m.id, { price_credits: m.price_credits + 1 })}><Plus className="h-3.5 w-3.5" /></button>
              </div>
              <button onClick={() => maj(m.id, { published: !m.published })} className={`chip text-xs ${m.published ? "!border-emerald-500/50 !text-emerald-400" : ""}`}>{m.published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{m.published ? "En ligne" : "Masqué"}</button>
              <button onClick={() => maj(m.id, { featured: !m.featured })} className={`chip text-xs ${m.featured ? "!border-primary !text-primary" : ""}`}><Star className="h-3.5 w-3.5" />Vedette</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Numerisations() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-numerisations"], queryFn: () => adminNumerisations() });
  const [pub, setPub] = useState<{ id: string; title: string } | null>(null);
  const [f, setF] = useState({ title: "", description: "", category: "motif", price: 2 });
  const publier = async () => {
    if (!pub) return;
    try {
      await adminPublierNumerisation({ data: { designId: pub.id, title: f.title, description: f.description, category: f.category as never, price_credits: f.price } });
      toast.success("Ajouté au catalogue (masqué). Activez-le dans l'onglet Catalogue.");
      setPub(null); await qc.invalidateQueries({ queryKey: ["admin-catalogue"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
  };
  return (
    <div className="space-y-3">
      {data?.map((d) => (
        <div key={d.id} className="card-atelier flex gap-3 p-3">
          <div className="h-24 w-20 shrink-0 rounded-xl bg-[oklch(0.95_0.025_85)]">{d.apercu && <img src={d.apercu} alt="" className="h-full w-full object-contain p-1" />}</div>
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-semibold">{d.title}</p>
            <p className="text-xs text-muted-foreground">{new Date(d.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} · {d.status} · {d.corrections} correction{d.corrections > 1 ? "s" : ""}</p>
            {d.jetons && <p className="text-xs text-muted-foreground">Jetons : {(d.jetons.in / 1000).toFixed(1)} k / {(d.jetons.out / 1000).toFixed(1)} k</p>}
            {d.status === "pret" && <button onClick={() => { setPub({ id: d.id, title: d.title }); setF({ ...f, title: d.title }); }} className="chip mt-2 text-xs"><Upload className="h-3.5 w-3.5" />Publier au catalogue</button>}
          </div>
        </div>
      ))}
      {pub && (
        <div className="card-atelier seam space-y-3 p-5">
          <p className="font-display text-lg font-semibold">Publier « {pub.title} »</p>
          <input className="field" placeholder="Titre" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <textarea className="field min-h-24" placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {["motif", "plastron", "col", "bordure", "manche", "ensemble"].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input className="field" type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) })} />
          </div>
          <p className="text-xs text-muted-foreground">Ne publiez que des modèles dont vous avez les droits (créations originales ou autorisées).</p>
          <div className="flex gap-2"><button onClick={publier} className="btn-or flex-1 py-3">Publier</button><button onClick={() => setPub(null)} className="btn-ligne px-4">Annuler</button></div>
        </div>
      )}
    </div>
  );
}

function Clients() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-clients"], queryFn: () => adminUtilisateurs() });
  const [q, setQ] = useState("");
  const credit = async (userId: string, delta: number) => {
    try { await adminAjouterCredits({ data: { userId, delta, motif: "geste_admin" } }); toast.success(`${delta > 0 ? "+" : ""}${delta} crédit(s)`); await qc.invalidateQueries({ queryKey: ["admin-clients"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
  };
  const liste = (data ?? []).filter((u) => !q || `${u.full_name} ${u.atelier} ${u.email} ${u.phone}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <input className="field" placeholder="Rechercher un client" value={q} onChange={(e) => setQ(e.target.value)} />
      {liste.map((u) => (
        <div key={u.id} className="card-atelier flex items-center justify-between gap-3 p-4 text-sm">
          <div className="min-w-0">
            <p className="truncate font-semibold">{u.full_name || "—"} {u.atelier ? <span className="text-muted-foreground">· {u.atelier}</span> : null}</p>
            <p className="truncate text-xs text-muted-foreground">{u.email} {u.phone ? `· ${u.phone}` : ""}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button onClick={() => credit(u.id, -1)} className="rounded-full border border-white/10 p-1.5"><Minus className="h-3.5 w-3.5" /></button>
            <span className="w-8 text-center font-display font-bold">{u.credits}</span>
            <button onClick={() => credit(u.id, 1)} className="rounded-full border border-white/10 p-1.5"><Plus className="h-3.5 w-3.5" /></button>
            <button onClick={() => credit(u.id, 5)} className="chip px-2 py-1 text-xs">+5</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Reglages() {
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
      {data.packs.map((p) => <PackForm key={p.code} pack={p} onSave={savePack} />)}
      <p className="pt-2 font-display text-lg font-semibold">Réglages</p>
      {([
        ["credits_bienvenue", "Crédits offerts à l'inscription"],
        ["passes_correction", "Passes d'auto-correction de l'IA (0 à 3)"],
        ["whatsapp_support", "Numéro WhatsApp du support (ex. 22790000000)"],
        ["prix_ia_entree_usd_mtok", "Prix API : $ par million de jetons d'entrée"],
        ["prix_ia_sortie_usd_mtok", "Prix API : $ par million de jetons de sortie"],
        ["taux_usd_xof", "Taux de change $ → F CFA"],
      ] as const).map(([k, label]) => <Reglage key={k} label={label} init={S[k] === undefined ? "" : String(S[k])} onSave={(v) => saveSetting(k, v)} />)}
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
