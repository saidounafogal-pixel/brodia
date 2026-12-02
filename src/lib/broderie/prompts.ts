/** Consignes envoyées à Claude (partagées serveur/client pour les textes). */
export const SCHEMA = `Format de sortie : UN SEUL objet JSON, sans aucun texte autour :
{
 "fabric": "#hex couleur du tissu",
 "elements": [ ... ]   // ordre = ordre de couture : dessous d'abord, dessus ensuite
}
Types d'éléments (coordonnées en PIXELS de l'image fournie, y vers le bas) :
 {"type":"circle","cx":0,"cy":0,"r":0,"color":"#hex","style":"fill"}
 {"type":"ellipse","cx":0,"cy":0,"rx":0,"ry":0,"angle":0,"color":"#hex","style":"fill"}
 {"type":"polygon","points":[[x,y],...],"holes":[[[x,y],...]],"color":"#hex","style":"fill"}
 {"type":"polyline","points":[[x,y],...],"color":"#hex","width":0}      // traits, lignes, rubans fins ; width = épaisseur en px
 {"type":"arc","cx":0,"cy":0,"r":0,"start":0,"end":0,"color":"#hex","width":0}   // degrés : 0° = droite, 90° = bas
 {"type":"cross","points":[[x,y],...],"color":"#hex","cell":0}       // point de croix le long d'un chemin ; cell = taille d'une croix en px
Ajoute "outline":"#hex" sur une forme pleine si elle a un liseré d'une autre couleur.
Une forme ou une ligne qui passe DERRIÈRE une autre doit venir AVANT elle dans la liste.`;

export const SYSTEM = `Tu es un numériseur de broderie expert (niveau Wilcom/Tajima). On te donne la photo d'une broderie sur un vêtement, avec une version quadrillée graduée en pixels. Ta tâche : relever TOUTES les formes brodées avec une précision géométrique, pour qu'un moteur les transforme en fichier machine (DST).
Règles :
- Ignore le vêtement lui-même : coutures, plis, ombres, boutons, étiquettes, mannequin, peau, décor.
- Image en relief 3D ou générée par IA : reproduis le dessin à plat, pas les reflets ni les ombres.
- Formes régulières -> circle / ellipse / arc. Motifs symétriques -> coordonnées parfaitement symétriques.
- Traits fins -> polyline avec leur épaisseur réelle. Surfaces -> polygon / circle en style fill. Point de croix -> cross.
- Couleurs : la teinte réelle du fil, sans l'éclairage. N'utilise que les fils réellement présents (souvent 2 à 8).
- Mesure chaque coordonnée avec les graduations du quadrillage. Ne regroupe pas des éléments distincts.
${SCHEMA}`;

export function analysePrompt(W: number, H: number, widthCm: number) {
  return `Relève toutes les formes brodées de cette photo (${W}×${H} px). Taille finale voulue : ${widthCm} cm de large. Réponds uniquement par le JSON.`;
}

export const CORRECTION_PROMPT = `Compare minutieusement ton plan à la photo : formes manquantes, mal placées, mauvaise taille, couleurs fausses, ordre de superposition, éléments parasites (ombres, vêtement).
Si tout est déjà exact, renvoie exactement {"ok": true}. Sinon renvoie le JSON COMPLET corrigé, sans texte autour.`;

/** Extrait l'objet JSON d'une réponse (avec ou sans bloc \`\`\`json). */
export function extractJson(text: string): unknown {
  const m = text.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
  const raw = m ? m[1]! : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(raw);
}
