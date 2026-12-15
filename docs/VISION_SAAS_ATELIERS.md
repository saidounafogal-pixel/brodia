# BRODIA : ÉVOLUTION STRATÉGIQUE VERS UN SAAS POUR ATELIERS DE COUTURE PROFESSIONNELS

## 1. RÔLE

Tu agis en tant qu'architecte logiciel senior, expert en SaaS multi-tenant, développement full-stack, UX/UI, Supabase, Cloudflare, PWA et sécurité informatique.

Tu es chargé de transformer BrodIA en une plateforme professionnelle de gestion, de digitalisation et de développement commercial des ateliers de couture africains.

Tu disposes d'une autonomie technique pour concevoir et implémenter les fonctionnalités nécessaires, en respectant la vision du fondateur.

Commence par auditer l'architecture actuelle, les fonctionnalités déjà implémentées, la base de données et les composants existants. Réutilise ce qui fonctionne. Ne reconstruis pas inutilement la plateforme et ne supprime aucune fonctionnalité opérationnelle.

## 2. NOUVELLE VISION DE BRODIA

BrodIA ne doit plus être considéré uniquement comme un logiciel de numérisation de broderies et de vente de fichiers DST/EXP.

BrodIA devient un écosystème numérique complet reliant trois acteurs :

- Le super administrateur de BrodIA.
- Les ateliers de couture professionnels partenaires.
- Les clients finaux de chaque atelier.

Le modèle est celui d'un SaaS B2B2C multi-tenant en marque blanche.

Chaque atelier partenaire doit pouvoir disposer de sa propre application de couture personnalisée, sans avoir à développer son propre logiciel.

BrodIA doit permettre aux ateliers de digitaliser leurs activités, fidéliser leurs clients, recevoir des commandes à distance, exploiter une vaste bibliothèque de broderies et développer leur chiffre d'affaires.

## 3. ARCHITECTURE DES TROIS ESPACES

### A. SUPER ADMINISTRATEUR BRODIA

Le super administrateur dispose d'un espace central permettant de :

- Gérer tous les ateliers partenaires.
- Activer, suspendre et administrer les comptes professionnels.
- Gérer la bibliothèque mondiale des modèles de broderie.
- Importer les fichiers DST et EXP.
- Publier les aperçus techniques.
- Publier les mockups commerciaux des vêtements portés.
- Gérer les crédits et les transactions.
- Gérer les offres commerciales.
- Suivre les revenus de BrodIA.
- Consulter les statistiques d'utilisation.
- Identifier les modèles les plus achetés et les plus demandés.
- Suivre les ateliers les plus actifs.
- Gérer le support technique.
- Envoyer des annonces aux ateliers partenaires.
- Gérer les fonctionnalités accessibles selon les offres.
- Superviser la qualité et la disponibilité des modèles.

Le super administrateur doit pouvoir connaître les performances globales de la plateforme sans accéder inutilement aux données personnelles et aux mensurations des clients des ateliers.

### B. ESPACE ADMINISTRATEUR DE L'ATELIER

Chaque atelier dispose d'un espace indépendant et sécurisé.

Il doit pouvoir :

- Enregistrer son atelier.
- Personnaliser son application.
- Gérer ses collaborateurs.
- Ajouter et gérer ses clients.
- Enregistrer leurs mensurations.
- Gérer les commandes de couture.
- Consulter la bibliothèque BrodIA.
- Acheter des fichiers de broderie avec ses crédits.
- Télécharger les modèles achetés.
- Constituer sa propre bibliothèque.
- Publier ses créations personnelles.
- Sélectionner les modèles visibles par ses clients.
- Communiquer avec ses clients.
- Envoyer des photos des vêtements terminés.
- Suivre ses performances commerciales.
- Gérer les paiements, acomptes et soldes de ses commandes.

### C. ESPACE CLIENT FINAL

Le client final est affilié à un atelier spécifique.

Il n'a pas besoin de comprendre la numérisation, les fichiers DST, EXP, les points de broderie ou le fonctionnement des crédits BrodIA.

