// Une campagne est un identifiant déclaré par l'URL, pas une preuve de paiement ni un cookie publicitaire.
const valide=(v:string|null)=>v&&/^[a-zA-Z0-9_-]{1,80}$/.test(v)?v:undefined;
export function memoriserCampagne(){try{const c=valide(new URLSearchParams(location.search).get("utm_campaign"));if(c)sessionStorage.setItem("brodia-campagne",c);}catch{/* stockage indisponible */}}
export function campagneCourante(){try{memoriserCampagne();return valide(sessionStorage.getItem("brodia-campagne"));}catch{return undefined;}}
