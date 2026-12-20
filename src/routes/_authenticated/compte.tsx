import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Store, User, LogOut, ShieldCheck, Loader2, Smartphone, LayoutDashboard, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/lib/profile";
import { PageTitle, Piece } from "@/components/ui-brodia";
import { verifierMesCommandes } from "@/lib/payments/checkout.functions";
import { ListePacks, PaiementPack, type Pack } from "@/components/recharge";
import { estAdmin } from "@/lib/admin.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { nomPays, decouperNumero } from "@/lib/pays";
import { Champ, ChampWhatsApp, whatsappComplet } from "@/components/auth-ui";

export const Route = createFileRoute("/_authenticated/compte")({ component: Compte });

const MOTIFS: Record<string, string> = { bienvenue: "Cadeau de bienvenue", numerisation: "Numérisation IA", remboursement: "Crédit rendu", achat_catalogue: "Achat catalogue", achat_pack: "Recharge", geste_admin: "Geste commercial" };

function Compte() {
  const [edition, setEdition] = useState(false);
  const { data: p } = useProfile();
  const pro=p?.espace==="atelier"||p?.espace==="admin";
  const nav = useNavigate();
  const [pack, setPack] = useState<Pack | null>(null);
  const qc = useQueryClient();
  // Rattrape un paiement confirmé dont le webhook se serait perdu.
  useQuery({
    queryKey: ["mes-commandes",p?.id],enabled:!!p&&pro,
    queryFn: async () => { const r = await verifierMesCommandes(); if (r.credites > 0) { toast.success("Paiement confirmé : crédits ajoutés."); void qc.invalidateQueries({ queryKey: ["profil"] }); void qc.invalidateQueries({ queryKey: ["mouvements"] }); } return r; },
    staleTime: 60_000,
  });
  const { data: admin } = useQuery({ queryKey: ["admin",p?.id],enabled:!!p, queryFn: () => estAdmin() });
  const { data: wa } = useQuery({
    queryKey: ["whatsapp"],
    queryFn: async () => String((await supabase.from("app_settings").select("value").eq("key", "whatsapp_support").maybeSingle()).data?.value ?? ""),
  });
  const { data: mouvements } = useQuery({
    queryKey: ["mouvements",p?.id],enabled:!!p&&pro,
    queryFn: async () => {
      const { data } = await supabase.from("credit_ledger").select("delta,reason,created_at").order("created_at", { ascending: false }).limit(12);
      return data ?? [];
    },
  });

  return (
    <div className="space-y-5">
      <PageTitle eyebrow={p?.espace==="client"?"Espace client":"Mon compte"} title={p?.atelier || p?.full_name || "Mon compte"} />

      {!p?<p>Chargement…</p>:p.espace === "client" ? <div className="card-atelier space-y-2 p-5"><p className="font-semibold">Espace client</p><p className="text-sm text-muted-foreground">{p.monAtelier?"Vos commandes, vos mesures et le catalogue de votre atelier sont dans « Mon atelier ».":"Trouvez un atelier de couture dans votre région."}</p><Link to={p.monAtelier?"/atelier":"/catalogue"} search={{}} className="btn-or inline-flex px-4 py-2">{p.monAtelier?"Mon atelier":"Découvrir les ateliers"}</Link></div> : pro ? <>
      <div className="relative overflow-hidden rounded-[1.8rem] border border-primary/30 p-6 shadow-2xl shadow-black/40"
        style={{ background: "linear-gradient(135deg, oklch(0.28 0.012 45), oklch(0.18 0.012 45) 55%, oklch(0.3 0.08 60))" }}>
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-primary/30 blur-3xl" />
        <svg className="pointer-events-none absolute -bottom-6 -right-6 h-40 w-40 opacity-20" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="#f2cf7a" strokeWidth="2" strokeDasharray="4 3" /><circle cx="50" cy="50" r="30" fill="none" stroke="#f2cf7a" strokeWidth="2" strokeDasharray="4 3" /></svg>
        <p className="eyebrow">Solde</p>
        <div className="mt-2 flex items-center gap-3">
          <Piece className="h-12 w-12" />
          <p className="font-display text-6xl font-bold leading-none">{p?.illimite ? "∞" : p?.credits ?? "…"}</p>
          <p className="self-end pb-1.5 text-sm font-semibold text-muted-foreground">{p?.admin ? "illimité · administrateur" : p?.test ? "phase de test · gratuit" : `crédit${(p?.credits ?? 0) > 1 ? "s" : ""}`}</p>
        </div>
        <p className="mt-4 text-sm text-[oklch(0.85_0.03_85)]">{p?.test&&!p.admin?`Tout est gratuit pendant la phase de test. Aujourd'hui : encore ${p.test.dst_restants} nouveau${(p.test.dst_restants??0)>1?"x":""} modèle${(p.test.dst_restants??0)>1?"s":""} et ${p.test.numerisations_restantes} numérisation${(p.test.numerisations_restantes??0)>1?"s":""}.`:"1 crédit = 1 numérisation IA · modèles du catalogue dès 1 crédit"}</p>
      </div>

      {!p?.test&&<div>
        <h2 className="font-display text-xl font-semibold">Recharger</h2>
        <div className="mt-3"><ListePacks onChoisir={setPack} /></div>
      </div>}

      </>:null}
      {pro&&mouvements && mouvements.length > 0 && (
        <div className="card-atelier p-5">
          <h2 className="font-display text-lg font-semibold">Historique</h2>
          <div className="mt-2 divide-y divide-white/[0.06]">
            {mouvements.map((m, i) => (
              <div key={i} className="flex items-center justify-between py-2.5 text-sm">
                <div><p className="font-semibold">{MOTIFS[m.reason] ?? m.reason}</p><p className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</p></div>
                <span className={`font-display text-base font-bold ${m.delta > 0 ? "text-emerald-400" : "text-muted-foreground"}`}>{m.delta > 0 ? "+" : ""}{m.delta}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card-atelier space-y-1 p-5 text-sm">
        <div className="mb-1 flex items-center justify-between"><h2 className="font-display text-lg font-semibold">Mon profil</h2>
          {p && <button onClick={() => setEdition(true)} className="chip text-xs"><Pencil className="h-3.5 w-3.5" />Modifier</button>}</div>
        <Ligne k="Nom complet" v={p?.full_name} />{pro&&<Ligne k="Atelier" v={p?.atelier} />}<Ligne k="WhatsApp" v={p?.phone} /><Ligne k="Pays" v={nomPays(p?.country)} /><Ligne k="E-mail" v={p?.email} />
      </div>
      {edition && p && <EditionProfil p={p} onClose={() => setEdition(false)} />}

      {admin?.admin && <Link to="/admin" className="btn-ligne w-full py-3.5"><LayoutDashboard className="h-4 w-4" />Tableau de bord administrateur</Link>}
      {wa && <a href={`https://wa.me/${wa}`} className="btn-ligne w-full py-3.5"><MessageCircle className="h-4 w-4" />Aide sur WhatsApp</a>}
      <button onClick={async () => { await supabase.auth.signOut(); qc.clear(); await nav({ to: "/" }); }} className="btn-ligne w-full py-3.5 text-muted-foreground">
        <LogOut className="h-4 w-4" /> Se déconnecter
      </button>

      {pro&&<PaiementPack pack={pack} onClose={() => setPack(null)} email={p?.email} telephone={p?.phone} /> }
    </div>
  );
}

function Ligne({ k, v }: { k: string; v?: string | null | undefined }) {
  return <div className="flex justify-between gap-4 border-b border-white/[0.06] py-2.5 last:border-0"><span className="text-muted-foreground">{k}</span><span className="truncate font-semibold">{v || "—"}</span></div>;
}

function EditionProfil({ p, onClose }: { p: { id: string; full_name: string | null; atelier: string | null; phone: string | null; country: string | null }; onClose: () => void }) {
  const qc = useQueryClient();
  const dep = decouperNumero(p.phone);
  const [nom, setNom] = useState(p.full_name ?? "");
  const [atelier, setAtelier] = useState(p.atelier ?? "");
  const [pays, setPays] = useState(p.country || dep.iso);
  const [numero, setNumero] = useState(dep.national);
  const [busy, setBusy] = useState(false);
  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    const full_name = nom.trim().replace(/\s+/g, " ").slice(0, 80);
    if (full_name.length < 3) return void toast.error("Indiquez votre nom complet.");
    const phone = whatsappComplet(pays, numero);
    if (!phone) return void toast.error("Numéro WhatsApp invalide.");
    setBusy(true);
    const [first_name = "", ...reste] = full_name.split(" ");
    const { error } = await supabase.from("profiles").update({ full_name, first_name, last_name: reste.join(" "), atelier: atelier.trim().slice(0, 80) || null, phone, country: pays, updated_at: new Date().toISOString() }).eq("id", p.id);
    setBusy(false);
    if (error) return void toast.error("Enregistrement impossible.");
    toast.success("Profil mis à jour");
    await qc.invalidateQueries({ queryKey: ["profil"] });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Modifier mon profil</DialogTitle><DialogDescription>Le nom de votre atelier s'affiche sur votre accueil.</DialogDescription></DialogHeader>
        <form onSubmit={enregistrer} className="space-y-4">
          <Champ label="Nom complet" icon={<User />} value={nom} onChange={(e) => setNom(e.target.value)} required minLength={3} autoComplete="name" />
          <Champ label="Nom de l'atelier (facultatif)" icon={<Store />} value={atelier} onChange={(e) => setAtelier(e.target.value)} placeholder="Atelier Couture Élégance" />
          <ChampWhatsApp pays={pays} setPays={setPays} numero={numero} setNumero={setNumero} />
          <button disabled={busy} className="btn-or w-full py-3.5">{busy ? "Enregistrement…" : "Enregistrer"}</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