Son expérience doit être simple, esthétique et orientée vers la commande de vêtements.

Le client peut :

- Découvrir les modèles de couture.
- Explorer les broderies.
- Enregistrer ses modèles préférés.
- Commander une tenue.
- Envoyer une demande personnalisée.
- Préciser ses préférences.
- Échanger avec son atelier.
- Consulter ses commandes.
- Suivre leur état d'avancement.
- Recevoir des notifications.
- Visualiser les photos de ses vêtements terminés.
- Retrouver l'historique de ses commandes.

## 4. APPLICATION PERSONNALISÉE POUR CHAQUE ATELIER

Cette fonctionnalité constitue un élément fondamental de notre stratégie commerciale.

Chaque atelier doit pouvoir personnaliser son application avec :

- Son propre nom commercial.
- Son logo.
- Ses couleurs principales et secondaires.
- Sa photo de couverture.
- Sa description.
- Son adresse.
- Son numéro WhatsApp.
- Ses coordonnées.
- Ses horaires d'ouverture.
- Ses spécialités.
- Ses conditions commerciales.
- Ses propres créations.

Chaque atelier dispose d'un lien unique, par exemple :

brodia.app/atelier/nom-de-latelier

Il s'agit d'un exemple de structure d'URL à adapter au domaine réellement déployé.

L'atelier doit pouvoir partager ce lien avec ses clients par WhatsApp, Facebook, SMS ou QR code.

Lorsqu'un client ouvre le lien, il doit découvrir l'application personnalisée de son atelier, et non une interface générique identique à celle de tous les autres ateliers.

Il doit pouvoir installer cette application sur son téléphone sous forme de PWA, avec le nom et, lorsque le navigateur le permet, le logo de son atelier.

Étudie la mise en place de manifestes PWA dynamiques, de start_url et d'identifiants d'application propres à chaque atelier. Vérifie les contraintes des navigateurs Android et iOS.

L'expérience doit donner au client l'impression d'utiliser l'application officielle de son couturier.

La mention « Propulsé par BrodIA » peut être affichée discrètement.

## 5. DOUBLE CATALOGUE : LA NOUVELLE STRUCTURE FONDAMENTALE

Nous voulons exploiter une bibliothèque mondiale unique, mais proposer plusieurs expériences d'affichage.

Chaque modèle de broderie doit désormais disposer de deux types de visuels.

### Visuel technique

Il représente exclusivement la broderie numérisée.

Il doit permettre de voir :

- La forme exacte du motif.
- Les couleurs.
- Les détails de la broderie.
- Le rendu des points du fichier machine.

Cet aperçu doit provenir du véritable fichier numérisé.

### Visuel commercial porté

Il représente une personne ou un avatar portant un vêtement sur lequel est appliquée la broderie correspondante.

Il doit être esthétique, réaliste et professionnel.

Nous utiliserons une identité visuelle harmonisée, des mannequins cohérents et un environnement de présentation premium BrodIA.

Ces images ont pour objectif d'inspirer les clients et de provoquer des commandes de vêtements.

Il s'agit de simulations commerciales, et non de photographies de vêtements déjà confectionnés.

### Trois modes d'affichage

Dans les paramètres de chaque atelier, ajoute un réglage nommé « Présentation du catalogue client ».

L'atelier pourra choisir :

**Mode 1 : Broderies uniquement**

Les clients voient les motifs de broderie seuls.

**Mode 2 : Tenues portées uniquement**

Les clients voient les mannequins portant les vêtements brodés.

**Mode 3 : Catalogue mixte**

Les clients peuvent basculer entre les deux représentations.

Les changements effectués dans les paramètres de l'atelier doivent être automatiquement répercutés sur son application client.

Il ne faut pas créer deux modèles indépendants pour une même broderie.

Une seule référence BRD doit être associée au fichier machine, à l'aperçu technique et au mockup commercial.

Si un mockup manque, ne présente pas une autre tenue comme si elle correspondait au modèle. Prévois un comportement explicite et un aperçu technique de remplacement.

