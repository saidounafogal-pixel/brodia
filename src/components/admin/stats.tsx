import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Coins, Cpu, Gem, Repeat, ScanLine, ShoppingBag, TrendingUp, UserCheck, UserPlus, Users, Wallet } from "lucide-react";
import { Barre, Carte, COULEURS, Evolution, Kpi, Ligne, Pastille, fcfa, nb, pct, tooltipStyle } from "./ui";

export type Stats = {
  periode: number;
  argent: { revenus: number; revenus_prec: number; revenus_total: number; ventes: number; ventes_prec: number; ventes_total: number; payeurs: number; payeurs_total: number; clients_fideles: number; revenus_jour: number };
  commandes: { en_attente: number; echouees: number; a_verifier: number; creees: number; payees: number };
  utilisateurs: { total: number; nouveaux: number; nouveaux_prec: number; nouveaux_jour: number; actifs_jour: number; actifs_7j: number; actifs_30j: number; actifs_periode: number; avec_whatsapp: number; suspendus: number; via_google: number; sans_credit: number };
  numerisations: { lancees: number; lancees_prec: number; reussies: number; remboursees: number; abandonnees: number; total_reussies: number; points_moyens: number; utilisateurs: number };
  catalogue: { modeles: number; publies: number; vedettes: number; achats: number; achats_prec: number; achats_total: number; credits_depenses: number; acheteurs: number };
  ia: { appels: number; echecs: number; jetons_entree: number; jetons_sortie: number; cout_usd: number; cout_xof: number; duree_moy_ms: number; broderies: number; par_modele: { modele: string; appels: number }[]; prix: { entree: number; sortie: number; taux: number } };
  credits: { en_circulation: number; emis: number; consommes: number; par_motif: { motif: string; total: number; operations: number }[] };
  series: { jour: string; revenus: number; inscrits: number; actifs: number; numerisations: number; achats: number; cout_ia_xof: number }[];
  packs: { code: string; nom: string; ventes: number; revenus: number }[];
  top_modeles: { id: string; titre: string; ventes: number; credits: number; apercu: string | null }[];
  pays: { pays: string; n: number }[];
  alertes: { webhooks_a_revoir: number; appels_ia_echoues_24h: number; commandes_a_verifier: number };
};

const axe = { stroke: "oklch(0.72 0.03 270)", fontSize: 11, tickLine: false, axisLine: false } as const;
const jourCourt = (j: string) => new Date(j).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
const MOTIFS: Record<string, string> = { bienvenue: "Bienvenue", numerisation: "Numérisations", remboursement: "Remboursements", achat_catalogue: "Achats catalogue", achat_pack: "Recharges payées", geste_admin: "Gestes admin" };
const PAYS: Record<string, string> = { NE: "Niger", BF: "Burkina Faso", BJ: "Bénin", CI: "Côte d'Ivoire", ML: "Mali", SN: "Sénégal", TG: "Togo", TD: "Tchad", CM: "Cameroun" };

export function Alertes({ s }: { s: Stats }) {
  const a = [
    s.alertes.commandes_a_verifier && `${s.alertes.commandes_a_verifier} commande(s) au montant non conforme à vérifier`,
    s.commandes.en_attente && `${s.commandes.en_attente} paiement(s) en attente`,
    s.alertes.webhooks_a_revoir && `${s.alertes.webhooks_a_revoir} notification(s) de paiement à revoir`,
    s.alertes.appels_ia_echoues_24h && `${s.alertes.appels_ia_echoues_24h} appel(s) IA en échec ces 24 h`,
    s.ia.prix.entree === 0 && "Prix de l'API non renseigné : coût IA inconnu",
  ].filter(Boolean) as string[];
  if (!a.length) return null;
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-amber-300"><AlertTriangle className="h-4 w-4" />À traiter</p>
      <ul className="mt-2 space-y-1 text-sm">{a.map((t) => <li key={t}>• {t}</li>)}</ul>
    </div>
  );
}

