# BrodIA 2.1
- Tri par activité, avis, délai moyen et ponctualité (90 jours; au moins trois commandes mesurables pour afficher délai/ponctualité).
- Acquisition UTM par affiliation, rapport agrégé admin. Aucun pixel publicitaire ni dépenses lancées; attribution indicative, non vérifiée.
- Rappel in-app calculé à la connexion du gérant, idempotent par échéance et phase. Pas de tâche cron externe activée.
- Ventilation de trésorerie par mode de paiement, export CSV existant.
- Renouvellement via référence vérifiée manuellement. Chariow récurrent nécessite un produit et une intégration vérifiée pour empêcher tout double paiement.
- Appliquer le SQL dans BRODIA_V21.sql via migration Supabase, enregistrer sa version réelle avant fusion.