## 6. GESTION DU CATALOGUE PAR LES ATELIERS

Chaque atelier doit pouvoir décider quels modèles présenter à ses clients.

Prévoir notamment :

- Tous les modèles publiés par BrodIA.
- Uniquement les modèles sélectionnés par l'atelier.
- Uniquement les broderies déjà achetées.
- Les créations personnelles de l'atelier.
- Les collections recommandées.
- Les nouveautés.

Un atelier doit pouvoir présenter un modèle à ses clients sans avoir préalablement acheté le fichier de broderie.

Cela est essentiel pour permettre aux ateliers de constituer un catalogue attractif sans immobiliser leurs crédits.

L'atelier achète le fichier machine uniquement lorsqu'une commande réelle justifie cet achat.

## 7. DIFFÉRENCIATION DES BOUTONS SELON LE TYPE D'UTILISATEUR

Pour un atelier professionnel, la fiche du modèle doit afficher :

- Acheter la broderie.
- Prix en crédits.
- Caractéristiques techniques.
- Télécharger DST.
- Télécharger EXP.
- Ajouter à ma bibliothèque.
- Afficher dans mon catalogue client.

Les téléchargements doivent être réservés aux ateliers disposant des droits correspondants.

Pour un client final, la fiche du même modèle doit afficher :

- Commander ce modèle.
- Personnaliser ma tenue.
- Ajouter aux favoris.
- Partager.

Le client final ne doit jamais voir les boutons d'achat de fichiers machines ni les prix exprimés en crédits BrodIA.

Il commande une prestation de couture auprès de son atelier, et non un produit numérique auprès de BrodIA.

## 8. WORKFLOW COMPLET DE COMMANDE CLIENT

Voici le processus central à implémenter.

### Étape 1 : Découverte

Le client ouvre l'application de son atelier.

Il consulte le catalogue personnalisé.

Il voit les broderies seules ou les tenues portées, selon les paramètres choisis par son atelier.

### Étape 2 : Sélection

Le client clique sur un modèle qui lui plaît.

Il accède à une fiche détaillée présentant le vêtement et/ou le motif de broderie.

Il clique sur « Commander ce modèle ».

### Étape 3 : Personnalisation

Un formulaire simple et élégant lui permet de préciser :

- Le type de vêtement souhaité.
- La couleur du vêtement.
- La couleur de la broderie.
- Le tissu souhaité.
- La quantité.
- L'occasion.
- La date souhaitée.
- Les modifications éventuelles.
- Un message libre.
- Une photo de référence supplémentaire, facultative.

Il peut indiquer s'il fournit lui-même le tissu.

Les champs non indispensables doivent rester facultatifs afin de ne pas décourager la commande.

La référence de la broderie et son aperçu doivent être automatiquement associés à la demande.

### Étape 4 : Mensurations

Si le client est déjà enregistré dans l'atelier, ses mensurations existantes sont associées automatiquement à la commande.

Le client ne doit pas être obligé de ressaisir systématiquement ses mesures.

S'il n'existe pas de mensurations enregistrées, la demande peut tout de même être envoyée.

L'atelier pourra demander un rendez-vous pour prendre les mesures.

### Étape 5 : Transmission

Le client clique sur « Envoyer ma demande à l'atelier ».

L'atelier reçoit immédiatement une nouvelle demande contenant :

- L'identité du client.
- Ses coordonnées.
- La référence de la broderie sélectionnée.
- L'image du vêtement porté.
- L'aperçu technique du motif.
- Les mensurations disponibles.
- Les instructions personnalisées.
- La date souhaitée.
- Les éventuelles pièces jointes.

Une notification apparaît dans le tableau de bord de l'atelier.

### Étape 6 : Traitement par l'atelier

L'atelier examine la demande.

Il peut :

- Accepter.
- Demander des précisions.
- Proposer un autre tissu.
- Proposer un délai.
- Envoyer un devis.
- Refuser avec un motif.
- Demander un acompte.

