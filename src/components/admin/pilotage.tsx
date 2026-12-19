import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, BadgeCheck, CalendarClock, ClipboardList, Clock, FlaskConical, LifeBuoy, MapPinned, PackageCheck, ScanLine, Store, Timer, Users, Wallet, XCircle } from "lucide-react";
import { toast } from "sonner";
import { adminAtelierTest, adminPilotage } from "@/lib/admin.functions";
import { BoutonCsv, Barre, Carte, Chargement, Kpi, Ligne, Pastille, Vide, dateCourte, exportCsv, fcfa, ilYa, nb, pct, tooltipStyle } from "./ui";

type Periode = { creees: number; confirmees: number; valeur: number; livrees: number; annulees: number; delai_jours: number | null; ponctualite: number | null; via_brodia: number; nouveaux_ateliers: number; nouveaux_clients: number };
type Sante = { id: string; nom: string; slug: string; ville: string | null; region: string | null; test: boolean; cree_le: string; derniere_activite: string | null; clients: number; clients_app: number; commandes_periode: number; en_cours: number; en_retard: number; sans_reponse: number; modules: Record<"mesures" | "finances" | "messagerie" | "catalogue" | "localisation" | "equipe", boolean>; risque: "ok" | "jamais_actif" | "inactif" | "sans_reponse" | "retard" };
export type Pilotage = {
  actuelle: Periode; precedente: Periode;
  serie: { jour: string; creees: number; livrees: number }[];
  etat: { recue: number; cours: number; terminee: number; retard: number };
  motifs: { motif: string; n: number }[];
  regions: { code: string; nom: string; ateliers: number; commandes: number; valeur: number }[];
  activation: { crees: number; profil_complet: number; premier_client: number; premiere_commande: number; premiere_livraison: number; jours_premiere_commande: number | null };
  sante: Sante[];
  a_traiter: { annuaire: { id: string; nom: string; ville: string | null; region: string | null }[]; tickets: number; tickets_non_lus: number; numerisations_erreur: number; numerisations_bloquees: number; commandes_sans_reponse: number; commandes_retard: number };
};

const REGIONS = [["NE-8", "Niamey"], ["NE-1", "Agadez"], ["NE-2", "Diffa"], ["NE-3", "Dosso"], ["NE-4", "Maradi"], ["NE-5", "Tahoua"], ["NE-6", "Tillabéri"], ["NE-7", "Zinder"]] as const;
const RISQUE: Record<Sante["risque"], { l: string; ton: "ok" | "attente" | "ko" | "neutre" }> = {
  ok: { l: "Actif", ton: "ok" }, retard: { l: "Commandes en retard", ton: "attente" }, sans_reponse: { l: "Demandes sans réponse", ton: "ko" }, inactif: { l: "Inactif 14 j", ton: "ko" }, jamais_actif: { l: "Jamais actif", ton: "ko" },
};
const MODULES: [keyof Sante["modules"], string][] = [["mesures", "Mesures"], ["catalogue", "Catalogue"], ["messagerie", "Messages"], ["finances", "Finances"], ["localisation", "Carte"], ["equipe", "Équipe"]];
const nomRegion = (c: string | null) => REGIONS.find((r) => r[0] === c)?.[1] ?? "Sans région";

/** Requête partagée : la vue d'ensemble et la page Pilotage utilisent les mêmes données. */
export function usePilotage(jours: number, region: string | null, tests: boolean) {
  return useQuery({ queryKey: ["admin-pilotage", jours, region, tests], queryFn: async () => JSON.parse(await adminPilotage({ data: { jours, region, tests } })) as Pilotage, refetchInterval: 60_000 });
}

