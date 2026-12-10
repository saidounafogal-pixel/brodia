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

## Limite actuelle à résoudre avant publication des DST externes
La table privée catalogue_sources contient aujourd'hui un plan vectoriel ; planModele contrôle l'achat puis transmet ce plan au client. La fiche recalcule les points au moment du téléchargement. Un DST externe ne doit donc pas être importé comme une image à retracer ni comme un faux plan vectoriel : cela perdrait la numérisation validée. Prévoir une source de type pack machine immuable, privée et versionnée, distincte du mode redimensionnable. L'achat existant doit protéger chaque format ; aucun fichier machine dans le stockage public catalogue ou le bundle client. Les fichiers de taille fixe restent à leur taille validée, sans redimensionnement silencieux. Toute migration de base devra être approuvée et appliquée par le fondateur.

Formats à valider par étapes : DST/EXP, PES (Brother), JEF (Janome/Elna), VP3 (certaines Pfaff/Husqvarna Viking), selon les limites de chaque machine. Les formats supplémentaires ne sont pas encore disponibles dans cette PR.
