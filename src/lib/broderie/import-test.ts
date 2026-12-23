/** Import de référence dans le navigateur uniquement. Aucun relais serveur ni publication. */
export const MAX_REFERENCE = 8 * 1024 * 1024;
const TYPES = new Set(["image/jpeg","image/png","image/webp"]);
export type MoteurNumerisation = "atelier" | "claude";
/** Décision du fondateur : Atelier seul actif. L'ancienne architecture reste dans le dépôt. */
export function moteurDepuisAdresse(_search:string):MoteurNumerisation {
  return "atelier";
}
/** Appliqué côté serveur avant tout appel fournisseur et tout débit de crédit. */
export function requeteAtelierAutorisee(body:unknown):boolean {
  if(!body || typeof body!=="object")return false;
  const b=body as {moteur?:unknown;kind?:unknown};
  return b.moteur==="atelier" && ["localiser","fils","inventaire","geometrie","controle","echec"].includes(String(b.kind));
}
export function lireReferenceBase64(value:string):Blob {
  const s=value.trim();
  if(s.length>Math.ceil(MAX_REFERENCE/3)*4+128)throw Error("Photo trop lourde (8 Mo maximum).");
  const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(s);
  if(!m)throw Error("Collez une image JPEG, PNG ou WebP encodée en base64.");
  const raw=atob(m[2]!);
  if(raw.length>MAX_REFERENCE||!raw.length)throw Error("Photo vide ou trop lourde.");
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  return new Blob([bytes],{type:m[1]!.toLowerCase()});
}
export async function importerReference(value:string):Promise<File> {
  let blob:Blob;
  const s=value.trim();
  if(s.startsWith("data:"))blob=lireReferenceBase64(s);
  else{
    const url=new URL(s);
    if(url.protocol!=="https:"||url.username||url.password)throw Error("Utilisez une adresse HTTPS sans identifiants.");
    // Pas de proxy : le serveur distant doit autoriser CORS. Aucun cookie ni référent envoyé.
    const response=await fetch(url,{mode:"cors",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:AbortSignal.timeout(15000)});
    if(!response.ok||!response.body)throw Error("Impossible de charger cette image.");
    const mime=(response.headers.get("content-type")??"").split(";")[0]!.trim().toLowerCase();
    if(!TYPES.has(mime))throw Error("Seules les images JPEG, PNG et WebP sont acceptées.");
    if(Number(response.headers.get("content-length"))>MAX_REFERENCE)throw Error("Photo trop lourde.");
    const reader=response.body.getReader(),parts:Uint8Array<ArrayBuffer>[]=[];let total=0;
    try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>MAX_REFERENCE){await reader.cancel();throw Error("Photo trop lourde.");}parts.push(new Uint8Array(value));}}finally{reader.releaseLock();}
    blob=new Blob(parts,{type:mime});
  }
  const img=await createImageBitmap(blob);
  try{if(!img.width||!img.height||img.width*img.height>24000000)throw Error("Dimensions de photo non prises en charge.");}finally{img.close();}
  return new File([blob],"reference-test."+({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp" }[blob.type]??"jpg"),{type:blob.type});
}
