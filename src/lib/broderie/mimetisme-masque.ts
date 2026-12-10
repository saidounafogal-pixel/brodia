/** Comparaison binaire de masques. Le score décrit seulement le recouvrement
 * des pixels détectables, jamais une note de qualité machine. */
export type Recouvrement = { score:number; commun:number; photo:number; dessin:number };
export function recouvrement(photo:Uint8Array,dessin:Uint8Array,autres?:Uint8Array):Recouvrement{
  if(photo.length!==dessin.length||(autres&&autres.length!==photo.length))throw Error("Masques incompatibles.");
  let p=0,d=0,c=0;
  for(let i=0;i<photo.length;i++){
    const a=!!photo[i],b=!!(dessin[i]||autres?.[i]);
    if(a)p++;if(b)d++;if(a&&b)c++;
  }
  return {score:p+d?2*c/(p+d):0,commun:c,photo:p,dessin:d};
}
export function mesureFiable(m:Recouvrement):boolean{
  return m.photo>=30&&m.dessin>=30&&m.score>=.35&&m.photo/m.dessin>=.4&&m.photo/m.dessin<=2.5;
}
export function gainSuffisant(avant:Recouvrement,apres:Recouvrement,min=.005):boolean{
  return mesureFiable(avant)&&apres.score>=avant.score+min&&apres.commun>=avant.commun+2;
}
type RGB=[number,number,number];
export const rgb=(hex:string):RGB=>[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
/** Projection chromatique : accepte les pixels entre le tissu et le fil, y compris
 * les bords anticrénelés. Rejette les couleurs sans contraste exploitable. */
export function estFil(pixel:RGB,fond:RGB,fils:RGB[]):boolean{
  const v=pixel.map((x,i)=>x-fond[i]!);
  for(const fil of fils){
    const d=fil.map((x,i)=>x-fond[i]!);
    const n=d.reduce((s,x)=>s+x*x,0);if(n<55*55)continue;
    const t=v.reduce((s,x,i)=>s+x*d[i]!,0)/n;
    if(t<.36||t>1.8)continue;
    const resid=Math.hypot(...v.map((x,i)=>x-t*d[i]!));
    if(resid<=Math.max(24,Math.sqrt(n)*.33))return true;
  }
  return false;
}
