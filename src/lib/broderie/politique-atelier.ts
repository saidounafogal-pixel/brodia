/** Politique coût/qualité du parcours Atelier. Tarifs plafond en USD / million de tokens.
 * Pas de repli automatique sur Astra ou Claude. Les prix réellement facturés sont journalisés par l'API. */
export const ATELIER_MODELES = {
  leger: { model:"openai/gpt-5.4-mini", prompt:0.75, completion:4.5 },
  principal: { model:"openai/gpt-5.6-terra", prompt:1, completion:6 },
  reprise: { model:"openai/gpt-6.2-sol", prompt:2, completion:10 },
} as const;
export const ATELIER_MAX_APPELS_DESIGN=19; // jusqu'à 6 emplacements, deux reconstructions + un audit chacun, plus contrôle final
export function politiqueAtelier(kind:"localiser"|"geometrie"|"controle", reprise=false){
  const t=kind==="geometrie"?(reprise?ATELIER_MODELES.reprise:ATELIER_MODELES.principal):ATELIER_MODELES.leger;
  const maxTokens=kind==="geometrie"?(reprise?16000:12000):kind==="localiser"?2400:1800;
  return {...t,maxTokens,provider:{max_price:{prompt:t.prompt,completion:t.completion}}};
}
export function correctionUtile(note:unknown, photoSuffisante:unknown):boolean{
  return photoSuffisante!==false&&typeof note==="number"&&Number.isFinite(note)&&note<8;
}
export function messageAtelier(erreur:string|null):string{
  if(erreur?.startsWith("402"))return "Service de numérisation temporairement indisponible (budget IA). Réessayez après vérification du compte.";
  return "La reconstruction n'a pas abouti. Réessayez avec une photo nette.";
}