Le client reçoit une notification dès que l'atelier répond.

La demande initiale ne constitue pas automatiquement une commande ferme. La commande est confirmée lorsque le client et l'atelier se sont accordés sur les conditions.

### Étape 7 : Acquisition de la broderie

Lorsque l'atelier traite la commande, le système vérifie si le fichier machine est déjà disponible dans sa bibliothèque.

Si oui :

- Afficher « Broderie déjà acquise ».
- Autoriser le téléchargement.

Si non :

- Afficher « Broderie à acquérir ».
- Afficher le prix en crédits.
- Proposer l'achat immédiat depuis la fiche de commande.

Une fois acheté, le modèle rejoint définitivement la bibliothèque de l'atelier selon les droits d'utilisation prévus.

Il doit pouvoir être réutilisé pour plusieurs commandes sans être racheté systématiquement.

Ne débite jamais automatiquement les crédits sans autorisation explicite de l'atelier.

Si l'atelier manque de crédits, propose le rechargement.

### Étape 8 : Production

L'atelier télécharge le fichier DST ou EXP compatible avec sa machine.

Il réalise la broderie et confectionne le vêtement.

Il peut mettre à jour l'état de la commande à chaque étape.

### Étape 9 : Finalisation

Lorsque le vêtement est terminé, l'atelier prend une ou plusieurs photographies du résultat réel.

Il les ajoute à la commande et clique sur « Marquer comme terminé ».

Le client reçoit une notification lui permettant de consulter les photos et de savoir que sa tenue est prête.

### Étape 10 : Remise du vêtement

L'atelier indique les modalités de retrait ou de livraison.

Le client peut confirmer la réception.

La commande est archivée dans l'historique et pourra être utilisée pour commander à nouveau un modèle similaire.

## 9. SYSTÈME DE SUIVI DES COMMANDES

Prévoir une interface visuelle permettant de suivre les commandes selon les états suivants :

1. Nouvelle demande.
2. En cours d'étude.
3. En attente de précisions.
4. Devis envoyé.
5. Commande confirmée.
6. En attente d'acompte, si nécessaire.
7. En production.
8. Broderie en cours.
9. Couture en cours.
10. Finitions.
11. Prête à récupérer.
12. Livrée.
13. Annulée ou refusée.

Prévoir des transitions cohérentes entre les états, avec historique des modifications, date et responsable.

Le client doit voir une présentation simplifiée de ces étapes sous forme de chronologie.

L'atelier doit disposer d'un tableau Kanban et d'une vue liste avec filtres.

Prévoir une date de livraison estimée, des commandes prioritaires et une identification des retards.

## 10. GESTION DES CLIENTS ET DES MENSURATIONS

Chaque atelier doit disposer d'un véritable carnet de clientèle numérique.

Pour chaque client :

- Nom et prénom.
- Numéro de téléphone.
- Photo facultative.
- Date d'inscription.
- Mensurations.
- Préférences vestimentaires.
- Historique des commandes.
- Photos des tenues précédentes.
- Notes internes.
- Solde des paiements.
- Date de dernière visite.

Prévoir des fiches de mensurations adaptées aux différents types de vêtements.

Par exemple :

- Tour de poitrine.
- Tour de taille.
- Tour de hanches.
- Largeur d'épaules.
- Longueur de manches.
- Longueur du boubou.
- Tour du cou.
- Longueur du pantalon.
- Tour de cuisse.
- Entrejambe.
- Autres mesures personnalisables.

Les mensurations doivent être modifiables et historisées.

Chaque commande confirmée doit conserver une copie des mesures utilisées au moment de sa réalisation.

L'atelier doit pouvoir enregistrer un client qui n'utilise pas encore l'application, puis lui envoyer un lien d'invitation.

Ne jamais rattacher automatiquement un compte à un dossier client simplement parce qu'un numéro de téléphone correspond. Prévoir une vérification d'identité ou un code d'invitation sécurisé.