export function VueEnsemble({ s }: { s: Stats }) {
  const marge = s.argent.revenus - s.ia.cout_xof;
  const conv = pct(s.argent.payeurs_total, s.utilisateurs.total);
  const succes = pct(s.numerisations.reussies, s.numerisations.lancees);
  return (
    <div className="space-y-4">
      <Alertes s={s} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi accent icon={Wallet} label="Chiffre d'affaires" valeur={fcfa(s.argent.revenus)} v={s.argent.revenus} prec={s.argent.revenus_prec} sous={<>Aujourd'hui : {fcfa(s.argent.revenus_jour)}</>} />
        <Kpi icon={TrendingUp} label="Marge après IA" valeur={fcfa(marge)} sous={<>Coût IA : {fcfa(s.ia.cout_xof)} · {s.argent.revenus ? pct(marge, s.argent.revenus) : 0} %</>} />
        <Kpi icon={UserPlus} label="Nouveaux inscrits" valeur={nb(s.utilisateurs.nouveaux)} v={s.utilisateurs.nouveaux} prec={s.utilisateurs.nouveaux_prec} sous={<>Aujourd'hui : {s.utilisateurs.nouveaux_jour} · Total : {nb(s.utilisateurs.total)}</>} />
        <Kpi icon={UserCheck} label="Actifs aujourd'hui" valeur={nb(s.utilisateurs.actifs_jour)} sous={<>7 j : {s.utilisateurs.actifs_7j} · 30 j : {s.utilisateurs.actifs_30j}</>} />
        <Kpi icon={ScanLine} label="Numérisations" valeur={nb(s.numerisations.reussies)} v={s.numerisations.lancees} prec={s.numerisations.lancees_prec} sous={<>Réussite : {succes} % · {s.numerisations.remboursees} remboursée(s)</>} />
        <Kpi icon={ShoppingBag} label="Modèles vendus" valeur={nb(s.catalogue.achats)} v={s.catalogue.achats} prec={s.catalogue.achats_prec} sous={<>{s.catalogue.acheteurs} acheteur(s) · {s.catalogue.credits_depenses} crédits</>} />
        <Kpi icon={Repeat} label="Conversion payante" valeur={`${conv} %`} sous={<>{s.argent.payeurs_total} payeur(s) · {s.argent.clients_fideles} fidèle(s)</>} />
        <Kpi icon={Gem} label="Panier moyen" valeur={fcfa(s.argent.ventes ? s.argent.revenus / s.argent.ventes : 0)} sous={<>ARPU : {fcfa(s.utilisateurs.total ? s.argent.revenus_total / s.utilisateurs.total : 0)} / inscrit</>} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Carte titre="Chiffre d'affaires et coût IA" className="lg:col-span-2" action={<Evolution v={s.argent.revenus} prec={s.argent.revenus_prec} />}>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={s.series} margin={{ left: -10, right: 4, top: 6 }}>
                <defs>
                  <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e8b14c" stopOpacity={0.5} /><stop offset="1" stopColor="#e8b14c" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                <XAxis dataKey="jour" tickFormatter={jourCourt} {...axe} minTickGap={24} />
                <YAxis {...axe} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                <Tooltip {...tooltipStyle} labelFormatter={(l) => jourCourt(String(l))} formatter={(v, n) => [fcfa(Number(v)), n === "revenus" ? "Revenus" : "Coût IA"]} />
                <Area type="monotone" dataKey="revenus" stroke="#e8b14c" strokeWidth={2.5} fill="url(#gr)" />
                <Area type="monotone" dataKey="cout_ia_xof" stroke="#f472b6" strokeWidth={1.5} fill="transparent" strokeDasharray="4 4" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Carte>
        <Carte titre="Ventes par pack">
          <Donut data={s.packs.map((p) => ({ nom: p.nom, v: p.revenus }))} centre={fcfa(s.argent.revenus)} sousCentre="sur la période" format={fcfa} />
        </Carte>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Carte titre="Utilisateurs : inscrits et actifs par jour" className="lg:col-span-2">
          <div className="h-60">
            <ResponsiveContainer>
              <LineChart data={s.series} margin={{ left: -20, right: 4, top: 6 }}>
                <CartesianGrid stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                <XAxis dataKey="jour" tickFormatter={jourCourt} {...axe} minTickGap={24} />
                <YAxis {...axe} allowDecimals={false} />
                <Tooltip {...tooltipStyle} labelFormatter={(l) => jourCourt(String(l))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" name="Actifs" dataKey="actifs" stroke="#38bdf8" strokeWidth={2.5} dot={false} />
                <Line type="monotone" name="Inscrits" dataKey="inscrits" stroke="#8b7cf6" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Carte>
        <Carte titre="Utilisateurs">
          <Ligne k="Total inscrits" v={nb(s.utilisateurs.total)} />
          <Ligne k="Actifs sur la période" v={`${nb(s.utilisateurs.actifs_periode)} (${pct(s.utilisateurs.actifs_periode, s.utilisateurs.total)} %)`} />
          <Ligne k="Rétention (actifs 30 j / inscrits)" v={`${pct(s.utilisateurs.actifs_30j, s.utilisateurs.total)} %`} />
          <Ligne k="Avec WhatsApp" v={`${pct(s.utilisateurs.avec_whatsapp, s.utilisateurs.total)} %`} />
          <Ligne k="Inscrits via Google" v={nb(s.utilisateurs.via_google)} />
          <Ligne k="Sans crédit restant" v={nb(s.utilisateurs.sans_credit)} />
          <Ligne k="Comptes suspendus" v={nb(s.utilisateurs.suspendus)} />
        </Carte>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Carte titre="Activité par jour" className="lg:col-span-2">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={s.series} margin={{ left: -20, right: 4, top: 6 }}>
                <CartesianGrid stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                <XAxis dataKey="jour" tickFormatter={jourCourt} {...axe} minTickGap={24} />
                <YAxis {...axe} allowDecimals={false} />
                <Tooltip {...tooltipStyle} labelFormatter={(l) => jourCourt(String(l))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar name="Numérisations" dataKey="numerisations" fill="#8b7cf6" radius={[6, 6, 0, 0]} />
                <Bar name="Achats catalogue" dataKey="achats" fill="#e8b14c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Carte>
        <Carte titre="Modèles les plus vendus">
          {s.top_modeles.length ? s.top_modeles.map((m) => <Barre key={m.id} label={m.titre} valeur={m.ventes} max={s.top_modeles[0]!.ventes} droite={`${m.ventes} vente(s)`} />)
            : <p className="py-6 text-center text-sm text-muted-foreground">Aucune vente sur la période.</p>}
        </Carte>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Carte titre="Pays des utilisateurs">
          {s.pays.map((p) => <Barre key={p.pays} label={PAYS[p.pays] ?? p.pays} valeur={p.n} max={s.pays[0]?.n ?? 1} droite={`${p.n} · ${pct(p.n, s.utilisateurs.total)} %`} />)}
        </Carte>
        <Carte titre="Crédits">
          <Ligne k="En circulation (non utilisés)" v={nb(s.credits.en_circulation)} />
          <Ligne k="Émis sur la période" v={`+${nb(s.credits.emis)}`} />
          <Ligne k="Consommés sur la période" v={`−${nb(s.credits.consommes)}`} />
          <Ligne k="Taux d'utilisation" v={`${pct(s.credits.consommes, s.credits.emis)} %`} />
        </Carte>
        <Carte titre="Paiements">
          <Ligne k="Commandes créées" v={nb(s.commandes.creees)} />
          <Ligne k="Payées" v={<>{nb(s.commandes.payees)} <span className="text-muted-foreground">({pct(s.commandes.payees, s.commandes.creees)} %)</span></>} />
          <Ligne k="Échouées / annulées" v={nb(s.commandes.echouees)} />
          <Ligne k="En attente" v={s.commandes.en_attente ? <Pastille ton="attente">{s.commandes.en_attente}</Pastille> : "0"} />
          <Ligne k="CA total depuis le lancement" v={fcfa(s.argent.revenus_total)} />
        </Carte>
      </div>
    </div>
  );
}

export function Donut({ data, centre, sousCentre, format = nb }: { data: { nom: string; v: number }[]; centre: string; sousCentre?: string; format?: (n: number) => string }) {
  const total = data.reduce((a, b) => a + b.v, 0);
  const d = total ? data : [{ nom: "Aucune donnée", v: 1 }];
  return (
    <div>
      <div className="relative h-48">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={d} dataKey="v" nameKey="nom" innerRadius="66%" outerRadius="92%" paddingAngle={total ? 3 : 0} stroke="none">
              {d.map((_, i) => <Cell key={i} fill={total ? COULEURS[i % COULEURS.length]! : "oklch(1 0 0 / 0.08)"} />)}
            </Pie>
            {total > 0 && <Tooltip {...tooltipStyle} formatter={(v) => format(Number(v))} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div><p className="font-display text-lg font-bold leading-tight">{centre}</p>{sousCentre && <p className="text-[11px] text-muted-foreground">{sousCentre}</p>}</div>
        </div>
      </div>
      <ul className="mt-2 space-y-1.5 text-sm">
        {data.map((x, i) => (
          <li key={x.nom} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COULEURS[i % COULEURS.length] }} />{x.nom}</span>
            <span className="font-semibold">{format(x.v)} <span className="text-xs text-muted-foreground">{pct(x.v, total)} %</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SectionIA({ s }: { s: Stats }) {
  const parBroderie = s.ia.broderies ? s.ia.cout_xof / s.ia.broderies : 0;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi accent icon={Coins} label="Coût IA" valeur={fcfa(s.ia.cout_xof)} sous={`${s.ia.cout_usd.toFixed(2)} $ sur la période`} />
        <Kpi icon={ScanLine} label="Coût par numérisation" valeur={fcfa(parBroderie)} sous={s.argent.ventes ? `Panier moyen : ${fcfa(s.argent.revenus / s.argent.ventes)}` : "Aucune vente sur la période"} />
        <Kpi icon={Cpu} label="Appels IA" valeur={nb(s.ia.appels)} sous={`${s.ia.echecs} échec(s) · ${pct(s.ia.echecs, s.ia.appels)} %`} />
        <Kpi icon={TrendingUp} label="Durée moyenne" valeur={`${(s.ia.duree_moy_ms / 1000).toFixed(1)} s`} sous={`${s.ia.broderies} broderie(s) traitée(s)`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Carte titre="Coût IA par jour (FCFA)">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={s.series} margin={{ left: -10, right: 4, top: 6 }}>
                <CartesianGrid stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                <XAxis dataKey="jour" tickFormatter={jourCourt} {...axe} minTickGap={24} />
                <YAxis {...axe} />
                <Tooltip {...tooltipStyle} labelFormatter={(l) => jourCourt(String(l))} formatter={(v) => [fcfa(Number(v)), "Coût IA"]} />
                <Bar dataKey="cout_ia_xof" fill="#f472b6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Carte>
        <Carte titre="Détail de la consommation">
          <Ligne k="Jetons envoyés (entrée)" v={nb(s.ia.jetons_entree)} />
          <Ligne k="Jetons reçus (sortie)" v={nb(s.ia.jetons_sortie)} />
          <Ligne k="Jetons par numérisation" v={s.ia.broderies ? `${nb(s.ia.jetons_entree / s.ia.broderies)} / ${nb(s.ia.jetons_sortie / s.ia.broderies)}` : "—"} />
          <Ligne k="Tarif appliqué" v={`${s.ia.prix.entree} $ / ${s.ia.prix.sortie} $ par million`} />
          <Ligne k="Taux de change" v={`1 $ = ${s.ia.prix.taux} FCFA`} />
          {s.ia.par_modele.map((m) => <Ligne key={m.modele} k={`Modèle ${m.modele}`} v={`${m.appels} appel(s)`} />)}
        </Carte>
      </div>
    </div>
  );
}

export function SectionCredits({ s }: { s: Stats }) {
  const max = Math.max(1, ...s.credits.par_motif.map((m) => Math.abs(m.total)));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi accent icon={Coins} label="En circulation" valeur={nb(s.credits.en_circulation)} sous="Crédits détenus, non utilisés" />
        <Kpi icon={TrendingUp} label="Émis" valeur={`+${nb(s.credits.emis)}`} sous="Sur la période" />
        <Kpi icon={ScanLine} label="Consommés" valeur={`−${nb(s.credits.consommes)}`} sous="Sur la période" />
        <Kpi icon={Users} label="Sans crédit" valeur={nb(s.utilisateurs.sans_credit)} sous="Clients à relancer" />
      </div>
      <Carte titre="Mouvements par motif">
        {s.credits.par_motif.length ? s.credits.par_motif.map((m) => (
          <Barre key={m.motif} label={`${MOTIFS[m.motif] ?? m.motif} (${m.operations})`} valeur={Math.abs(m.total)} max={max} droite={`${m.total > 0 ? "+" : ""}${nb(m.total)}`} />
        )) : <p className="py-6 text-center text-sm text-muted-foreground">Aucun mouvement sur la période.</p>}
      </Carte>
    </div>
  );
}
