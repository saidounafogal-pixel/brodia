# BrodIA

Une photo de broderie → un fichier prêt pour la machine à broder (DST, EXP).
Même architecture que MY FSS : **TanStack Start (React) → Worker Cloudflare**, **Supabase** (comptes, crédits, fichiers), application installable (PWA).

## Fonctionnement
1. Le couturier envoie une photo et la recadre sur la broderie, choisit la largeur en cm.
2. `/api/ia` (Worker) débite 1 crédit et relaie la photo + un quadrillage gradué vers **Claude**, en flux continu.
   Claude renvoie le plan des formes en JSON (`src/lib/broderie/prompts.ts`).
3. Dans le téléphone : le moteur (`src/lib/broderie/`) transforme le plan en points (tatami, satin, point de croix,
   points d'arrêt, coupes, regroupement des couleurs), simule le rendu, puis renvoie à Claude la superposition
   et la simulation : **2 passes d'auto-correction**.
4. Écriture des fichiers DST/EXP, enregistrement dans le stockage privé Supabase (`/api/broderie`).
5. Si l'IA échoue ou rend un plan inutilisable, le serveur rend le crédit automatiquement.
Chaque appel IA est journalisé (`ai_calls` : jetons d'entrée/sortie) pour connaître le coût réel par broderie.

## Variables Cloudflare (Worker → Settings → Variables and Secrets)
| Nom | Type | Valeur |
|---|---|---|
| `SUPABASE_URL` | texte | https://gpplgftpmrdnuyhkqivk.supabase.co |
| `SUPABASE_PUBLISHABLE_KEY` | texte | voir `.env` |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret** | Supabase → Project Settings → API Keys → `service_role` / secret |
| `ANTHROPIC_API_KEY` | **secret** | console.anthropic.com → API Keys |
| `CLAUDE_MODEL` | texte (facultatif) | `claude-sonnet-5-5` par défaut, `claude-opus-5-5` pour la précision maximale |

## Réglages modifiables sans toucher au code (table `app_settings`)
- `credits_bienvenue` : crédits offerts à l'inscription (3)
- `passes_correction` : nombre maximum de passes d'auto-correction par broderie (2)

## Développement
    bun install
    npx vite dev --host 127.0.0.1
    bun scripts/engine-check.ts plan.json /tmp/sortie 150   # moteur seul : plan JSON -> DST/EXP

## À venir
Paiement Mobile Money (Chariow, comme MY FSS), tableau de bord admin (coûts IA, ventes), formats PES/JEF.