Un client peut fréquenter plusieurs ateliers, mais chaque atelier doit disposer de ses propres dossiers et données autorisées.

## 11. MESSAGERIE ET NOTIFICATIONS

Implémente un système de communication directement lié aux commandes.

L'atelier et le client doivent pouvoir échanger :

- Messages textuels.
- Photos.
- Informations sur le tissu.
- Devis.
- Demandes de modification.
- Photos du vêtement terminé.

Prévoir des notifications pour :

- Nouvelle commande.
- Nouveau message.
- Devis reçu.
- Commande confirmée.
- Changement de statut.
- Demande de précisions.
- Retard éventuel.
- Vêtement terminé.
- Disponibilité pour retrait.

Utiliser des notifications internes et des notifications push PWA lorsque cela est possible et autorisé par l'utilisateur.

Prévoir un accès WhatsApp complémentaire, sans rendre WhatsApp obligatoire pour utiliser la plateforme.

## 12. GESTION COMMERCIALE ET FINANCIÈRE

Il faut distinguer strictement deux circuits financiers.

### Circuit BrodIA : Atelier

L'atelier utilise ses crédits BrodIA pour acquérir des broderies et utiliser les fonctionnalités de numérisation selon la tarification existante.

BrodIA perçoit les revenus liés à ses services numériques.

### Circuit Atelier : Client final

Le client paie sa prestation de couture à son atelier.

L'atelier fixe librement :

- Le prix de confection.
- Le coût du tissu.
- Les frais de broderie.
- Les frais de livraison.
- L'acompte.
- Le solde restant.

Ces montants sont exprimés en FCFA ou dans la devise configurée par l'atelier.

Les deux circuits ne doivent jamais être confondus.

Prévoir la gestion des paiements manuels et leur suivi avant d'ajouter, si nécessaire, un système de paiement en ligne spécifique aux ateliers.

Ne pas créer de portefeuille financier ou de mécanisme d'encaissement pour compte de tiers sans étudier les exigences techniques et réglementaires correspondantes.

## 13. TABLEAU DE BORD INTELLIGENT DES ATELIERS

L'atelier doit pouvoir consulter :

- Le nombre total de clients.
- Les nouvelles commandes.
- Les commandes en production.
- Les commandes terminées.
- Les commandes en retard.
- Les demandes en attente.
- Les revenus enregistrés.
- Les acomptes reçus.
- Les soldes à récupérer.
- Les modèles les plus demandés.
- Les clients les plus réguliers.
- Son solde de crédits BrodIA.
- Le nombre de broderies acquises.
- Le taux de transformation des demandes en commandes.

Prévoir une présentation claire, moderne et particulièrement adaptée aux smartphones.

## 14. NOUVEAU PROTOCOLE CHATGPT : CLAUDE CODE

ChatGPT est responsable de :

- L'analyse des photographies originales.
- La numérisation fidèle des broderies.
- La génération des fichiers machines DST et EXP.
- La vérification du mimétisme.
- La prévisualisation des points réels.
- La génération des miniatures.
- La création des mockups commerciaux portés.
- La préparation des packs de publication.

Claude Code est responsable de :

- L'intégration des fichiers.
- La gestion de Supabase.
- La sécurisation des téléchargements.
- La création des fiches commerciales.
- L'association des mockups aux modèles correspondants.
- La publication.
- L'intégration du catalogue dans les espaces ateliers et clients.
- Les tests d'achat et de commande.
- La maintenance et le déploiement.

Conserve ce protocole dans CLAUDE.md et applique-le systématiquement.

## 15. NOUVEAU FORMAT DES PACKS DE MODÈLES

Les prochains packs transmis par ChatGPT pourront contenir :

- BRD-XXX.dst
- BRD-XXX.exp
- original_reference.png
- apercu_points_reels.png
- comparaison_mimetisme.png
- miniature_catalogue.png
- mockup_porte.png
- caracteristiques.json
- import_catalogue.json

Le mockup porté et l'aperçu technique correspondent à la même référence.

