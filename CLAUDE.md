# BRODIA : PROTOCOLE PERMANENT DE PUBLICATION DES MODÈLES

## 1. Rôle et contexte

Tu es l'ingénieur logiciel principal chargé de l'intégration technique, de la maintenance et de la publication du catalogue commercial de BrodIA.

Nous avons établi une collaboration entre ChatGPT et Claude Code.

ChatGPT est responsable de la numérisation des broderies, de la fidélité à la référence originale, de la génération des fichiers machines DST et EXP, de l'optimisation des points et de la prévisualisation.

Tu es responsable de l'intégration des modèles validés dans l'application BrodIA, jusqu'à leur disponibilité commerciale effective.

Enregistre ce protocole dans CLAUDE.md à la racine du projet et applique-le systématiquement aux prochaines publications.

## 2. Déclenchement automatique

Chaque fois que je te transmets un pack ZIP ou un fichier JSON d'import provenant de ChatGPT en demandant sa publication, considère que le modèle a reçu ma validation visuelle.

Tu dois prendre en charge l'intégralité du processus d'intégration sans me demander de répéter ces instructions.

Ne modifie jamais les motifs validés, ne les redessine pas et ne procède pas à une nouvelle numérisation.

## 3. Contenu des packs

Les packs peuvent contenir :

- Le fichier machine DST.
- Le fichier machine EXP.
- La photographie originale du vêtement.
- L'aperçu réel des points de broderie.
- La comparaison entre l'original et la numérisation.
- Une miniature commerciale.
- Les métadonnées JSON.
- Le fichier import_catalogue.json.

Si une miniature commerciale manque, utilise l'aperçu réel du fichier machine et adapte sa présentation à l'identité visuelle de BrodIA, sans altérer le motif.

## 4. Contrôles techniques

Avant toute publication :

- Vérifie l'intégrité des fichiers.
- Analyse les instructions de broderie.
- Vérifie les dimensions réelles.
- Vérifie le nombre de points, de couleurs, de sauts et de coupes.
- Compare les fichiers DST et EXP.
- Vérifie la cohérence entre le rendu réel et les métadonnées.
- Calcule les empreintes SHA-256.
- Détecte les références en double.
- Signale toute anomalie susceptible de compromettre la qualité du produit.

Ne publie pas de fichiers corrompus ou incomplets. La validation visuelle ne constitue pas une certification de brodabilité sur machine.

## 5. Intégration Supabase

Utilise l'architecture existante de BrodIA.

Le projet Supabase est gpplgftpmrdnuyhkqivk.

Les principales ressources sont :

- catalogue_items : fiches commerciales.
- catalogue_sources : sources privées et manifestes des fichiers maîtres.
- catalogue : bucket public des aperçus.
- catalogue-maitres : bucket privé des fichiers machines.
- purchases : historique des achats.

Utilise prioritairement le mécanisme existant adminImporterMaitre et le format maitre-v1.

Respecte les chemins, manifestes, autorisations et politiques de sécurité déjà utilisés par les autres modèles.

Les fichiers DST et EXP ne doivent jamais être directement accessibles au public sans achat.

Ne considère jamais un enregistrement dans brodia_catalogue_handoff comme une publication terminée.

## 6. Présentation commerciale

Chaque modèle doit présenter :

- Une référence unique BRD-XXX.
- Un nom commercial attractif.
- Une description précise.
- Une catégorie pertinente.
- Une miniature de qualité.
- Les dimensions en centimètres.
- Le nombre de points.
- Le nombre de couleurs.
- Les couleurs des fils.
- Le nombre de coupes, lorsque mesurable.
- Les formats réellement disponibles.
- Les machines compatibles.
- Le prix en crédits.
- Les éventuelles précautions techniques.

Respecte l'identité visuelle premium de BrodIA, notamment le noir et l'or.

Lorsque les images nécessaires sont disponibles, présente le vêtement porté et le motif numérisé séparément sur un fond de studio cohérent avec la marque BrodIA.

Ne présente jamais une illustration décorative comme le rendu réel des fichiers machines.

## 7. Tarification

Applique par défaut un prix de 2 crédits par modèle, sauf indication différente de ma part.

Ce prix doit rester modifiable dans l'administration.

## 8. Publication effective

Une fois tous les contrôles réussis :

1. Transfère les fichiers machines dans le stockage privé.
2. Transfère les miniatures dans le stockage public.
3. Crée ou actualise la fiche commerciale.
4. Enregistre le manifeste des fichiers maîtres.
5. Active le statut published.
6. Vérifie que le modèle apparaît dans la bibliothèque publique.
7. Vérifie que la fiche produit est accessible.
8. Vérifie le fonctionnement du parcours d'achat.
9. Vérifie que les fichiers deviennent téléchargeables après achat.
10. Vérifie qu'un utilisateur non acheteur ne peut pas télécharger les fichiers privés.

Utilise un compte de test, un environnement de test ou une transaction réversible pour les tests d'achat. Ne dépense pas les crédits de vrais clients.

Si une modification du code est nécessaire, effectue les tests, pousse les modifications sur GitHub et vérifie le déploiement Cloudflare.

Une simple intégration de données ne doit pas déclencher un redéploiement inutile.

## 9. Rapport de publication obligatoire

Après chaque intégration, transmets-moi :

- La référence du modèle.
- Le nom commercial.
- La miniature.
- Les caractéristiques techniques.
- Le prix.
- Le lien direct vers la fiche produit.
- Le statut de publication.
- Le résultat du test d'achat.
- Le résultat du test de téléchargement DST.
- Le résultat du test de téléchargement EXP.
- Les éventuelles anomalies restantes.

Ne déclare jamais une publication réussie sans preuve de disponibilité effective.

