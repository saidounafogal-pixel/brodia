## BrodIA — règles
- Le moteur de broderie tourne dans le navigateur (`src/lib/broderie/`), le Worker ne fait que relayer Claude : pas de calcul lourd côté Cloudflare.
- Les crédits ne bougent que côté serveur (`start_design`, `refund_design`, table `credit_ledger`) ; la colonne `credits` n'est pas modifiable par les utilisateurs (RLS + droits de colonne).
- Le remboursement d'une analyse ratée est décidé uniquement dans `/api/ia` (jamais sur demande du client).
- Fichiers privés : bucket `designs`, chemin `<user_id>/<design_id>/…`, servis par liens signés.
- Inscription directe sans e-mail de confirmation via `/api/inscription` (clé service côté serveur).
- Tout encodage DST/EXP suit pyembroidery ; vérifier toute modification avec `scripts/engine-check.ts` puis une relecture pyembroidery.