Il doit également être possible de transmettre uniquement un nouveau mockup commercial pour enrichir un modèle déjà publié, sans réimporter ses fichiers DST et EXP.

Implémente une fonctionnalité permettant au super administrateur d'ajouter, remplacer et gérer les images commerciales d'un modèle existant.

## 16. PREMIÈRE MISSION : MOCKUP BRD-009

L'image commerciale que je te transmets avec ce prompt correspond au modèle :

**BRD-009 : Fleurons du Sahel.**

C'est le modèle précédemment numérisé et validé par ChatGPT.

Caractéristiques :

- 20 458 points.
- Dimensions proposées : 21,60 × 42 cm.
- Deux couleurs : gris anthracite et cuivre.
- 309 coupes.
- Formats DST et EXP.
- Prix numérique : 2 crédits.

L'image montre un mannequin portant une tenue grise avec les broderies anthracite et cuivre du modèle correspondant.

Tu dois :

1. Retrouver le modèle existant BRD-009.
2. Vérifier sa disponibilité et son état de publication.
3. Associer l'image fournie comme mockup commercial.
4. Conserver l'aperçu technique actuel.
5. Conserver les fichiers machines existants.
6. Ne pas créer de doublon.
7. Ne pas modifier la numérisation validée.
8. Permettre l'affichage du mockup dans le catalogue client.
9. Permettre le basculement vers la broderie seule.
10. Tester la commande de cette tenue depuis l'espace client d'un atelier.

Si BRD-009 n'est pas encore publié, utilise son pack définitif précédemment transmis, sans régénérer ses fichiers machines.

## 17. ARCHITECTURE TECHNIQUE MULTI-TENANT

Conserve l'environnement actuel :

- GitHub.
- Supabase.
- Cloudflare Workers.
- TanStack Start / React.
- PWA.

Projet Supabase : gpplgftpmrdnuyhkqivk.

Dépôt GitHub : saidounafogal-pixel/brodia.

Audite les tables et fonctionnalités existantes avant toute migration.

Les entités nécessaires pourront notamment comprendre :

- ateliers
- atelier_members
- atelier_settings
- atelier_clients
- client_measurements
- atelier_catalogue
- catalogue_items
- catalogue_media
- catalogue_sources
- atelier_purchases
- orders
- order_items
- order_measurement_snapshots
- order_status_history
- order_messages
- order_attachments
- quotations
- payments
- notifications
- push_subscriptions

Ces noms sont indicatifs. Adapte-les à l'architecture existante et évite les doublons de tables.

Utilise des relations cohérentes, des contraintes d'intégrité, des transactions atomiques, des index et des mécanismes d'idempotence pour les opérations critiques.

## 18. SÉCURITÉ ET CONFIDENTIALITÉ

Chaque atelier doit être strictement isolé des autres.

Un atelier ne doit jamais pouvoir consulter :

- Les clients d'un autre atelier.
- Leurs mensurations.
- Leurs commandes.
- Leurs messages.
- Leurs transactions.
- Leurs fichiers privés.

Implémente et teste les politiques RLS Supabase.

Ne te contente jamais de masquer des informations dans l'interface. Les autorisations doivent être contrôlées côté serveur et base de données.

Les fichiers DST et EXP doivent rester dans un stockage privé, accessibles uniquement aux ateliers disposant des droits requis.

Les aperçus commerciaux peuvent être publics.

Les mensurations, photographies personnelles et documents de commande doivent bénéficier d'un stockage sécurisé et d'autorisations appropriées.

Prévoir la suppression des données, la gestion du consentement, les sauvegardes et l'audit des opérations sensibles.

Les clés secrètes ne doivent jamais être exposées au navigateur ou déposées dans GitHub.

## 19. DESIGN ET EXPÉRIENCE UTILISATEUR

L'application doit avoir un niveau de qualité comparable aux meilleurs SaaS professionnels.

Principes essentiels :

