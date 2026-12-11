import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, CheckCircle2, Crown, Minus, Phone, Plus, Search, ShieldCheck, Upload, X } from "lucide-react";
import {
  adminClients, adminFicheClient, adminAjouterCredits, adminSuspendre, adminRole, adminCommandes, adminValiderCommande,
  adminNumerisations, adminPublierNumerisation, adminAppelsIA, adminJournaux, adminMarquerWebhook,
} from "@/lib/admin.functions";
import { Drapeau } from "./stats";
import { PAYS_AFRIQUE, nomPays } from "@/lib/pays";
import { BoutonCsv, Carte, Chargement, Filtres, Ligne, Pastille, Vide, dateCourte, dateHeure, exportCsv, fcfa, ilYa, nb } from "./ui";

const erreur = (e: unknown) => toast.error(e instanceof Error ? e.message : "Erreur");
const wa = (phone: string | null) => (phone ? `https://wa.me/${phone.replace(/\D/g, "")}` : null);

// ---------------------------------------------------------------- Clients
type Client = Awaited<ReturnType<typeof adminClients>>[number];
const FILTRES_CLIENTS = [
  { k: "tous", label: "Tous" }, { k: "payants", label: "Payants" }, { k: "actifs", label: "Actifs 7 j" },
  { k: "inactifs", label: "Inactifs 30 j" }, { k: "sans_credit", label: "Sans crédit" }, { k: "suspendus", label: "Suspendus" }, { k: "admins", label: "Admins" },
] as const;

