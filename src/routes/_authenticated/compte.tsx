import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Store, User, LogOut, ShieldCheck, Loader2, Smartphone, LayoutDashboard, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/lib/profile";
import { PageTitle, Piece } from "@/components/ui-brodia";
import { initiateCheckout, getPaymentAvailability } from "@/lib/payments/checkout.functions";
import { estAdmin } from "@/lib/admin.functions";
import { PAY_COUNTRIES } from "@/lib/payments/phone";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { nomPays, decouperNumero } from "@/lib/pays";
import { Champ, ChampWhatsApp, whatsappComplet } from "@/components/auth-ui";

export const Route = createFileRoute("/_authenticated/compte")({ component: Compte });

type Pack = { code: string; name: string; credits: number; price_xof: number; highlight: boolean };
const fcfa = (n: number) => n.toLocaleString("fr-FR") + " FCFA";
const MOTIFS: Record<string, string> = { bienvenue: "Cadeau de bienvenue", numerisation: "Numérisation IA", remboursement: "Crédit rendu", achat_catalogue: "Achat catalogue", achat_pack: "Recharge", geste_admin: "Geste commercial" };

function Compte() {
  const [edition, setEdition] = useState(false);
  const { data: p } = useProfile();
  const nav = useNavigate();
  const [pack, setPack] = useState<Pack | null>(null);
  const { data: packs } = useQuery({
    queryKey: ["packs"],
    queryFn: async () => {
      const { data } = await supabase.from("credit_packs").select("code,name,credits,price_xof,highlight").eq("active", true).order("sort_order");
      return (data ?? []) as Pack[];
    },
  });
  const { data: dispo } = useQuery({ queryKey: ["paiement-dispo"], queryFn: () => getPaymentAvailability() });
  const { data: admin } = useQuery({ queryKey: ["admin"], queryFn: () => estAdmin() });
  const { data: wa } = useQuery({
    queryKey: ["whatsapp"],
    queryFn: async () => String((await supabase.from("app_settings").select("value").eq("key", "whatsapp_support").maybeSingle()).data?.value ?? ""),
  });
  const { data: mouvements } = useQuery({
    queryKey: ["mouvements"],
    queryFn: async () => {
      const { data } = await supabase.from("credit_ledger").select("delta,reason,created_at").order("created_at", { ascending: false }).limit(12);
      return data ?? [];
    },
  });

  return (
    <div className="space-y-5">
      <PageTitle eyebrow="Mon atelier" title={p?.atelier || p?.full_name || "Mon compte"} />

      <div className="relative overflow-hidden rounded-[1.8rem] border border-primary/30 p-6 shadow-2xl shadow-black/40"
        style={{ background: "linear-gradient(135deg, oklch(0.32 0.07 272), oklch(0.22 0.05 272) 55%, oklch(0.3 0.08 60))" }}>
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-primary/30 blur-3xl" />
        <svg className="pointer-events-none absolute -bottom-6 -right-6 h-40 w-40 opacity-20" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="#f2cf7a" strokeWidth="2" strokeDasharray="4 3" /><circle cx="50" cy="50" r="30" fill="none" stroke="#f2cf7a" strokeWidth="2" strokeDasharray="4 3" /></svg>
        <p className="eyebrow">Solde</p>
        <div className="mt-2 flex items-center gap-3">
          <Piece className="h-12 w-12" />
          <p className="font-display text-6xl font-bold leading-none">{p?.credits ?? "…"}</p>
          <p className="self-end pb-1.5 text-sm font-semibold text-muted-foreground">crédit{(p?.credits ?? 0) > 1 ? "s" : ""}</p>
        </div>
        <p className="mt-4 text-sm text-[oklch(0.85_0.03_85)]">1 crédit = 1 numérisation IA · modèles du catalogue dès 1 crédit</p>
      </div>

      <div>
        <h2 className="font-display text-xl font-semibold">Recharger</h2>
        <div className="mt-3 space-y-2.5">
          {packs?.map((k) => (
            <button key={k.code} onClick={() => setPack(k)} className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition active:scale-[0.99] ${k.highlight ? "border-primary/60 bg-primary/10" : "border-white/10 bg-white/[0.03]"}`}>
              <div>
                <p className="flex items-center gap-2 font-display text-lg font-semibold">{k.name}{k.highlight && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-primary-foreground">Le plus choisi</span>}</p>
                <p className="text-sm text-muted-foreground">{k.credits} crédits · {Math.round(k.price_xof / k.credits)} FCFA le crédit</p>
              </div>
              <p className="font-display text-lg font-bold text-primary">{fcfa(k.price_xof)}</p>
            </button>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-primary" />Paiement sécurisé par Mobile Money ou carte (Chariow).</p>
      </div>

      {mouvements && mouvements.length > 0 && (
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
        <Ligne k="Nom complet" v={p?.full_name} /><Ligne k="Atelier" v={p?.atelier} /><Ligne k="WhatsApp" v={p?.phone} /><Ligne k="Pays" v={nomPays(p?.country)} /><Ligne k="E-mail" v={p?.email} />
      </div>
      {edition && p && <EditionProfil p={p} onClose={() => setEdition(false)} />}

      {admin?.admin && <Link to="/admin" className="btn-ligne w-full py-3.5"><LayoutDashboard className="h-4 w-4" />Tableau de bord administrateur</Link>}
      {wa && <a href={`https://wa.me/${wa}`} className="btn-ligne w-full py-3.5"><MessageCircle className="h-4 w-4" />Aide sur WhatsApp</a>}
      <button onClick={async () => { await supabase.auth.signOut(); await nav({ to: "/" }); }} className="btn-ligne w-full py-3.5 text-muted-foreground">
        <LogOut className="h-4 w-4" /> Se déconnecter
      </button>

      <Paiement pack={pack} onClose={() => setPack(null)} dispo={dispo?.available ?? false} wa={wa ?? ""} email={p?.email ?? ""} telephone={p?.phone ?? ""} />
    </div>
  );
}

function Paiement({ pack, onClose, dispo, wa, email, telephone }: { pack: Pack | null; onClose: () => void; dispo: boolean; wa: string; email: string; telephone: string }) {
  const [pays, setPays] = useState("NE");
  const [tel, setTel] = useState(telephone);
  const [busy, setBusy] = useState(false);
  async function payer() {
    if (!pack) return;
    setBusy(true);
    try {
      const r = await initiateCheckout({ data: { pack: pack.code, countryCode: pays, phone: tel } });
      if (!r.ok) { toast.error(r.message); return; }
      window.location.href = r.url;
    } catch (e) { toast.error(e instanceof Error ? e.message : "Paiement impossible."); }
    finally { setBusy(false); }
  }
  return (
    <Dialog open={!!pack} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl border-white/10 bg-[oklch(0.22_0.04_272)]">
        {pack && (<>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Pack {pack.name}</DialogTitle>
            <DialogDescription>{pack.credits} crédits · {fcfa(pack.price_xof)}</DialogDescription>
          </DialogHeader>
          {dispo ? (
            <div className="space-y-3">
              <select className="field" value={pays} onChange={(e) => setPays(e.target.value)}>
                {PAY_COUNTRIES.map((c) => <option key={c.iso} value={c.iso}>{c.name}</option>)}
              </select>
              <div className="relative">
                <Smartphone className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input className="field pl-11" inputMode="tel" placeholder="Numéro Mobile Money" value={tel} onChange={(e) => setTel(e.target.value)} />
              </div>
              <button onClick={payer} disabled={busy || tel.replace(/\D/g, "").length < 6} className="btn-or w-full py-3.5">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null} Payer {fcfa(pack.price_xof)}
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">Le paiement en ligne arrive très bientôt. En attendant, rechargez directement auprès de l'équipe BrodIA.</p>
              {wa ? (
                <a className="btn-or w-full py-3.5" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Bonjour, je souhaite le pack ${pack.name} (${pack.credits} crédits, ${fcfa(pack.price_xof)}) pour le compte ${email}.`)}`}>
                  <MessageCircle className="h-5 w-5" /> Commander sur WhatsApp
                </a>
              ) : <p className="font-semibold">Contactez l'équipe BrodIA pour recharger.</p>}
            </div>
          )}
        </>)}
      </DialogContent>
    </Dialog>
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
