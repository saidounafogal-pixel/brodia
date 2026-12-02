// Génère les réponses simulées des fonctions serveur (format seroval) pour les tests d'interface.
import { toJSON } from "seroval";
import { readFileSync, writeFileSync } from "node:fs";
const cat = JSON.parse(readFileSync("scripts/out/catalogue.json", "utf8"));
const items = cat.map((it: any, i: number) => ({ id: `00000000-0000-4000-8000-00000000000${i}`.slice(0, 36), slug: it.slug, title: it.title, description: it.description, category: it.category, tags: it.tags, price_credits: it.price, width_mm: it.stats.largeur_mm, height_mm: it.stats.hauteur_mm, points: it.stats.points, threads: it.stats.fils, fabric: it.fabric, preview_path: `/catalogue/${it.slug}.webp`, featured: !!it.featured, published: i !== 9, sales_count: [14, 9, 6, 4, 11, 3, 8, 2, 5, 1][i], sort_order: i + 1 }));
writeFileSync("/tmp/mock_items.json", JSON.stringify(items));
const croix = cat.find((c: any) => c.slug === "croix-du-sahel");
const R = (result: unknown) => JSON.stringify(toJSON({ result, error: undefined, context: {} }).t);
const out: Record<string, string> = {
  estAdmin: R({ admin: true }),
  getPaymentAvailability: R({ available: true }),
  acheterModele: R({ ok: true, deja: false }),
  planModele: R({ title: croix.title, slug: croix.slug, plan: JSON.stringify(croix.plan), width: croix.width }),
  adminApercu: R({ users: 128, users7: 23, designs: 214, designs7: 41, achats: 63, commandesOk: 37, revenus: 186500, revenus30: 74000,
    ia: { appels30: 152, echecs30: 3, tokIn: 1520000, tokOut: 1180000, designsIA: 61, coutUsd30: null, coutXof30: 52400, coutXofParBroderie: 859, tokParBroderie: { in: 24900, out: 19300 } } }),
  adminCatalogue: R(items),
  adminNumerisations: R([
    { id: "d1", user_id: "u1", title: "Boubou cercles dorés", status: "pret", points: 38959, width_mm: 150, height_mm: 325, corrections: 2, preview_path: "x", created_at: "2026-12-02T15:00:00Z", apercu: "/catalogue/bauhaus-niamey.webp", jetons: { in: 26100, out: 21400 } },
    { id: "d2", user_id: "u2", title: "Col mariage Aïcha", status: "pret", points: 22100, width_mm: 200, height_mm: 90, corrections: 1, preview_path: "x", created_at: "2026-12-02T11:20:00Z", apercu: "/catalogue/col-royal.webp", jetons: { in: 18200, out: 15800 } },
  ]),
  adminUtilisateurs: R([
    { id: "u1", full_name: "Moussa Issa", atelier: "Couture Moussa", phone: "+227 90 00 00 00", credits: 12, email: "atelier.moussa@exemple.com", created_at: "2026-12-01" },
    { id: "u2", full_name: "Aïcha Garba", atelier: "Aïcha Création", phone: "+227 96 00 00 00", credits: 4, email: "aicha.creation@exemple.com", created_at: "2026-11-29" },
    { id: "u3", full_name: "Ibrahim Sani", atelier: "", phone: "", credits: 0, email: "ibrahim.sani@exemple.com", created_at: "2026-11-27" },
  ]),
  adminPacks: R({ packs: [
    { code: "decouverte", name: "Découverte", credits: 5, price_xof: 2500, chariow_product_id: null, highlight: false, active: true, sort_order: 1 },
    { code: "atelier", name: "Atelier", credits: 15, price_xof: 6000, chariow_product_id: null, highlight: true, active: true, sort_order: 2 },
    { code: "pro", name: "Pro", credits: 40, price_xof: 14000, chariow_product_id: null, highlight: false, active: true, sort_order: 3 },
  ], settings: { credits_bienvenue: 3, passes_correction: 2, whatsapp_support: "" } }),
};
writeFileSync("/tmp/mock_serverfn.json", JSON.stringify(out));
console.log(Object.keys(out).length, "réponses simulées");