export function Clients() {
  const { data, isLoading } = useQuery({ queryKey: ["admin-clients"], queryFn: () => adminClients() });
  const [q, setQ] = useState("");
  const [f, setF] = useState<(typeof FILTRES_CLIENTS)[number]["k"]>("tous");
  const [tri, setTri] = useState<"recent" | "depense" | "credits" | "activite">("recent");
  const [pays, setPays] = useState("tous");
  const [fiche, setFiche] = useState<Client | null>(null);
  const liste = useMemo(() => {
    const j = (d: string | null) => (d ? (Date.now() - new Date(d).getTime()) / 86400000 : 1e9);
    let l = (data ?? []).filter((u) => !q || `${u.full_name} ${u.atelier} ${u.email} ${u.phone}`.toLowerCase().includes(q.toLowerCase()));
    if (pays !== "tous") l = l.filter((u) => (u.pays ?? "?") === pays);
    l = l.filter((u) => f === "tous" || (f === "payants" && u.paye_xof > 0) || (f === "actifs" && j(u.derniere_activite) < 7) || (f === "inactifs" && j(u.derniere_activite) >= 30)
      || (f === "sans_credit" && u.credits <= 0) || (f === "suspendus" && u.suspendu) || (f === "admins" && u.admin));
    const cle = { recent: (u: Client) => -new Date(u.created_at).getTime(), depense: (u: Client) => -u.paye_xof, credits: (u: Client) => -u.credits, activite: (u: Client) => j(u.derniere_activite) }[tri];
    return [...l].sort((a, b) => cle(a) - cle(b));
  }, [data, q, f, tri, pays]);
  if (isLoading) return <Chargement />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input className="field pl-10" placeholder="Nom, atelier, e-mail, téléphone…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="field w-auto" value={pays} onChange={(e) => setPays(e.target.value)} aria-label="Pays">
          <option value="tous" className="bg-card">Tous les pays</option>
          {PAYS_AFRIQUE.filter((p) => data?.some((u) => u.pays === p.iso)).map((p) => <option key={p.iso} value={p.iso} className="bg-card">{p.nom}</option>)}
        </select>
        <select className="field w-auto" value={tri} onChange={(e) => setTri(e.target.value as typeof tri)}>
          <option value="recent">Plus récents</option><option value="depense">Plus gros clients</option><option value="credits">Plus de crédits</option><option value="activite">Dernière activité</option>
        </select>
        <BoutonCsv onClick={() => exportCsv("clients", liste.map((u) => ({ nom: u.full_name, atelier: u.atelier, pays_nom: nomPays(u.pays), email: u.email, whatsapp: u.phone, pays: u.pays, credits: u.credits, depense_fcfa: u.paye_xof, numerisations: u.numerisations, achats: u.achats, inscrit: u.created_at, derniere_activite: u.derniere_activite, connexion: u.fournisseur })))} />
      </div>
      <Filtres valeur={f} options={FILTRES_CLIENTS} onChange={setF} />
      <p className="text-xs text-muted-foreground">{liste.length} client(s)</p>
      {!liste.length ? <Vide texte="Aucun client ne correspond." /> : (
        <div className="overflow-hidden rounded-2xl border border-white/8">
          <div className="hidden grid-cols-[1.6fr_1.2fr_0.6fr_0.8fr_0.7fr_0.8fr] gap-3 bg-white/[0.03] px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground lg:grid">
            <span>Client</span><span>Contact</span><span>Crédits</span><span>Dépensé</span><span>Activité</span><span>Statut</span>
          </div>
          {liste.map((u) => (
            <button key={u.id} onClick={() => setFiche(u)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-t border-white/5 px-4 py-3 text-left text-sm transition hover:bg-white/[0.03] lg:grid-cols-[1.6fr_1.2fr_0.6fr_0.8fr_0.7fr_0.8fr]">
              <span className="min-w-0">
                <span className="flex items-center gap-2 truncate font-semibold"><Drapeau iso={u.pays} />{u.atelier || u.full_name || "Sans nom"}</span>
                <span className="block truncate text-xs text-muted-foreground">{u.atelier ? u.full_name : "Pas d'atelier"} · inscrit le {dateCourte(u.created_at)}</span>
              </span>
              <span className="min-w-0 text-xs text-muted-foreground lg:text-sm">
                <span className="block truncate">{u.email}</span>
                <span className="block truncate">{u.phone || "—"}</span>
              </span>
              <span className="font-display font-bold">{u.credits} <span className="text-xs font-normal text-muted-foreground lg:hidden">crédits</span></span>
              <span className="font-semibold">{fcfa(u.paye_xof)}</span>
              <span className="text-xs text-muted-foreground">{ilYa(u.derniere_activite)}</span>
              <span className="flex flex-wrap gap-1">
                {u.admin && <Pastille ton="or"><Crown className="h-3 w-3" />Admin</Pastille>}
                {u.suspendu ? <Pastille ton="ko">Suspendu</Pastille> : u.paye_xof > 0 ? <Pastille ton="ok">Payant</Pastille> : <Pastille ton="neutre">Gratuit</Pastille>}
                {u.fournisseur === "google" && <Pastille ton="neutre">Google</Pastille>}
              </span>
            </button>
          ))}
        </div>
      )}
      {fiche && <FicheClient u={fiche} onClose={() => setFiche(null)} />}
    </div>
  );
}