/** Ce qui demande une action de l'administrateur, avec un raccourci vers la bonne section. */
export function ATraiter({ jours, aller }: { jours: number; aller: (section: string) => void }) {
  const q = usePilotage(jours, null, false);
  if (!q.data) return null;
  const t = q.data.a_traiter;
  const items: { n: number; label: string; sous: string; icon: typeof LifeBuoy; section: string; ton: "ko" | "attente" }[] = [
    { n: t.annuaire.length, label: "atelier(s) à vérifier", sous: "Demandent à paraître dans l'annuaire", icon: BadgeCheck, section: "saas", ton: "attente" },
    { n: t.tickets, label: "ticket(s) de support ouvert(s)", sous: t.tickets_non_lus ? `${t.tickets_non_lus} non lu(s)` : "Tous lus", icon: LifeBuoy, section: "support", ton: t.tickets_non_lus ? "ko" : "attente" },
    { n: t.commandes_sans_reponse, label: "demande(s) sans réponse", sous: "Commandes clients en attente depuis plus de 48 h", icon: Clock, section: "pilotage", ton: "ko" },
    { n: t.commandes_retard, label: "commande(s) en retard", sous: "Date de livraison promise dépassée", icon: CalendarClock, section: "pilotage", ton: "attente" },
    { n: t.numerisations_bloquees, label: "numérisation(s) bloquée(s)", sous: "En analyse depuis plus d'une heure", icon: ScanLine, section: "numerisations", ton: "ko" },
    { n: t.numerisations_erreur, label: "numérisation(s) en erreur", sous: "Sur la période", icon: XCircle, section: "numerisations", ton: "attente" },
  ];
  const actifs = items.filter((i) => i.n > 0);
  return (
    <Carte titre={<span className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-primary" />À traiter</span>}>
      {actifs.length === 0 ? <p className="py-2 text-sm text-muted-foreground">Rien en attente. Tout est à jour.</p> : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {actifs.map((i) => (
            <button key={i.label} onClick={() => aller(i.section)} className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/8 bg-white/[.03] p-3 text-left transition hover:border-primary/40">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${i.ton === "ko" ? "bg-rose-500/15 text-rose-300" : "bg-amber-400/15 text-amber-300"}`}><i.icon className="h-5 w-5" /></span>
              <span className="min-w-0"><b className="block text-lg leading-tight">{nb(i.n)} <span className="text-sm font-semibold">{i.label}</span></b><span className="block truncate text-xs text-muted-foreground">{i.sous}</span></span>
            </button>
          ))}
        </div>
      )}
    </Carte>
  );
}

