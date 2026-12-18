# BrodIA SaaS v2 — recette et mise en service
- Migration additive, aucune suppression de données existantes; essai de 30 jours pour les ateliers présents au moment du déploiement.
- Prix 5 000 FCFA/mois, délai de grâce 7 jours. Renouvellement par référence de transaction réelle et validation manuelle du super-admin; aucun débit automatique ni commission.
- Annuaire régional opt-in et vérification admin; classement selon livraisons et moyenne d'avis. Aucun atelier fictif.
- Rôles client/professionnel, sélection d'atelier, commande sans doublon, journal financier privé, favoris, avis après livraison.
- Journal financier démarre à la mise en service, pas de reconstitution historique. Export CSV. Les anciens acomptes restent visibles dans les commandes.
- Réaliser avant fusion: npm ci, npx tsc --noEmit, npm test selon scripts existants, npm run build, transaction SQL de recette (scripts/saas-v2-recette.sql).
- Déploiement coordonné migration + frontend. Vérifier inscription email/Google, invitations, modèles portés, achat DST, rôles, commandes, annuaire et finances; vérifier les factures depuis admin. 
- Étapes ultérieures: paiement récurrent automatique (nécessite un prestataire configuré et testé), attribution campagne, classement par délai, exports comptables, notifications d'expiration, contrôles de navigateur réels.
