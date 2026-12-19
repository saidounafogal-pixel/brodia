# BrodIA 2.2

Migration `20261218200000_brodia_v22.sql`, appliquée sur Supabase le 19 décembre 2026. Elle est additive : aucune donnée n'est supprimée.

## Finances
- **Dépenses :**
  - chaque dépense porte une catégorie obligatoire (tissu, fil, fournitures, électricité, salaires, loyer, transport, matériel, autre) ;
  - elle peut être rattachée à une commande ; la marge d'une commande vaut alors son prix moins les dépenses rattachées.
- **Corrections traçables :** une dépense ou une recette annulée reste au journal, avec son motif, sa date et son auteur. Un paiement de commande se corrige par un remboursement.
- **Écran Finances :**
  - périodes jour, semaine et mois ;
  - chiffre d'affaires confirmé, encaissements, dépenses, flux net, résultat estimé et reste à encaisser ;
  - ventilation espèces, Mobile Money, virement ;
  - soldes dus par client, avec une relance WhatsApp ;
  - marges par commande ;
  - reçus imprimables ;
  - rapport PDF (impression du navigateur) et export CSV.

## Atelier
- **Fermeture temporaire :** `ateliers.accepte_commandes`, avec un message pour les clients. Un trigger bloque côté serveur les commandes créées depuis l'application client (celles qui ont `requete_catalogue`). L'atelier peut toujours saisir ses propres commandes.
- **Statistiques d'acquisition côté gérant :** clients venus par BrodIA (`origine='brodia'`), commandes, livraisons, montants encaissés.
- **Planning de production :** les commandes confirmées sont regroupées par semaine de livraison promise, avec une section « En retard ».
- **Import des anciens clients :**
  - copier-coller, 500 clients par lot ;
  - fiches créées sans compte : aucun rattachement automatique par téléphone ;
  - les numéros déjà présents dans l'atelier sont ignorés.

## Annuaire
- **Nouvelles données affichées :**
  - disponibilité ;
  - livraisons des 30 derniers jours ;
  - délai médian de première réponse (au moins 3 commandes sur 90 jours) ;
  - badge « Nouveau » pour un atelier de moins de 60 jours.
- **Tri « Recommandés » par défaut.** Le score additionne :
  - l'activité récente ;
  - les livraisons mesurées ;
  - les avis (pondérés par leur nombre) ;
  - la ponctualité ;
  - la réactivité ;
  - un bonus pour les nouveaux ateliers.

  Les ateliers complets sont affichés en dernier.

## Volontairement non activé
- **Commission sur les clients apportés :** à décider avec des données réelles.
- **Abonnement annuel.**
- **Prélèvement automatique de l'abonnement :** il faut d'abord un produit Chariow récurrent vérifié.
- **Rendez-vous de prise de mensurations.**

## Recette
Les tests ont été faits en SQL, dans des transactions annulées à la fin :
- une dépense sans catégorie est refusée ;
- une annulation exige un motif ; une double annulation est refusée ; l'opération annulée est conservée ;
- un import ignore les doublons et ne lie aucun compte ;
- un atelier fermé bloque la commande d'un client, puis l'accepte une fois rouvert ;
- un utilisateur extérieur à l'atelier est refusé.

# BrodIA 2.3 (19 décembre 2026)

Migration `20261219120000_brodia_v23.sql`.

- **Fiche client centrale :**
  - en-tête avec WhatsApp, appel et messages ;
  - une carte « Mensurations » qui ouvre un panneau complet (consulter, modifier, supprimer) ;
  - les commandes en cours, chacune avec sa feuille de route ;
  - la messagerie du client.
- **Mesures configurables par l'atelier** (`ateliers.mesures_config`) :
  - mesures standard masquées, mesures personnalisées (clés `perso_*`) ;
  - prise de mesures pas à pas ou en saisie rapide ;
  - modifier crée une nouvelle version ;
  - une fiche liée à une commande ne peut pas être supprimée.
- **Messagerie atelier et client :**
  - `commande_messages.client_id`, la commande devient facultative ;
  - nouveau type `localisation` ;
  - action `message_client`, notifications dans les deux sens ;
  - le client a un onglet « Mon atelier » : profil, carte, itinéraire, messages.
- **Localisation de l'atelier** (`ateliers.latitude` et `longitude`) :
  - enregistrée depuis les réglages, envoyée en un geste depuis la fiche client ;
  - carte sur fond sombre CARTO (données OpenStreetMap) ;
  - itinéraire routier calculé par le service public OSRM, avec repli sur une ligne directe ;
  - lien vers Google Maps.
- **Feuille de route en 3 étapes : Reçue, En confection, Terminée.** Les 13 statuts restent en base. Actions de l'atelier :
  - « Commencer la confection » ;
  - « Terminer la commande », avec un message envoyé au client ;
  - « Marquer comme livrée ».

  Nouvelles transitions vers `production` (depuis une demande, gérant seulement) et vers `prete` (depuis la confection). Les options détaillées (devis, acompte, étapes) restent accessibles sous un volet replié.
