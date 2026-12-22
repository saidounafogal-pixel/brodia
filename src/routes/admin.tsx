import {AdminSaaS} from "@/components/atelier/saas-gestion";
import { BoutonEnrolement, CarteEnrolement } from "@/components/admin/enrolement";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  Activity, ArrowLeft, Globe2, LifeBuoy, BookOpen, Coins, Cpu, LayoutDashboard, Menu, RefreshCw, ScanLine, ScrollText, Settings, Users, Wallet, X, type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LogoMark } from "@/components/Logo";
import { adminStats, estAdmin } from "@/lib/admin.functions";
import { VueEnsemble, SectionIA, SectionCredits, SectionPays, Donut, type Stats } from "@/components/admin/stats";
import { Clients, Commandes, Numerisations, AppelsIA, Journal } from "@/components/admin/listes";
import { Bibliotheque } from "@/components/admin/bibliotheque";
import { Reglages } from "@/components/admin/reglages";
import { TenuesAdmin } from "@/components/admin/tenues";
import { AteliersAdmin } from "@/components/admin/ateliers";
import { SupportAdmin } from "@/components/admin/support";
import { Carte, Chargement, Kpi, fcfa, nb, pct } from "@/components/admin/ui";
import { ATraiter, PilotageAteliers } from "@/components/admin/pilotage";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administration · BrodIA" }] }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth", search: { mode: "login" } });
  },
  component: Admin,
});

const SECTIONS: { k: string; label: string; icon: LucideIcon; periode?: boolean }[] = [
  { k: "vue", label: "Vue d'ensemble", icon: LayoutDashboard, periode: true },
  { k: "pilotage", label: "Pilotage ateliers", icon: Activity, periode: true },
  { k: "argent", label: "Revenus et paiements", icon: Wallet, periode: true },
  { k: "clients", label: "Utilisateurs", icon: Users },
  { k: "ateliers", label: "Ateliers", icon: Users },
  { k: "saas", label: "Abonnements SaaS", icon: Wallet },
  { k: "tenues", label: "Modèles de couture", icon: BookOpen },
  { k: "pays", label: "Pays", icon: Globe2, periode: true },
  { k: "bibliotheque", label: "Bibliothèque", icon: BookOpen },
  { k: "numerisations", label: "Numérisations", icon: ScanLine, periode: true },
  { k: "ia", label: "IA et coûts", icon: Cpu, periode: true },
  { k: "credits", label: "Crédits", icon: Coins, periode: true },
  { k: "support", label: "Support client", icon: LifeBuoy },
  { k: "reglages", label: "Tarifs et réglages", icon: Settings },
  { k: "journal", label: "Journal", icon: ScrollText },
];
const PERIODES = [{ j: 1, l: "Jour" }, { j: 7, l: "7 j" }, { j: 30, l: "30 j" }, { j: 90, l: "90 j" }, { j: 365, l: "1 an" }];

function Admin() {
  const { data: a, isLoading } = useQuery({ queryKey: ["admin"], queryFn: () => estAdmin() });
  const [k, setK] = useState(() => { try { return new URLSearchParams(window.location.search).get("section") || "vue"; } catch { return "vue"; } });
  const [jours, setJours] = useState(30);
  const [menu, setMenu] = useState(false);
  const qc = useQueryClient();
  const stats = useQuery({
    queryKey: ["admin-stats", jours], enabled: !!a?.admin,
    queryFn: async () => JSON.parse(await adminStats({ data: { jours } })) as Stats,
    refetchInterval: 60_000,
  });
  if (isLoading) return <div className="p-6"><Chargement /></div>;
  if (!a?.admin) return <p className="py-24 text-center text-muted-foreground">Accès réservé à l'administrateur. <Link to="/catalogue" className="text-primary">Retour</Link></p>;
  const sec = SECTIONS.find((s) => s.k === k)!;

  const Nav = ({ onPick }: { onPick?: () => void }) => (
    <nav className="space-y-1">
      {SECTIONS.map((s) => (
        <button key={s.k} onClick={() => { setK(s.k); onPick?.(); }}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${k === s.k ? "bg-primary text-primary-foreground shadow-[0_8px_24px_-10px_var(--gold)]" : "text-muted-foreground hover:bg-white/5 hover:text-foreground"}`}>
          <s.icon className="h-[18px] w-[18px]" />{s.label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      {/* Barre latérale (ordinateur) */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-white/8 bg-[oklch(0.11_0.012_45)] p-4 lg:flex">
        <div className="flex items-center gap-2.5 px-2 pb-6 pt-2"><LogoMark /><div><p className="font-display text-lg font-bold leading-none">Brod<span className="gold-text">IA</span></p><p className="text-[11px] text-muted-foreground">Administration</p></div></div>
        <Nav />
        <Link to="/catalogue" className="mt-auto flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-muted-foreground hover:bg-white/5"><ArrowLeft className="h-4 w-4" />Retour à l'app</Link>
      </aside>

      {/* Menu (téléphone) */}
      {menu && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden" onClick={() => setMenu(false)}>
          <div className="h-full w-72 bg-background p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between"><div className="flex items-center gap-2"><LogoMark /><span className="font-display font-bold">Administration</span></div><button onClick={() => setMenu(false)}><X className="h-5 w-5" /></button></div>
            <Nav onPick={() => setMenu(false)} />
            <Link to="/catalogue" className="mt-6 flex items-center gap-2 px-3 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />Retour à l'app</Link>
          </div>
        </div>
      )}

      <main className="min-w-0 px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pt-7">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={() => setMenu(true)} className="rounded-xl border border-white/10 p-2 lg:hidden" aria-label="Menu"><Menu className="h-5 w-5" /></button>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">Administration</p>
              <h1 className="font-display text-2xl font-bold sm:text-3xl">{sec.label}</h1>
            </div>
          </div>
          <BoutonEnrolement/>
          {sec.periode && (
            <div className="flex items-center gap-2">
              <div className="flex rounded-xl bg-secondary p-1">
                {PERIODES.map((p) => (
                  <button key={p.j} onClick={() => setJours(p.j)} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition sm:px-3 ${jours === p.j ? "bg-background text-foreground shadow" : "text-muted-foreground"}`}>{p.l}</button>
                ))}
              </div>
              <button onClick={() => { void stats.refetch(); void qc.invalidateQueries({ queryKey: ["admin-pilotage"] }); }} className="rounded-xl border border-white/10 p-2" aria-label="Actualiser"><RefreshCw className={`h-4 w-4 ${stats.isFetching ? "animate-spin" : ""}`} /></button>
            </div>
          )}
        </header>
        {k===SECTIONS[0]!.k&&<div className="mb-5"><CarteEnrolement/></div>}

        <AvecStats besoin={!!sec.periode && k !== "pilotage"} stats={stats.data} erreur={!!stats.error}>
          {(s) => (<>
            {k === "vue" && s && <div className="space-y-4"><ATraiter jours={jours} aller={setK} /><VueEnsemble s={s} /></div>}
            {k === "argent" && s && <Argent s={s} />}
            {k === "numerisations" && s && <NumerisationsStats s={s} />}
            {k === "ia" && s && <div className="space-y-4"><SectionIA s={s} /><AppelsIA /></div>}
            {k === "credits" && s && <SectionCredits s={s} />}
            {k === "pays" && s && <SectionPays s={s} />}
          </>)}
        </AvecStats>
        {k === "pilotage" && <PilotageAteliers jours={jours} aller={setK} />}
        {k === "clients" && <Clients />}
        {k === "ateliers" && <AteliersAdmin />}
        {k === "saas" && <AdminSaaS />}
        {k === "tenues" && <TenuesAdmin />}
        {k === "bibliotheque" && <Bibliotheque />}
        {k === "support" && <SupportAdmin />}
        {k === "reglages" && <Reglages />}
        {k === "journal" && <Journal />}
      </main>
    </div>
  );
}