function FicheClient({ u, onClose }: { u: Client; onClose: () => void }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-fiche", u.id], queryFn: () => adminFicheClient({ data: { userId: u.id } }) });
  const [delta, setDelta] = useState(5);
  const [busy, setBusy] = useState(false);
  const rafraichir = async () => { await qc.invalidateQueries({ queryKey: ["admin-clients"] }); await qc.invalidateQueries({ queryKey: ["admin-fiche", u.id] }); };
  const act = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); toast.success(ok); await rafraichir(); } catch (e) { erreur(e); } finally { setBusy(false); } };
  const lienWa = wa(u.phone);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <aside className="h-full w-full max-w-lg overflow-y-auto bg-background p-5 shadow-2xl sm:border-l sm:border-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold">{u.full_name || "Sans nom"}</p>
            <p className="truncate text-sm text-muted-foreground">{u.atelier || "Aucun atelier"} · {u.email}</p>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 hover:bg-white/5" aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {lienWa && <a href={lienWa} target="_blank" rel="noreferrer" className="chip text-xs"><Phone className="h-3.5 w-3.5" />WhatsApp</a>}
          <button disabled={busy} onClick={() => act(() => adminSuspendre({ data: { userId: u.id, suspendre: !u.suspendu } }), u.suspendu ? "Compte réactivé" : "Compte suspendu")} className="chip text-xs"><Ban className="h-3.5 w-3.5" />{u.suspendu ? "Réactiver" : "Suspendre"}</button>
          <button disabled={busy} onClick={() => act(() => adminRole({ data: { userId: u.id, admin: !u.admin } }), u.admin ? "Droits admin retirés" : "Nommé administrateur")} className="chip text-xs"><ShieldCheck className="h-3.5 w-3.5" />{u.admin ? "Retirer admin" : "Nommer admin"}</button>
        </div>

        <Carte titre="Crédits" className="mt-4">
          <div className="flex items-center justify-between">
            <p className="font-display text-3xl font-bold">{u.credits}</p>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setDelta(delta - 1)} className="rounded-full border border-white/10 p-2"><Minus className="h-4 w-4" /></button>
              <span className="w-10 text-center font-bold">{delta > 0 ? "+" : ""}{delta}</span>
              <button onClick={() => setDelta(delta + 1)} className="rounded-full border border-white/10 p-2"><Plus className="h-4 w-4" /></button>
              <button disabled={busy || !delta} onClick={() => act(() => adminAjouterCredits({ data: { userId: u.id, delta, motif: "geste_admin" } }), `${delta > 0 ? "+" : ""}${delta} crédit(s)`)} className="btn-or px-4 py-2 text-sm">Appliquer</button>
            </div>
          </div>
        </Carte>

        <Carte titre="Profil" className="mt-3">
          <Ligne k="Nom complet" v={u.full_name || "—"} />
          <Ligne k="Atelier" v={u.atelier || "—"} />
          <Ligne k="WhatsApp" v={u.phone || "—"} />
          <Ligne k="Pays" v={<span className="flex items-center gap-2"><Drapeau iso={u.pays} />{nomPays(u.pays)}</span>} />
          <Ligne k="Connexion" v={u.fournisseur === "google" ? "Google" : "E-mail"} />
          <Ligne k="Inscrit le" v={dateHeure(u.created_at)} />
          <Ligne k="Dernière connexion" v={dateHeure(u.derniere_connexion)} />
          <Ligne k="Dernière activité" v={ilYa(u.derniere_activite)} />
          <Ligne k="Total payé" v={fcfa(u.paye_xof)} />
          <Ligne k="Numérisations / achats" v={`${u.numerisations} / ${u.achats}`} />
        </Carte>

        {!data ? <Chargement h="h-40" /> : (<>
          <Carte titre="Paiements" className="mt-3">
            {data.commandes.length ? data.commandes.map((c, i) => <Ligne key={i} k={`${dateCourte(c.created_at)} · ${c.pack_code} (${c.credits} cr.)`} v={<>{fcfa(c.amount_xof)} <StatutCommande s={c.status} /></>} />) : <p className="text-sm text-muted-foreground">Aucun paiement.</p>}
          </Carte>
          <Carte titre="Mouvements de crédits" className="mt-3">
            {data.ledger.length ? data.ledger.map((l, i) => <Ligne key={i} k={`${dateHeure(l.created_at)} · ${l.reason}`} v={<span className={l.delta > 0 ? "text-emerald-400" : "text-rose-300"}>{l.delta > 0 ? "+" : ""}{l.delta}</span>} />) : <p className="text-sm text-muted-foreground">Aucun mouvement.</p>}
          </Carte>
          <Carte titre="Numérisations" className="mt-3">
            {data.designs.length ? data.designs.map((d) => <Ligne key={d.id} k={`${dateCourte(d.created_at)} · ${d.title}`} v={d.status === "pret" ? <Pastille ton="ok">{nb(d.points ?? 0)} pts</Pastille> : d.credit_refunded ? <Pastille ton="neutre">Remboursée</Pastille> : <Pastille ton="attente">Inachevée</Pastille>} />) : <p className="text-sm text-muted-foreground">Aucune numérisation.</p>}
          </Carte>
          <Carte titre="Achats du catalogue" className="mt-3">
            {data.achats.length ? data.achats.map((a, i) => <Ligne key={i} k={`${dateCourte(a.created_at)} · ${(a.catalogue_items as { title?: string } | null)?.title ?? "Modèle"}`} v={`${a.price_credits} cr.`} />) : <p className="text-sm text-muted-foreground">Aucun achat.</p>}
          </Carte>
        </>)}
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- Commandes
function StatutCommande({ s }: { s: string }) {
  const m: Record<string, [string, "ok" | "attente" | "ko" | "neutre"]> = { completed: ["Payée", "ok"], pending: ["En attente", "attente"], review: ["À vérifier", "attente"], failed: ["Échouée", "ko"], cancelled: ["Annulée", "ko"] };
  const [l, t] = m[s] ?? [s, "neutre"];
  return <Pastille ton={t}>{l}</Pastille>;
}
const FILTRES_CMD = [{ k: "toutes", label: "Toutes" }, { k: "completed", label: "Payées" }, { k: "pending", label: "En attente" }, { k: "review", label: "À vérifier" }, { k: "failed", label: "Échouées" }] as const;