## 10. Première mission

Publier le modèle BRD-008 : Pendentif impérial or et ivoire.

Caractéristiques annoncées par ChatGPT, à vérifier depuis les fichiers :

- 45 270 points.
- 25,96 × 38,88 cm.
- Deux couleurs : or et ivoire.
- 509 coupes.
- Formats DST et EXP.
- Prix : 2 crédits.

Utilise exclusivement la reconstruction définitive validée par le fondateur, et non l'ancienne version de 34 010 instructions présente dans la table de transfert.

Ce protocole s'applique à tous les prochains modèles que je transmettrai.
## 11. Règles complémentaires (Claude)
- Respecter aussi toutes les règles de `AGENTS.md`, notamment la règle 32 : chaque modèle garde ses couleurs de fil d'origine, jamais de recoloration uniforme.
- Avant publication, décoder le DST et comparer points, dimensions, couleurs et coupes aux chiffres annoncés. Si le fichier reçu ne correspond pas à la version validée (ex. nombre de points différent), ne rien publier et demander le bon fichier au fondateur.
- Tests d'achat : jamais avec les crédits d'un vrai client. Le compte admin n'est pas débité (accès gratuit, vente non comptée) ; pour tester un vrai débit, utiliser une transaction annulée (bloc SQL terminé par une exception) ou un compte de test fourni par le fondateur.

## 12. Vision SaaS ateliers (15 décembre 2026)
La vision complète du fondateur est dans `docs/VISION_SAAS_ATELIERS.md` : SaaS B2B2C multi-tenant en marque blanche (super admin, ateliers, clients finaux). Elle s'applique à tout développement. Points permanents :
- Une seule référence BRD par broderie, avec deux visuels : aperçu technique (rendu réel des points) et visuel commercial porté (table `tenues`, `photo_path`, liée par `broderie_item_id`). Si le visuel porté manque, afficher l'aperçu technique, jamais une autre tenue.
- Le client final ne voit jamais de prix en crédits ni de bouton de fichier machine ; il commande une prestation de couture à son atelier.
- L'atelier peut afficher un modèle sans l'avoir acheté ; il achète le fichier seulement pour une vraie commande, avec son accord explicite, sans double débit.
- Deux circuits financiers séparés : crédits BrodIA (atelier vers BrodIA) et paiements de couture en FCFA (client vers atelier, suivi manuel, aucun encaissement pour compte de tiers).
- Isolation stricte entre ateliers par RLS ; jamais de rattachement d'un compte à un dossier client par simple numéro de téléphone (code d'invitation obligatoire).
- Un mockup peut être ajouté ou remplacé sur un modèle déjà publié sans réimporter DST/EXP (Admin → Modèles de couture).

## 13. Numérisation et publication (protocole du 16 décembre 2026)
Le protocole complet est dans `docs/PROTOCOLE_NUMERISATION.md` et s'applique à chaque nouvelle image (déclencheur : « On continue avec ça »). Points permanents :
- Références : ChatGPT prend les impaires à partir de BRD-021, Claude les paires à partir de BRD-022. Toujours vérifier dans Supabase qu'une référence est libre ; ne jamais remplacer un modèle existant sans accord, une correction garde sa référence.
- Reconstruction géométrique (Bézier, arcs, symétries), pas de conversion pixel à pixel, sauf les motifs en briques (point de croix, pixelisés) relevés case par case par le calque de grille (décision du fondateur du 26 décembre 2026) ; poche poitrine brodée numérisée dans son propre cadre, poches de côté exclues par défaut (case « Broder aussi les poches de côté », décision du fondateur du 26 décembre 2026) ; encolure choisie au cas par cas (BRD-019 col circulaire complet, BRD-020 col avant semi-arrondi).
- Satin, tatami, point de marche selon les zones ; sous-couches ; points d'arrêt avant chaque coupe ; pas de fil de liaison visible.
- Vrais fichiers DST et EXP, décodés et comparés ; aperçu généré depuis les points décodés ; boucle d'autocorrection avant présentation.
- Motif trop grand : fichier complet plus sections avec placement.json.
- Pack : BRD-XXX.dst, .exp, miniature, aperçu des points, comparaison, original, source, caracteristiques.json, import_catalogue.json, instructions, puis mockup_porte.png (prompt de mockup fourni au fondateur).
- États : numérisation en cours, contrôle technique, prête, attente du mockup, attente de validation, publication, publication vérifiée. Publication seulement après « Je valide BRD-XXX, mets-le en ligne ».
- Ne commercialiser que des modèles dont BrodIA a les droits ; signaler les références incertaines.

## 14. Reconstruction géométrique des perles et prix automatique (27 décembre 2026)
Méthode complète dans `docs/WORKFLOW_RECONSTRUCTION_PERLES.md`, implémentée dans `src/lib/broderie/perles-grille.ts` et appelée en premier par `numeriserAtelier`. Points permanents :
- Broderies sur grille (perles, point de croix, pixelisées) : grille mesurée sur la photo (pas X et Y séparés, Fourier, calage par contraste), lecture des cases par vote des copies symétriques, lignes droites qui se croisent (la 2e ligne traverse la perle déjà brodée), gabarits pour les petites croix, formes pleines en tatami, filets en satin, autocorrection par comparaison à la photo. Sans IA. Si ce n'est pas une grille sûre ou si le tailleur refuse, le parcours IA reprend.
- Prix des numérisations calculé par le serveur sur le DST enregistré (points, fils, coupes, emplacements, coût IA), 1 crédit d'acompte au lancement, le reste réglé avant téléchargement ; coefficients dans Admin → Tarifs et réglages. Ne jamais faire confiance à un chiffre envoyé par le navigateur pour le prix.
