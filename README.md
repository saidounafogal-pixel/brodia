# BrodIA

**Catalogue de broderies prêtes à broder + numérisation sur mesure par l'IA.**
Le couturier achète un modèle (fichier recalculé à la taille choisie) ou envoie la photo d'une broderie :
Claude la numérise, le moteur produit le fichier machine (DST, EXP).
Même architecture que MY FSS : **TanStack Start (React) → Worker Cloudflare**, **Supabase**, application installable (PWA).

## Ce que fait l'application
- **Accueil** (visiteurs) : motif animé « qui se coud », vitrine du catalogue, tarifs, FAQ.
- **Catalogue** (public) : recherche, catégories, fiche produit, choix de la largeur, achat en crédits, téléchargement DST/EXP.
- **Numériser** : photo → recadrage → largeur → IA (analyse + 2 passes d'auto-correction) → fichier + aperçu point par point.
- **Mes fichiers** : achats du catalogue et numérisations, retéléchargeables.
- **Compte** : solde de crédits, packs (paiement Chariow Mobile Money/carte), historique.
- **Admin** (`/admin`, réservé à `saidounafogal@gmail.com`) : revenus, ventes, coût réel de l'IA par broderie,
  gestion du catalogue (prix, en ligne, vedette), publication d'une numérisation dans le catalogue,
  clients (ajout de crédits), packs et réglages.

## Modèle économique (modifiable dans l'admin, sans toucher au code)
- 3 crédits offerts à l'inscription. 1 crédit = 1 numérisation IA. Modèles du catalogue : 1 à 3 crédits.
- Packs : Découverte 5 crédits / 2 500 F · Atelier 15 / 6 000 F · Pro 40 / 14 000 F.
- Les numérisations de l'admin ne consomment pas de crédit.

## Sécurité
- Crédits modifiés uniquement côté serveur (`start_design`, `refund_design`, `buy_item`, `add_credits`) et tracés (`credit_ledger`).
- Paiement : la vente est toujours relue chez Chariow (jamais confiance au webhook ni à l'URL de retour), verrou `processed_sales`.
- Plans sources des modèles : jamais lisibles par les clients (`catalogue_sources` admin, `src/lib/catalogue-seed.server.ts` serveur) ;
  renvoyés uniquement à un acheteur vérifié, le fichier est fabriqué dans son téléphone.
- Fichiers des numérisations : bucket privé `designs`, liens signés de 10 min.

## Mise en ligne — gestes manuels restants
1. **GitHub** : créer le dépôt vide `brodia` (privé), puis pousser ce dossier (`git push -u origin main`).
2. **Cloudflare** → Workers & Pages → Create → *Import a repository* → `brodia`
   - Build command : `bun run build` · Deploy command : `npx wrangler deploy`
   - Settings → Variables and Secrets :
     | Nom | Type | Valeur |
     |---|---|---|
     | `SUPABASE_URL` | texte | https://gpplgftpmrdnuyhkqivk.supabase.co |
     | `SUPABASE_PUBLISHABLE_KEY` | texte | voir `.env` |
     | `SUPABASE_SERVICE_ROLE_KEY` | **secret** | Supabase → BrodIA → Project Settings → API Keys → secret |
     | `ANTHROPIC_API_KEY` | **secret** | console.anthropic.com → API Keys |
     | `CHARIOW_API_KEY` | **secret** | Chariow → Paramètres → API (clé dédiée BrodIA) |
     | `CLAUDE_MODEL` | texte (facultatif) | `claude-sonnet-5-5` par défaut, `claude-opus-5-5` pour la précision maximale |
3. **Chariow** : créer 3 produits (2 500, 6 000, 14 000 F), coller leurs identifiants dans Admin → Tarifs & réglages ;
   Pulse/webhook vers `https://<votre-domaine>/api/public/chariow/webhook`.
4. **Créer votre compte** sur l'app avec `saidounafogal@gmail.com` : il devient administrateur automatiquement.
5. Admin → Tarifs & réglages : prix de l'API (dollars par million de jetons) pour voir le coût en F CFA par broderie,
   numéro WhatsApp du support.

## Développement
    bun install
    bunx vite dev --host 127.0.0.1 --port 3000
    bun scripts/engine-check.ts plan.json /tmp/sortie 150   # moteur seul : plan JSON -> DST/EXP
    bun scripts/catalogue-seed.ts                           # régénère les modèles originaux du catalogue
    bun scripts/mock-serverfn.ts && python3 scripts/ui-test.py   # parcours complet simulé + captures