export function Commandes() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["admin-commandes"], queryFn: () => adminCommandes() });
  const [f, setF] = useState<(typeof FILTRES_CMD)[number]["k"]>("toutes");
  const liste = (data ?? []).filter((c) => f === "toutes" || c.status === f || (f === "failed" && c.status === "cancelled"));
  const total = liste.filter((c) => c.status === "completed").reduce((s, c) => s + (c.paid_amount_xof ?? c.amount_xof), 0);
  const valider = async (id: string) => {
    if (!confirm("Confirmer que ce paiement a bien été reçu ? Les crédits seront ajoutés au client.")) return;
    try { await adminValiderCommande({ data: { orderId: id, note: "" } }); toast.success("Commande validée, crédits ajoutés"); await qc.invalidateQueries({ queryKey: ["admin-commandes"] }); await qc.invalidateQueries({ queryKey: ["admin-stats"] }); }
    catch (e) { erreur(e); }
  };
  if (isLoading) return <Chargement />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Filtres valeur={f} options={FILTRES_CMD} onChange={setF} />
        <BoutonCsv onClick={() => exportCsv("paiements", liste.map((c) => ({ date: c.created_at, client: c.client, whatsapp: c.phone, email: c.customer_email, pack: c.pack_code, credits: c.credits, montant_fcfa: c.amount_xof, paye_fcfa: c.paid_amount_xof, statut: c.status, vente_chariow: c.chariow_sale_id, note: c.note })))} />
      </div>
      <p className="text-xs text-muted-foreground">{liste.length} commande(s) · encaissé : <b className="text-foreground">{fcfa(total)}</b></p>
      {!liste.length ? <Vide texte="Aucune commande." /> : (
        <div className="overflow-hidden rounded-2xl border border-white/8">
          {liste.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 px-4 py-3 text-sm first:border-0">
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.client || c.customer_email || "Client"} <span className="font-normal text-muted-foreground">· {c.pack_code} · {c.credits} crédits</span></p>
                <p className="truncate text-xs text-muted-foreground">{dateHeure(c.created_at)} {c.phone ? `· ${c.phone}` : ""} {c.chariow_sale_id ? `· ${c.chariow_sale_id}` : ""} {c.note ? `· ${c.note}` : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold">{fcfa(c.amount_xof)}</span>
                <StatutCommande s={c.status} />
                {["pending", "review", "failed"].includes(c.status) && <button onClick={() => valider(c.id)} className="chip text-xs"><CheckCircle2 className="h-3.5 w-3.5" />Valider</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Numérisations
export function Numerisations() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["admin-numerisations"], queryFn: () => adminNumerisations() });
  const [pub, setPub] = useState<{ id: string; title: string } | null>(null);
  const [f, setF] = useState({ title: "", description: "", category: "motif", price: 2 });
  const publier = async () => {
    if (!pub) return;
    try {
      await adminPublierNumerisation({ data: { designId: pub.id, title: f.title, description: f.description, category: f.category as never, price_credits: f.price } });
      toast.success("Ajouté à la bibliothèque (masqué). Mettez-le en ligne depuis « Bibliothèque ».");
      setPub(null); await qc.invalidateQueries({ queryKey: ["admin-catalogue"] });
    } catch (e) { erreur(e); }
  };
  if (isLoading) return <Chargement />;
  if (!data?.length) return <Vide texte="Aucune numérisation pour le moment." />;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data.map((d) => (
          <div key={d.id} className="card-atelier flex gap-3 p-3">
            <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-[#f3f2ee]">{d.apercu && <img src={d.apercu} alt="" className="h-full w-full object-contain p-1" />}</div>
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-semibold">{d.title}</p>
              <p className="text-xs text-muted-foreground">{dateHeure(d.created_at)}</p>
              <p className="text-xs text-muted-foreground">{d.width_mm ? `${(d.width_mm / 10).toFixed(1)} × ${((d.height_mm ?? 0) / 10).toFixed(1)} cm · ` : ""}{d.points ? `${nb(d.points)} pts` : ""}</p>
              {d.jetons && <p className="text-xs text-muted-foreground">IA : {(d.jetons.in / 1000).toFixed(1)} k / {(d.jetons.out / 1000).toFixed(1)} k jetons{d.jetons.usd ? ` · ${d.jetons.usd.toFixed(3)} $` : ""}</p>}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {d.status === "pret" ? <Pastille ton="ok">Prête</Pastille> : <Pastille ton="attente">Inachevée</Pastille>}
                {d.status === "pret" && <button onClick={() => { setPub({ id: d.id, title: d.title }); setF({ ...f, title: d.title }); }} className="chip px-2 py-0.5 text-[11px]"><Upload className="h-3 w-3" />Publier</button>}
              </div>
            </div>
          </div>
        ))}
      </div>
      {pub && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setPub(null)}>
          <div className="card-atelier w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <p className="font-display text-lg font-semibold">Publier « {pub.title} »</p>
            <input className="field" placeholder="Titre" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            <textarea className="field min-h-24" placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                {["motif", "plastron", "col", "bordure", "manche", "ensemble"].map((c) => <option key={c}>{c}</option>)}
              </select>
              <label className="relative"><input className="field pr-16" type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) })} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">crédits</span></label>
            </div>
            <p className="text-xs text-muted-foreground">Ne publiez que des modèles dont vous avez les droits.</p>
            <div className="flex gap-2"><button onClick={publier} className="btn-or flex-1 py-3">Publier</button><button onClick={() => setPub(null)} className="btn-ligne px-4">Annuler</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Appels IA