- Mobile-first.
- Interface rapide.
- Navigation intuitive.
- Design premium.
- Composants cohérents.
- Images commerciales de qualité.
- Adaptation aux connexions internet faibles.
- Compression des images.
- Chargement progressif du catalogue.
- Compatibilité avec les smartphones Android courants.
- Interface en français.
- Architecture préparée à l'internationalisation.

L'espace client doit être orienté mode et découverte.

Il doit ressembler à une application de catalogue de vêtements haut de gamme, et non à un logiciel technique de broderie.

L'espace atelier doit privilégier la productivité et la simplicité de gestion.

L'espace super administrateur doit privilégier le contrôle global et l'analyse.

## 20. STRATÉGIE D'IMPLÉMENTATION

Ne te limite pas à proposer des idées ou à générer une maquette statique.

Je veux une implémentation réelle, fonctionnelle et connectée à Supabase.

Procède méthodiquement :

**Phase 1 :** Audit de l'existant et identification des fonctionnalités déjà opérationnelles.

**Phase 2 :** Consolidation de l'architecture multi-tenant et des autorisations.

**Phase 3 :** Personnalisation des applications ateliers et installation PWA.

**Phase 4 :** Intégration du double catalogue et des mockups commerciaux.

**Phase 5 :** Gestion des clients et des mensurations.

**Phase 6 :** Workflow complet de demande et de commande de couture.

**Phase 7 :** Intégration de l'achat des broderies depuis les commandes.

**Phase 8 :** Messagerie, notifications et photos de fin de confection.

**Phase 9 :** Gestion commerciale, statistiques et tableaux de bord.

**Phase 10 :** Tests complets, corrections, optimisation et déploiement.

Adapte les phases à ce qui existe déjà et commence par livrer un parcours complet utilisable.

## 21. TESTS OBLIGATOIRES AVANT VALIDATION

Crée un environnement ou des comptes de test permettant de simuler :

- Un super administrateur.
- Deux ateliers indépendants.
- Plusieurs clients.

Teste le scénario suivant de bout en bout :

1. Un atelier configure son logo et son identité.
2. Il partage son lien personnalisé.
3. Un client ouvre l'application.
4. Il consulte le mockup BRD-009.
5. Il envoie une demande de couture.
6. Ses mensurations existantes sont associées à la commande.
7. L'atelier reçoit la notification.
8. Il transmet un devis.
9. Le client confirme.
10. L'atelier achète la broderie si nécessaire.
11. Il télécharge les fichiers machines.
12. Il met à jour les étapes de production.
13. Il ajoute la photographie du vêtement terminé.
14. Le client reçoit sa notification.
15. Le client consulte la photographie.
16. La commande est finalisée.

Teste également :

- L'impossibilité d'accéder aux données d'un autre atelier.
- L'impossibilité de télécharger un fichier machine non acheté.
- L'absence de double débit de crédits.
- La réutilisation d'une broderie déjà acquise.
- Le changement des modes d'affichage du catalogue.
- La personnalisation indépendante des ateliers.
- L'installation PWA sur les appareils compatibles.
- Les erreurs réseau et les cas de données manquantes.

Ne dépense pas les crédits de véritables clients pendant les tests.

## 22. LIVRABLE FINAL

À la fin de chaque phase, présente-moi :

- Les fonctionnalités réellement implémentées.
- Les modifications apportées à la base de données.
- Les captures des interfaces.
- Les résultats des tests.
- Les problèmes rencontrés.
- Les liens permettant de tester les fonctionnalités.
- Les améliorations restantes.

Pousse les modifications nécessaires sur GitHub et vérifie le déploiement Cloudflare.

Ne déclare jamais une fonctionnalité terminée si elle n'est pas effectivement opérationnelle.

L'objectif final est de faire de BrodIA une véritable infrastructure numérique permettant à chaque atelier de couture africain de disposer de sa propre application professionnelle et de développer son activité grâce à la numérisation, au catalogue commercial et à la gestion intelligente de sa clientèle.

Commence maintenant par analyser l'existant, enregistrer cette vision dans la documentation permanente du projet et implémenter progressivement l'ensemble des fonctionnalités.