/** Page « Pilotage ateliers » : activation, santé, commandes de couture et régions. */
export function PilotageAteliers({ jours, aller }: { jours: number; aller: (section: string) => void }) {
  const [region, setRegion] = useState<string | null>(null), [tests, setTests] = useState(false), qc = useQueryClient();
  const q = usePilotage(jours, region, tests);
  if (q.isLoading) return <Chargement />;
  if (!q.data) return <Vide texte="Pilotage indisponible pour le moment." />;
  const p = q.data, a = p.actuelle, b = p.precedente, act = p.activation;
  const panier = a.confirmees ? a.valeur / a.confirmees : 0, panierPrec = b.confirmees ? b.valeur / b.confirmees : 0;
  const etapes = [["Ateliers créés", act.crees], ["Profil complet", act.profil_complet], ["Premier client", act.premier_client], ["Première commande", act.premiere_commande], ["Première livraison", act.premiere_livraison]] as const;
  const maxReg = Math.max(1, ...p.regions.map((r) => r.commandes));

  async function basculerTest(s: Sante) {
    try { await adminAtelierTest({ data: { atelier: s.id, test: !s.test } }); toast.success(s.test ? "Atelier compté dans les statistiques" : "Atelier marqué comme test"); await qc.invalidateQueries({ queryKey: ["admin-pilotage"] }); }
    catch { toast.error("Modification impossible"); }
  }
  function csv() {
    exportCsv(`BrodIA-sante-ateliers-${jours}j`, p.sante.map((s) => ({
      Atelier: s.nom, Ville: s.ville ?? "", Région: nomRegion(s.region), Test: s.test ? "oui" : "non", "Créé le": s.cree_le.slice(0, 10), "Dernière activité": s.derniere_activite?.slice(0, 10) ?? "",
      Clients: s.clients, "Clients sur l'app": s.clients_app, "Commandes période": s.commandes_periode, "En cours": s.en_cours, "En retard": s.en_retard, "Sans réponse 48 h": s.sans_reponse,
      Modules: MODULES.filter(([k]) => s.modules[k]).map(([, l]) => l).join(", "), Signal: RISQUE[s.risque].l,
    })));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select value={region ?? ""} onChange={(e) => setRegion(e.target.value || null)} className="rounded-xl border border-white/10 bg-secondary px-3 py-2 text-sm font-semibold">
          <option value="">Toutes les régions</option>
          {REGIONS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        <button onClick={() => setTests((t) => !t)} aria-pressed={tests} className={`chip text-xs ${tests ? "!border-primary !bg-primary !text-primary-foreground" : ""}`}><FlaskConical className="h-3.5 w-3.5" />{tests ? "Comptes de test inclus" : "Comptes de test exclus"}</button>
        {q.isFetching && <span className="text-xs text-muted-foreground">Actualisation…</span>}
      </div>

      <ATraiter jours={jours} aller={aller} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={ClipboardList} label="Commandes de couture" valeur={nb(a.creees)} sous={`${nb(a.confirmees)} confirmée(s) · ${nb(a.via_brodia)} via BrodIA`} v={a.creees} prec={b.creees} accent />
        <Kpi icon={Wallet} label="Valeur confirmée" valeur={fcfa(a.valeur)} sous={`Panier moyen ${fcfa(panier)} · déclaré par les ateliers`} v={a.valeur} prec={b.valeur} />
        <Kpi icon={PackageCheck} label="Livrées" valeur={nb(a.livrees)} sous={a.delai_jours != null ? `Délai moyen ${String(a.delai_jours).replace(".", ",")} j` : "Délai : pas encore mesurable"} v={a.livrees} prec={b.livrees} />
        <Kpi icon={Timer} label="Ponctualité" valeur={a.ponctualite != null ? `${a.ponctualite} %` : "–"} sous="Livrées à la date promise ou avant" v={a.ponctualite ?? 0} prec={b.ponctualite ?? 0} />
        <Kpi icon={Store} label="Nouveaux ateliers" valeur={nb(a.nouveaux_ateliers)} v={a.nouveaux_ateliers} prec={b.nouveaux_ateliers} />
        <Kpi icon={Users} label="Nouveaux clients" valeur={nb(a.nouveaux_clients)} sous="Fiches créées dans les ateliers" v={a.nouveaux_clients} prec={b.nouveaux_clients} />
        <Kpi icon={XCircle} label="Annulées" valeur={nb(a.annulees)} sous={`${pct(a.annulees, a.creees)} % des commandes`} v={a.annulees} prec={b.annulees} inverse />
        <Kpi icon={Wallet} label="Panier moyen" valeur={fcfa(panier)} v={panier} prec={panierPrec} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Carte titre="Commandes créées et livrées" className="xl:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={p.serie} margin={{ left: -18, right: 6, top: 6 }}>
                <CartesianGrid stroke="oklch(1 0 0 / 0.06)" vertical={false} />
                <XAxis dataKey="jour" tickFormatter={(d: string) => dateCourte(d)} tick={{ fontSize: 11, fill: "#9a96ad" }} minTickGap={24} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#9a96ad" }} />
                <Tooltip {...tooltipStyle} labelFormatter={(d) => dateCourte(String(d))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="creees" name="Créées" stroke="#e8b14c" fill="#e8b14c" fillOpacity={0.18} strokeWidth={2} />
                <Area type="monotone" dataKey="livrees" name="Livrées" stroke="#34d399" fill="#34d399" fillOpacity={0.14} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Carte>
        <Carte titre="Commandes en cours (maintenant)">
          <Ligne k="Reçues" v={nb(p.etat.recue)} />
          <Ligne k="En confection" v={nb(p.etat.cours)} />
          <Ligne k="Terminées, à livrer" v={nb(p.etat.terminee)} />
          <Ligne k={<span className="text-rose-300">En retard</span>} v={<b className="text-rose-300">{nb(p.etat.retard)}</b>} />
          <p className="mt-4 text-xs font-semibold text-muted-foreground">Motifs d'annulation</p>
          {p.motifs.length ? p.motifs.map((m) => <Ligne key={m.motif} k={<span className="line-clamp-1">{m.motif}</span>} v={nb(m.n)} />) : <p className="text-xs text-muted-foreground">Aucune annulation sur la période.</p>}
        </Carte>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Carte titre="Activation des ateliers">
          <div className="space-y-3">
            {etapes.map(([l, n], i) => (
              <div key={l}>
                <div className="mb-1 flex justify-between text-sm"><span>{i + 1}. {l}</span><span><b>{nb(n)}</b> <span className="text-xs text-muted-foreground">{pct(n, act.crees)} %</span></span></div>
                <div className="h-2.5 rounded-full bg-white/[.06]"><div className="h-2.5 rounded-full bg-primary transition-all" style={{ width: `${Math.max(act.crees ? (n / act.crees) * 100 : 0, n ? 3 : 0)}%`, opacity: 1 - i * 0.12 }} /></div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Profil complet = logo, position sur la carte et horaires. Délai médian jusqu'à la première commande : <b className="text-foreground">{act.jours_premiere_commande != null ? `${String(act.jours_premiere_commande).replace(".", ",")} j` : "–"}</b>.</p>
        </Carte>
        <Carte titre={<span className="flex items-center gap-2"><MapPinned className="h-5 w-5 text-primary" />Par région</span>}>
          {p.regions.map((r) => <Barre key={r.code} label={<span>{r.nom} <span className="text-xs text-muted-foreground">· {nb(r.ateliers)} atelier(s)</span></span>} valeur={r.commandes} max={maxReg} droite={<span>{nb(r.commandes)} cmd · {fcfa(r.valeur)}</span>} />)}
          <p className="mt-2 text-xs text-muted-foreground">Commandes créées sur la période. Les ateliers sans région n'apparaissent pas ici.</p>
        </Carte>
      </div>

      <Carte titre="Santé des ateliers" action={<BoutonCsv onClick={csv} />}>
        {!p.sante.length ? <Vide texte={tests ? "Aucun atelier." : "Aucun atelier hors comptes de test. Activez « Comptes de test inclus » pour les voir."} /> : (
          <div className="space-y-2">
            {p.sante.map((s) => (
              <div key={s.id} className={`rounded-2xl border p-3 ${s.risque === "ok" ? "border-white/8 bg-white/[.02]" : "border-rose-400/25 bg-rose-500/[.04]"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">{s.nom}{s.test && <Pastille ton="neutre">Test</Pastille>}<Pastille ton={RISQUE[s.risque].ton}>{RISQUE[s.risque].l}</Pastille></p>
                    <p className="text-xs text-muted-foreground">{[...new Set([s.ville, nomRegion(s.region)].filter(Boolean))].join(" · ")} · créé le {dateCourte(s.cree_le)} · dernière activité {s.derniere_activite ? ilYa(s.derniere_activite) : "jamais"}</p>
                  </div>
                  <button onClick={() => void basculerTest(s)} className="text-xs text-muted-foreground underline-offset-2 hover:underline">{s.test ? "Compter dans les stats" : "Marquer comme test"}</button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                  {([["Clients", s.clients], ["Sur l'app", s.clients_app], ["Cmd période", s.commandes_periode], ["En cours", s.en_cours], ["En retard", s.en_retard], ["Sans réponse", s.sans_reponse]] as const).map(([l, n]) => (
                    <div key={l} className="rounded-xl bg-white/[.03] py-1.5"><p className={`font-bold ${(l === "En retard" || l === "Sans réponse") && n > 0 ? "text-rose-300" : ""}`}>{nb(n)}</p><p className="text-[10px] text-muted-foreground">{l}</p></div>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {MODULES.map(([k, l]) => <span key={k} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.modules[k] ? "bg-primary/15 text-primary" : "bg-white/[.04] text-muted-foreground line-through"}`}>{l}</span>)}
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Les ateliers à risque apparaissent en premier : jamais actifs, inactifs depuis 14 jours, demandes sans réponse depuis 48 h ou commandes en retard. Les modules barrés n'ont jamais été utilisés.</p>
      </Carte>
    </div>
  );
}
