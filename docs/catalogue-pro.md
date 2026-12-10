# Bibliothèque professionnelle BrodIA — procédure de préparation

## Catalogue
La grille compacte montre le motif entier, les dimensions, le prix et les formats actuellement exportés (DST et EXP). Recherche par titre, catégorie, mots-clés et description ; tri et chargement progressif. Le mécanisme d'achat existant ne change pas.

## Modèles préparés hors application
1. Choisir une création originale ou autorisée à la revente. Conserver la preuve de l'autorisation ; une photo trouvée sur Internet n'est pas une autorisation.
2. Définir la largeur et la hauteur de broderie réelles, l'emplacement et le tissu cible.
3. Numériser le motif : géométrie, couleurs, ordre, types de points, densité, sous-couches, coupes et sécurité.
4. Générer le DST maître ; relire les instructions et inspecter un aperçu réellement calculé depuis le fichier. Vérifier dimensions, pénétrations, sauts, coupes, points courts/longs, espaces négatifs et détails.
5. Faire contrôler la fidélité par le fondateur et, avant d'affirmer une validation machine, effectuer un essai sur tissu.
6. Préparer titre, description, catégorie, tags, dimensions, points, ordre des fils, aperçu PNG et prix approuvé.
7. Conserver le fichier maître intact. Pour des formats supplémentaires, convertir hors ligne (par exemple avec pyembroidery) puis relire chaque sortie et comparer séquences, coordonnées, couleurs et dimensions. Ne pas présenter une conversion comme une compatibilité machine universelle.

## Import des fichiers maîtres (nouveau)
Migration obligatoire : `supabase/migrations/20261210160000_catalogue_maitres.sql` à appliquer dans Supabase par le fondateur avant import. Elle crée un bucket privé, bloque les accès directs anon/authenticated ; aucun changement de tables métier, de crédits ou de Cloudflare.

Dans Admin > Bibliothèque > Importer DST / pack : sélectionner DST et les formats réellement contrôlés (EXP, PES, JEF, VP3). Saisir les couleurs par bloc, tissu, titre, catégorie, description, mots-clés et prix. Lire le DST : l'aperçu est calculé à partir des points réels et les dimensions/nombre de points sont recalculés côté serveur. Vérifier les alertes et les droits de vente, enregistrer en brouillon, puis mettre en ligne. Limites : 1 Mo par fichier, 3 Mo par pack, 90 000 commandes DST, 20 blocs. Les signatures des formats secondaires ne certifient pas leur fidélité ; un contrôle indépendant est requis.

Les sources restent privées, immuables, référencées par un manifeste dans catalogue_sources.plan, avec SHA-256. Les clients acquièrent le modèle avec le RPC existant buy_item ; lien signé de 120 secondes par format seulement après vérification de l'achat. Les maîtres sont de taille fixe. Les anciens modèles vectoriels conservent leurs exports DST/EXP redimensionnables. Un maître retiré reste accessible à ses acheteurs.

## Conversion locale (optionnelle)
`pip install pyembroidery`, puis `python scripts/catalogue-convert.py original.dst sortie "#dedbd1"`. Le script conserve le DST, convertit en EXP/PES/JEF/VP3, relit et rejette les sorties dont les pénétrations, ordre des blocs ou ruptures changent. Vérifier séparément les couleurs, coupes, dimensions, compatibilité de cadre et essai tissu. Le script n'est pas exécuté dans Cloudflare et n'est pas une certification. N'importer que les sorties effectivement vérifiées.

## Vérification en conditions réelles
1. Importer en brouillon un DST de test autorisé. Vérifier l'aperçu et les métadonnées ; vérifier le hash du téléchargement acheté.
2. Vérifier avec un compte anonyme et deux comptes clients : accès direct au bucket refusé, lien avant achat refusé, achat atomique et unique, lien disponible après achat, un autre client ne peut pas obtenir le lien.
3. Retirer le modèle de la vente : l'acheteur conserve son accès via Mes fichiers. Tester les anciens modèles.
4. Vérifier l'interface sur téléphone, les formats réellement disponibles et le zoom. Aucun achat réel ni essai physique n'est simulé par le workflow de compilation.
