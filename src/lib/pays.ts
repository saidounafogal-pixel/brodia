/** Les 54 pays d'Afrique : nom, indicatif, drapeau (public/drapeaux/XX.svg). Niger par défaut. */
export type Pays = { iso: string; nom: string; indicatif: string; garderZero?: boolean };

export const PAYS_AFRIQUE: Pays[] = [
  { iso: "NE", nom: "Niger", indicatif: "227" },
  { iso: "ZA", nom: "Afrique du Sud", indicatif: "27" },
  { iso: "DZ", nom: "Algérie", indicatif: "213" },
  { iso: "AO", nom: "Angola", indicatif: "244" },
  { iso: "BJ", nom: "Bénin", indicatif: "229", garderZero: true },
  { iso: "BW", nom: "Botswana", indicatif: "267" },
  { iso: "BF", nom: "Burkina Faso", indicatif: "226" },
  { iso: "BI", nom: "Burundi", indicatif: "257" },
  { iso: "CM", nom: "Cameroun", indicatif: "237" },
  { iso: "CV", nom: "Cap-Vert", indicatif: "238" },
  { iso: "CF", nom: "Centrafrique", indicatif: "236" },
  { iso: "KM", nom: "Comores", indicatif: "269" },
  { iso: "CG", nom: "Congo", indicatif: "242" },
  { iso: "CD", nom: "RD Congo", indicatif: "243" },
  { iso: "CI", nom: "Côte d'Ivoire", indicatif: "225", garderZero: true },
  { iso: "DJ", nom: "Djibouti", indicatif: "253" },
  { iso: "EG", nom: "Égypte", indicatif: "20" },
  { iso: "ER", nom: "Érythrée", indicatif: "291" },
  { iso: "SZ", nom: "Eswatini", indicatif: "268" },
  { iso: "ET", nom: "Éthiopie", indicatif: "251" },
  { iso: "GA", nom: "Gabon", indicatif: "241" },
  { iso: "GM", nom: "Gambie", indicatif: "220" },
  { iso: "GH", nom: "Ghana", indicatif: "233" },
  { iso: "GN", nom: "Guinée", indicatif: "224" },
  { iso: "GQ", nom: "Guinée équatoriale", indicatif: "240" },
  { iso: "GW", nom: "Guinée-Bissau", indicatif: "245" },
  { iso: "KE", nom: "Kenya", indicatif: "254" },
  { iso: "LS", nom: "Lesotho", indicatif: "266" },
  { iso: "LR", nom: "Liberia", indicatif: "231" },
  { iso: "LY", nom: "Libye", indicatif: "218" },
  { iso: "MG", nom: "Madagascar", indicatif: "261" },
  { iso: "MW", nom: "Malawi", indicatif: "265" },
  { iso: "ML", nom: "Mali", indicatif: "223" },
  { iso: "MA", nom: "Maroc", indicatif: "212" },
  { iso: "MU", nom: "Maurice", indicatif: "230" },
  { iso: "MR", nom: "Mauritanie", indicatif: "222" },
  { iso: "MZ", nom: "Mozambique", indicatif: "258" },
  { iso: "NA", nom: "Namibie", indicatif: "264" },
  { iso: "NG", nom: "Nigeria", indicatif: "234" },
  { iso: "UG", nom: "Ouganda", indicatif: "256" },
  { iso: "RW", nom: "Rwanda", indicatif: "250" },
  { iso: "ST", nom: "Sao Tomé-et-Principe", indicatif: "239" },
  { iso: "SN", nom: "Sénégal", indicatif: "221" },
  { iso: "SC", nom: "Seychelles", indicatif: "248" },
  { iso: "SL", nom: "Sierra Leone", indicatif: "232" },
  { iso: "SO", nom: "Somalie", indicatif: "252" },
  { iso: "SD", nom: "Soudan", indicatif: "249" },
  { iso: "SS", nom: "Soudan du Sud", indicatif: "211" },
  { iso: "TZ", nom: "Tanzanie", indicatif: "255" },
  { iso: "TD", nom: "Tchad", indicatif: "235" },
  { iso: "TG", nom: "Togo", indicatif: "228" },
  { iso: "TN", nom: "Tunisie", indicatif: "216" },
  { iso: "ZM", nom: "Zambie", indicatif: "260" },
  { iso: "ZW", nom: "Zimbabwe", indicatif: "263" },
];

export const PAYS_PAR_ISO: Record<string, Pays> = Object.fromEntries(PAYS_AFRIQUE.map((p) => [p.iso, p]));
export const nomPays = (iso: string | null | undefined) => (iso ? PAYS_PAR_ISO[iso]?.nom ?? iso : "Inconnu");
export const drapeau = (iso: string) => `/drapeaux/${iso}.svg`;

/** Numéro WhatsApp complet (+indicatif…), ou null s'il n'est pas plausible. */
export function numeroInternational(iso: string, saisie: string): string | null {
  const p = PAYS_PAR_ISO[iso];
  if (!p) return null;
  let d = (saisie || "").replace(/\D/g, "");
  if (d.startsWith(`00${p.indicatif}`)) d = d.slice(2 + p.indicatif.length);
  else if ((saisie || "").trim().startsWith("+") && d.startsWith(p.indicatif)) d = d.slice(p.indicatif.length);
  if (!p.garderZero) d = d.replace(/^0+/, "");
  return /^\d{7,10}$/.test(d) ? `+${p.indicatif}${d}` : null;
}

/** Retrouve le pays et le numéro national à partir d'un numéro international enregistré. */
export function decouperNumero(intl: string | null | undefined): { iso: string; national: string } {
  const d = (intl || "").replace(/\D/g, "");
  const p = [...PAYS_AFRIQUE].sort((a, b) => b.indicatif.length - a.indicatif.length).find((x) => d.startsWith(x.indicatif));
  return p ? { iso: p.iso, national: d.slice(p.indicatif.length) } : { iso: "NE", national: d };
}