export function AppelsIA() {
  const { data, isLoading } = useQuery({ queryKey: ["admin-appels-ia"], queryFn: () => adminAppelsIA() });
  if (isLoading) return <Chargement h="h-40" />;
  if (!data?.length) return <Vide texte="Aucun appel à l'IA pour le moment." />;
  return (
    <Carte titre="Derniers appels à l'IA" action={<BoutonCsv onClick={() => exportCsv("appels-ia", data)} />}>
      <div className="max-h-[28rem] overflow-y-auto">
        {data.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 border-b border-white/5 py-2 text-xs last:border-0">
            <span className="min-w-0 truncate text-muted-foreground">{dateHeure(c.created_at)} · {c.kind} · {c.model}</span>
            <span className="flex shrink-0 items-center gap-2">
              <span>{nb(c.input_tokens)} / {nb(c.output_tokens)}</span>
              <span className="text-muted-foreground">{c.duration_ms ? `${(c.duration_ms / 1000).toFixed(1)} s` : ""}</span>
              {c.ok ? <Pastille ton="ok">OK</Pastille> : <Pastille ton="ko">{(c.error ?? "Échec").slice(0, 24)}</Pastille>}
            </span>
          </div>
        ))}
      </div>
    </Carte>
  );
}

// ---------------------------------------------------------------- Journal
const ACTIONS: Record<string, string> = {
  credits: "Crédits modifiés", modele_modifie: "Modèle modifié", modele_ajoute: "Modèle ajouté", modele_supprime: "Modèle supprimé", modele_retire: "Modèle retiré de la vente",
  modele_publie_depuis_numerisation: "Numérisation publiée", pack_modifie: "Pack modifié", reglage: "Réglage modifié", compte_suspendu: "Compte suspendu", compte_reactive: "Compte réactivé",
  admin_ajoute: "Admin ajouté", admin_retire: "Admin retiré", commande_validee_manuellement: "Commande validée à la main", webhook_traite: "Notification traitée",
};
export function Journal() {
  const qc = useQueryClient();
  const { data: raw, isLoading } = useQuery({ queryKey: ["admin-journaux"], queryFn: () => adminJournaux() });
  const [o, setO] = useState<"actions" | "webhooks" | "ventes">("actions");
  if (isLoading || !raw) return <Chargement />;
  const d = JSON.parse(raw) as {
    actions: { id: string; action: string; cible: string | null; details: unknown; created_at: string }[];
    webhooks: { id: string; source: string; extracted_sale_id: string | null; needs_manual_review: boolean; note: string | null; created_at: string }[];
    ventes: { chariow_sale_id: string; outcome: string; created_at: string }[];
  };
  const traiter = async (id: string) => { try { await adminMarquerWebhook({ data: { id } }); await qc.invalidateQueries({ queryKey: ["admin-journaux"] }); } catch (e) { erreur(e); } };
  return (
    <div className="space-y-3">
      <Filtres valeur={o} options={[{ k: "actions", label: "Actions admin" }, { k: "webhooks", label: "Notifications de paiement" }, { k: "ventes", label: "Ventes traitées" }] as const} onChange={setO} />
      <Carte>
        {o === "actions" && (d.actions.length ? d.actions.map((a) => <Ligne key={a.id} k={<>{dateHeure(a.created_at)} · <b className="text-foreground">{ACTIONS[a.action] ?? a.action}</b></>} v={<span className="text-xs font-normal text-muted-foreground">{a.details ? JSON.stringify(a.details).slice(0, 60) : a.cible?.slice(0, 8)}</span>} />) : <Vide texte="Aucune action enregistrée." />)}
        {o === "webhooks" && (d.webhooks.length ? d.webhooks.map((w) => <Ligne key={w.id} k={`${dateHeure(w.created_at)} · ${w.source} ${w.extracted_sale_id ?? ""}`} v={w.needs_manual_review ? <button onClick={() => traiter(w.id)} className="chip text-xs">À revoir · marquer traité</button> : <Pastille ton="ok">OK</Pastille>} />) : <Vide texte="Aucune notification reçue." />)}
        {o === "ventes" && (d.ventes.length ? d.ventes.map((v) => <Ligne key={v.chariow_sale_id} k={`${dateHeure(v.created_at)} · ${v.chariow_sale_id}`} v={v.outcome} />) : <Vide texte="Aucune vente traitée." />)}
      </Carte>
    </div>
  );
}
