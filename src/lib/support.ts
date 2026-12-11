import { z } from "zod";

export const SUPPORT_CATEGORIES = [
  { k: "bug", l: "Problème dans l'app", hint: "Quelque chose ne marche pas comme prévu." },
  { k: "numerisation", l: "Numérisation", hint: "Dessin raté, crédit, résultat décevant." },
  { k: "fichier", l: "Fichier machine", hint: "DST/EXP illisible, broderie qui casse ou se défait." },
  { k: "paiement", l: "Paiement / crédits", hint: "Recharge, crédits non reçus, achat." },
  { k: "compte", l: "Mon compte", hint: "Connexion, profil, données." },
  { k: "suggestion", l: "Suggestion", hint: "Une idée ou un modèle à ajouter." },
  { k: "question", l: "Question", hint: "Besoin d'aide pour utiliser BrodIA." },
  { k: "autre", l: "Autre", hint: "Tout le reste." },
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]["k"];

export const SUPPORT_STATUS = {
  open: { l: "Envoyé", cls: "bg-sky-500/15 text-sky-300" },
  in_progress: { l: "En cours", cls: "bg-violet-500/15 text-violet-300" },
  resolved: { l: "Résolu", cls: "bg-emerald-500/15 text-emerald-300" },
  closed: { l: "Fermé", cls: "bg-white/10 text-muted-foreground" },
} as const;
export type SupportStatus = keyof typeof SUPPORT_STATUS;

export const categorie = (k: string) => SUPPORT_CATEGORIES.find((c) => c.k === k) ?? SUPPORT_CATEGORIES[SUPPORT_CATEGORIES.length - 1]!;

export const MESSAGE_MAX = 2000;
export const TICKETS_PAR_JOUR = 5;
const cles = SUPPORT_CATEGORIES.map((c) => c.k) as [SupportCategory, ...SupportCategory[]];
export const messageSchema = z.string().trim().min(5, "Écrivez au moins quelques mots.").max(MESSAGE_MAX, `${MESSAGE_MAX} caractères maximum.`);
export const nouveauTicketSchema = z.object({
  category: z.enum(cles),
  subject: z.string().trim().min(3, "Donnez un titre court.").max(120, "Titre trop long (120 caractères max)."),
  message: messageSchema,
  context: z.object({ page: z.string().max(200).optional(), userAgent: z.string().max(300).optional() }).default({}),
});