function AvecStats({ besoin, stats, erreur, children }: { besoin: boolean; stats: Stats | undefined; erreur: boolean; children: (s?: Stats) => ReactNode }) {
  if (!besoin) return null;
  if (erreur) return <p className="rounded-2xl bg-rose-500/10 p-4 text-sm text-rose-300">Statistiques indisponibles pour le moment. Réessayez dans un instant.</p>;
  if (!stats) return <Chargement h="h-96" />;
  return <>{children(stats)}</>;
}

function Argent({ s }: { s: Stats }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi accent icon={Wallet} label="Encaissé" valeur={fcfa(s.argent.revenus)} v={s.argent.revenus} prec={s.argent.revenus_prec} sous={`Depuis le lancement : ${fcfa(s.argent.revenus_total)}`} />
        <Kpi icon={Coins} label="Paiements réussis" valeur={nb(s.argent.ventes)} v={s.argent.ventes} prec={s.argent.ventes_prec} sous={`${pct(s.commandes.payees, s.commandes.creees)} % des commandes aboutissent`} />
        <Kpi icon={Users} label="Clients payants" valeur={nb(s.argent.payeurs)} sous={`dont ${s.argent_plus.nouveaux_payeurs} nouveau(x) · ${s.argent.clients_fideles} fidèle(s)`} />
        <Kpi icon={Cpu} label="Marge après IA" valeur={fcfa(s.argent.revenus - s.ia.cout_xof)} sous={`Coût IA : ${fcfa(s.ia.cout_xof)}`} />
      </div>
      <p className="rounded-2xl bg-white/[0.03] p-3 text-sm text-muted-foreground">Rachats : <b className="text-foreground">{fcfa(s.argent_plus.revenus_rachats)}</b> ({pct(s.argent_plus.revenus_rachats, s.argent.revenus)} % du CA de la période) viennent de clients qui avaient déjà payé. Plus ce chiffre monte, plus l'app est indispensable aux ateliers.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        <Carte titre="Revenus par pack" className="lg:col-span-1">
          <Donut data={s.packs.map((p) => ({ nom: `${p.nom} (${p.ventes})`, v: p.revenus }))} centre={fcfa(s.argent.revenus)} sousCentre="sur la période" format={fcfa} />
        </Carte>
        <div className="lg:col-span-2"><Commandes /></div>
      </div>
    </div>
  );
}

function NumerisationsStats({ s }: { s: Stats }) {
  const n = s.numerisations;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi accent icon={ScanLine} label="Réussies" valeur={nb(n.reussies)} v={n.lancees} prec={n.lancees_prec} sous={`Total depuis le lancement : ${nb(n.total_reussies)}`} />
        <Kpi icon={Cpu} label="Taux de réussite" valeur={`${pct(n.reussies, n.lancees)} %`} sous={`${n.lancees} lancée(s)`} />
        <Kpi icon={Coins} label="Remboursées" valeur={nb(n.remboursees)} sous={`${n.abandonnees} abandonnée(s) en cours de route`} />
        <Kpi icon={Users} label="Utilisateurs" valeur={nb(n.utilisateurs)} sous={`${nb(n.points_moyens)} points en moyenne`} />
      </div>
      <Numerisations />
    </div>
  );
}
