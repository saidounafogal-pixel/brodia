// Données de démonstration réalistes pour tester le tableau de bord admin (format seroval).
import { toJSON } from "seroval";
import { readFileSync, writeFileSync } from "node:fs";
const R = (result: unknown) => JSON.stringify(toJSON({ result, error: undefined, context: {} }).t);
const sf = JSON.parse(readFileSync("/tmp/mock_serverfn.json", "utf8"));
const items = JSON.parse(readFileSync("/tmp/mock_items.json", "utf8"));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const jours = 30;
const series = Array.from({ length: jours }, (_, i) => {
  const d = new Date(Date.now() - (jours - 1 - i) * 86400000);
  const t = 0.5 + i / jours;
  return { jour: d.toISOString().slice(0, 10), revenus: Math.round(rnd() * 3 * t) * 6000 + (rnd() > 0.6 ? 2500 : 0), inscrits: Math.round(rnd() * 6 * t), actifs: Math.round(8 + rnd() * 20 * t), numerisations: Math.round(rnd() * 9 * t), achats: Math.round(rnd() * 5 * t), cout_ia_xof: Math.round(rnd() * 1800 * t) };
});
const sum = (k: keyof (typeof series)[0]) => series.reduce((s, x) => s + (x[k] as number), 0);
const stats = {
  periode: 30,
  argent: { revenus: sum("revenus"), revenus_prec: Math.round(sum("revenus") * 0.72), revenus_total: sum("revenus") + 96500, ventes: 31, ventes_prec: 22, ventes_total: 54, payeurs: 24, payeurs_total: 38, clients_fideles: 11, revenus_jour: 8500 },
  commandes: { en_attente: 2, echouees: 5, a_verifier: 1, creees: 38, payees: 31 },
  utilisateurs: { total: 214, nouveaux: sum("inscrits"), nouveaux_prec: 61, nouveaux_jour: 4, actifs_jour: 27, actifs_7j: 88, actifs_30j: 141, actifs_periode: 141, avec_whatsapp: 201, suspendus: 1, via_google: 57, sans_credit: 46 },
  numerisations: { lancees: sum("numerisations") + 9, lancees_prec: 120, reussies: sum("numerisations"), remboursees: 6, abandonnees: 3, total_reussies: 412, points_moyens: 24300, utilisateurs: 73 },
  catalogue: { modeles: 10, publies: 9, vedettes: 3, achats: sum("achats"), achats_prec: 58, achats_total: 163, credits_depenses: sum("achats") * 2, acheteurs: 49 },
  ia: { appels: 168, echecs: 4, jetons_entree: 3820000, jetons_sortie: 412000, cout_usd: 17.64, cout_xof: sum("cout_ia_xof"), duree_moy_ms: 6400, broderies: 151, par_modele: [{ modele: "claude-sonnet-5-5", appels: 168 }], prix: { entree: 3, sortie: 15, taux: 600 } },
  credits: { en_circulation: 1384, emis: 912, consommes: 655, par_motif: [{ motif: "achat_pack", total: 690, operations: 31 }, { motif: "bienvenue", total: 222, operations: 74 }, { motif: "numerisation", total: -151, operations: 151 }, { motif: "achat_catalogue", total: -478, operations: 117 }, { motif: "remboursement", total: 6, operations: 6 }, { motif: "geste_admin", total: 15, operations: 3 }] },
  series,
  packs: [{ code: "decouverte", nom: "Découverte", ventes: 12, revenus: 30000 }, { code: "atelier", nom: "Atelier", ventes: 14, revenus: 84000 }, { code: "pro", nom: "Pro", ventes: 5, revenus: 70000 }],
  top_modeles: items.slice(0, 6).map((m: any, i: number) => ({ id: m.id, titre: m.title, ventes: [21, 17, 14, 9, 7, 4][i], credits: [42, 34, 28, 18, 14, 8][i], apercu: m.preview_path })),
  pays: [{ pays: "NE", n: 151 }, { pays: "BF", n: 24 }, { pays: "ML", n: 17 }, { pays: "CI", n: 12 }, { pays: "SN", n: 10 }],
  alertes: { webhooks_a_revoir: 1, appels_ia_echoues_24h: 0, commandes_a_verifier: 1 },
  par_pays: [
    { pays: "NE", inscrits: 151, nouveaux: 58, actifs_30j: 99, payeurs: 27, revenus: 131000, revenus_total: 198500, numerisations: 96 },
    { pays: "BF", inscrits: 24, nouveaux: 9, actifs_30j: 15, payeurs: 5, revenus: 24500, revenus_total: 38000, numerisations: 21 },
    { pays: "ML", inscrits: 17, nouveaux: 6, actifs_30j: 11, payeurs: 3, revenus: 12000, revenus_total: 20000, numerisations: 12 },
    { pays: "CI", inscrits: 12, nouveaux: 5, actifs_30j: 9, payeurs: 2, revenus: 14000, revenus_total: 14000, numerisations: 9 },
    { pays: "SN", inscrits: 10, nouveaux: 4, actifs_30j: 7, payeurs: 1, revenus: 2500, revenus_total: 8500, numerisations: 5 },
  ],
  entonnoir: { inscrits: 82, actifs: 61, ont_numerise: 44, ont_achete: 31, ont_paye: 17, ont_rachete: 6 },
  retention: { j1: 58.2, j7: 37.5, j30: 24.1 },
  top_clients: [["Prestige Couture", "Ousmane Traoré", "ML", 48000, 5], ["Élégance Mariama", "Mariama Hama", "NE", 34000, 4], ["Couture Moussa", "Moussa Issa", "NE", 20000, 3], ["Atelier du Fleuve", "Abdoulaye Diallo", "SN", 8500, 2]].map(([a, n, p, t, k], i) => ({ id: `t${i}`, atelier: a, nom: n, pays: p, phone: null, total: t, achats: k })),
  heures: Array.from({ length: 24 }, (_, h) => ({ h, numerisations: Math.round(Math.max(0, Math.sin((h - 7) / 16 * Math.PI)) * 14 + (h === 20 ? 6 : 0)), paiements: Math.round(Math.max(0, Math.sin((h - 8) / 15 * Math.PI)) * 4) })),
  argent_plus: { nouveaux_payeurs: 14, revenus_rachats: 61000 },
};
const noms = [["Moussa", "Issa", "Couture Moussa"], ["Aïcha", "Garba", "Aïcha Création"], ["Ibrahim", "Sani", ""], ["Mariama", "Hama", "Élégance Mariama"], ["Abdoulaye", "Diallo", "Atelier du Fleuve"], ["Fatouma", "Ali", "Fatou Broderie"], ["Ousmane", "Traoré", "Prestige Couture"], ["Zeinabou", "Idrissa", ""]];
const clients = noms.map(([p, n, a], i) => ({
  id: `0000000${i}-0000-4000-8000-000000000000`, prenom: p, nom: n, full_name: `${p} ${n}`, atelier: a, phone: `+22790${String(100000 + i * 13577).slice(0, 6)}`, pays: i === 4 ? "SN" : "NE",
  credits: [12, 4, 0, 27, 9, 0, 41, 3][i], created_at: new Date(Date.now() - (i * 3 + 1) * 86400000).toISOString(), email: `${p.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}.${n.toLowerCase()}@exemple.com`,
  fournisseur: i % 3 === 1 ? "google" : "email", derniere_connexion: new Date(Date.now() - i * 40000000).toISOString(), derniere_activite: new Date(Date.now() - i * 5 * 86400000).toISOString().slice(0, 10),
  suspendu: i === 7, admin: i === 0, numerisations: [14, 6, 1, 22, 8, 0, 31, 2][i], achats: [7, 3, 0, 12, 4, 1, 15, 0][i], paye_xof: [20000, 6000, 0, 34000, 8500, 0, 48000, 0][i],
}));
const commandes = Array.from({ length: 12 }, (_, i) => ({
  id: `c000000${i}-0000-4000-8000-000000000000`.slice(0, 36), user_id: clients[i % 8]!.id, pack_code: ["atelier", "decouverte", "pro"][i % 3], credits: [15, 5, 40][i % 3], amount_xof: [6000, 2500, 14000][i % 3],
  customer_email: clients[i % 8]!.email, status: i === 1 ? "pending" : i === 4 ? "review" : i === 6 ? "failed" : "completed", chariow_sale_id: i === 1 ? null : `sale_${8812 + i}`, paid_amount_xof: [6000, 2500, 14000][i % 3], note: i === 4 ? "Montant 2000 XOF non conforme" : null,
  created_at: new Date(Date.now() - i * 26000000).toISOString(), updated_at: new Date().toISOString(), client: clients[i % 8]!.full_name, phone: clients[i % 8]!.phone,
}));
const appels = Array.from({ length: 15 }, (_, i) => ({ id: `a${i}`, user_id: "u1", design_id: "d1", kind: "fils", model: "claude-sonnet-5-5", input_tokens: 24000 + i * 311, output_tokens: 2400 + i * 37, ok: i !== 5, error: i === 5 ? "overloaded" : null, duration_ms: 5200 + i * 140, created_at: new Date(Date.now() - i * 5400000).toISOString() }));
const journaux = JSON.stringify({
  actions: [{ id: "l1", action: "modele_ajoute", cible: "x", details: { title: "Plastron Étoile", price: 2 }, created_at: new Date().toISOString() }, { id: "l2", action: "credits", cible: "x", details: { delta: 5, motif: "geste_admin" }, created_at: new Date(Date.now() - 3600000).toISOString() }, { id: "l3", action: "pack_modifie", cible: "atelier", details: { price_xof: 6000 }, created_at: new Date(Date.now() - 86400000).toISOString() }],
  webhooks: [{ id: "00000000-0000-4000-8000-0000000000w1", source: "chariow", extracted_sale_id: "sale_8816", needs_manual_review: true, note: null, created_at: new Date().toISOString() }],
  ventes: [{ chariow_sale_id: "sale_8812", outcome: "credited", created_at: new Date().toISOString() }],
});
Object.assign(sf, {
  adminStats: R(JSON.stringify(stats)), adminClients: R(clients), adminCommandes: R(commandes), adminAppelsIA: R(appels), adminJournaux: R(journaux),
  adminFicheClient: R({ ledger: [{ delta: 15, reason: "achat_pack", created_at: new Date().toISOString() }, { delta: -1, reason: "numerisation", created_at: new Date().toISOString() }, { delta: 3, reason: "bienvenue", created_at: new Date().toISOString() }], designs: [{ id: "d1", title: "Logo DAHIROU", status: "pret", points: 19804, width_mm: 150, height_mm: 150, credit_refunded: false, created_at: new Date().toISOString() }], achats: [{ price_credits: 2, created_at: new Date().toISOString(), catalogue_items: { title: "Croix du Sahel" } }], commandes: commandes.slice(0, 2) }),
});
writeFileSync("/tmp/mock_serverfn.json", JSON.stringify(sf));
console.log("ok", Object.keys(sf).length);
