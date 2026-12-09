## BrodIA — règles
- Le moteur de broderie tourne dans le navigateur (`src/lib/broderie/`), le Worker ne fait que relayer Claude : pas de calcul lourd côté Cloudflare.
- Les crédits ne bougent que côté serveur (`start_design`, `refund_design`, table `credit_ledger`) ; la colonne `credits` n'est pas modifiable par les utilisateurs (RLS + droits de colonne).
- Le remboursement d'une analyse ratée est décidé uniquement dans `/api/ia` (jamais sur demande du client).
- Fichiers privés : bucket `designs`, chemin `<user_id>/<design_id>/…`, servis par liens signés.
- Inscription directe sans e-mail de confirmation via `/api/inscription` (clé service côté serveur).
- Tout encodage DST/EXP suit pyembroidery ; vérifier toute modification avec `scripts/engine-check.ts` puis une relecture pyembroidery.
- Catalogue : `catalogue_items` (public si `published`), plans dans `catalogue_sources` (admin) ou `src/lib/catalogue-seed.server.ts` (modèles de lancement). Achat = `buy_item` (atomique, idempotent). Téléchargement = plan renvoyé par `planModele` après vérification d'achat, fichier fabriqué dans le navigateur à la largeur choisie.
- Paiement : packs de crédits (`credit_packs`), commandes `orders`, Chariow comme MY FSS (`src/lib/payments/`) ; crédits ajoutés seulement par `processVerifiedSale` après relecture de la vente.
- Admin : `src/lib/admin.functions.ts` vérifie `has_role(admin)` avant le client service. Le compte `app_settings.admin_email` devient admin à l'inscription.
- Ne publier au catalogue que des créations originales ou autorisées (pas de copies de modèles trouvés en ligne).
- Plan IA : éléments `text` (police embarquée dans `public/fonts`, chargée par `chargerPolices` avant `buildDesign`), `smooth` (courbes de Chaikin), `outline_width` (liseré satin). L'analyse envoie photo + quadrillage + 2 zooms gradués ; méthode détaillée dans `src/lib/broderie/prompts.ts`.
- Numérisation photo = TRACÉ DIRECT (`src/lib/broderie/tracer.ts`) : k-means Lab, vote majoritaire, contours d3-contour avec trous, tatami par zone. L'IA (`/api/ia` kind `fils`, 1 crédit) ne fait qu'attribuer les fils (tissu/ombres/reflets) ; elle ne redessine jamais. Test hors navigateur : `npx tsx scripts/trace-check.ts photo.jpg sortie 200`.
- Règles anti-casse (`nettoyerBloc` dans `design.ts`) : point ≥ 0,4 mm, ≤ 4 piqûres par carré de 0,4 mm et par fil, ≤ 4,5 mm dans un remplissage ; pointes < 0,4 mm non piquées (`tatami`) ; zones tracées de largeur moyenne < 0,8 mm écartées (`tracer.ts`) ; points d'arrêt 0,8 mm sans repiquer le même trou. Vérifier avec `scripts/seed-qualite.ts` (diagnostic `analyse.ts` : points courts, empilements, points longs).
- Tissus (`tissus.ts`, façon « Auto Fabrics ») : bazin, coton/wax, voile, maille, épais, éponge -> espacement, longueur, compensation, sous-couche (double sur maille/éponge), densité satin + entoilage/aiguille. `buildDesign(plan, largeur, nom, tissu)`. Diagnostic de durabilité (`analyse.ts`) : points flottants > 7,5 mm, arrêts manquants avant coupe, sauts > 5 mm non coupés. Fiche de production (`FicheProduction.tsx`) : image PNG + partage WhatsApp.

## Lois de fidélité (validées par le fondateur, décembre 2026)
1. **La géométrie vient toujours des pixels de la photo.** L'IA ne redessine jamais un motif (`MISE_AU_PROPRE_IA = false`) : un dessin d'IA, même Opus, s'écarte de l'original.
2. **L'IA guide, elle ne dessine pas** (Claude Opus 5.5 via OpenRouter, Gemini en secours) : repérer les broderies et leur emplacement, distinguer fil / tissu / couture, choisir les fils, contrôler le résultat et régler le moteur.
3. **Jamais brodé :** le tissu, les boutons, les poches et leurs passepoils, un col en tissu uni, le fond de la photo, les logos de marque. **Brodés :** l'encolure, la patte et le plastron quand ce sont des bandes de fil (cas fréquent sur les boubous). Les cadres de l'IA sélectionnent des morceaux de fil entiers, ils ne coupent jamais un motif.
4. **Motifs répétés :** la copie la moins déformée (la plus symétrique) sert de modèle et remplace les autres, remise à leur taille et à leur place. Rosaces : correction par symétrie radiale.
5. **Traits jusqu'à 4 mm :** colonne satin le long de l'axe du trait (nœuds, entrelacs). Au-delà : remplissage tatami.
6. **Un fichier par emplacement** (devant, manche gauche, manche droite, dos…), même échelle pour tous, mêmes fils que le devant.
7. **Tests :** d'abord sur poste (scripts/trace-check.ts, gratuit), puis sur le site comme un client, avec captures. Ne jamais annoncer un résultat sans l'avoir vu.
8. **Dessin reconstitué (OpenAI GPT Image 2.6 Sunburst via OpenRouter)** : pour les photos floues ou éloignées, l'IA d'image remet la broderie au propre selon des lois strictes (`RECONSTITUER_LOIS`) ; le client DOIT valider le dessin (photo et dessin côte à côte) avant tout tracé. Le logiciel trace ensuite ce dessin pixel par pixel ; Claude contrôle par rapport à la photo d'origine.
9. **Pas de fiche de numérisation par défaut** (comparatif du 9/12/2026 sur le boubou marine : dessin GPT tracé sans fiche 7/10, fiche Claude 5/10, fiche GPT 4/10). La fiche ne tourne qu'avec `?comparatif=1`.
