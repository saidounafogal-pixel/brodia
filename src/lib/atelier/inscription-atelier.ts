import {agir} from "@/lib/atelier/functions";
import {logoAtelier} from "@/lib/atelier/espace";
import {imageCarreeWebp} from "@/components/atelier/marque";

/**
 * Crée l'atelier dès l'inscription (aucune étape « créer votre atelier » ensuite).
 * Le logo est facultatif : son échec n'empêche pas la création.
 */
/** Atelier inscrit via le QR code d'enrôlement d'un administrateur (lien /pro) : mémorisé le temps de l'inscription, y compris via Google. */
export const CLE_SOURCE="brodia-source";
export function sourceInscription():"terrain"|undefined{try{return sessionStorage.getItem(CLE_SOURCE)==="terrain"?"terrain":undefined;}catch{return undefined;}}

export async function creerAtelierInscription(x:{nom:string;region:string;ville:string;whatsapp:string;logo?:File|null}){
 const source=sourceInscription();
 const r=await agir<{id:string}>({action:"creer",nom:x.nom.trim(),region:x.region,ville:x.ville.trim(),whatsapp:x.whatsapp,...(source?{source}:{})});
 try{sessionStorage.removeItem(CLE_SOURCE);}catch{/* rien */}
 let logoOk=true;
 if(x.logo){try{await logoAtelier({data:{atelier:r.id,image:await imageCarreeWebp(x.logo)}});}catch{logoOk=false;}}
 return {id:r.id,logoOk};
}
