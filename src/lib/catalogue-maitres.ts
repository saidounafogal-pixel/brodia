/** Catalogue : fichiers maîtres immuables, formats réellement fournis. */
export const FORMATS_MAITRES=["dst","exp","pes","jef","vp3"] as const;
export type FormatMaitre=typeof FORMATS_MAITRES[number];
export const MARQUES:Record<FormatMaitre,string>={dst:"Tajima / industriel",exp:"Melco / Bernina",pes:"Brother / Baby Lock",jef:"Janome / Elna",vp3:"Pfaff / Husqvarna Viking"};
export const BUCKET_MAITRES="catalogue-maitres";
export const MAX_MAITRE=1_000_000;
export type ManifesteMaitre={type:"maitre-v1";fichiers:Partial<Record<FormatMaitre,{path:string;sha256:string;octets:number}>>};
export function formatsModele(stats:unknown):FormatMaitre[]{
  const s=stats as {source?:unknown;formats?:unknown}|null;
  return s?.source==="maitre-v1" ? FORMATS_MAITRES.filter(f=>Array.isArray(s.formats)&&s.formats.includes(f)) : ["dst","exp"];
}
export const estMaitre=(stats:unknown)=>(stats as {source?:unknown}|null)?.source==="maitre-v1";
export function manifeste(v:unknown):ManifesteMaitre|null{
  const m=v as ManifesteMaitre|null;
  return m?.type==="maitre-v1"&&m.fichiers&&typeof m.fichiers==="object"?m:null;
}
export function lireBase64(s:string):Uint8Array<ArrayBuffer>{
  if(s.length>Math.ceil(MAX_MAITRE/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error("Fichier vide ou trop volumineux (1 Mo maximum).");
  const raw=atob(s);
  if(!raw.length||raw.length>MAX_MAITRE)throw Error("Fichier invalide.");
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
export function verifierFormat(f:FormatMaitre,b:Uint8Array){
  if(!b.length||b.length>MAX_MAITRE)throw Error("Taille de fichier invalide.");
  const signature=new TextDecoder().decode(b.slice(0,8));
  if(f==="pes"&&!signature.startsWith("#PES"))throw Error("Signature PES invalide.");
  if(f==="vp3"&&!signature.startsWith("%vsm%"))throw Error("Signature VP3 invalide.");
  if(f==="jef"&&(b.length<116||new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0,true)>=b.length))throw Error("En-tête JEF invalide.");
  if(f==="exp"&&b.length%2!==0)throw Error("Fichier EXP incomplet.");
}
export function cheminMaitre(id:string,f:FormatMaitre){return id+"/original."+f;}
