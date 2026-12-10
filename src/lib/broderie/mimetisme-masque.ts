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

/** Une coupe perpendiculaire au trajet. Mesure en pixels de travail.
 * Une seule bande doit être visible près de l'axe ; si plusieurs bandes sont plausibles,
 * on s'abstient afin de ne jamais fusionner des contours parallèles. */
export function coupeFil(mask:Uint8Array,w:number,h:number,x:number,y:number,nx:number,ny:number,largeur:number):number|null{
  if(largeur<1.7||largeur>15)return null;
  const rayon=Math.min(11,largeur*.85+2),pas=.5;
  const runs:[number,number][]=[];
  let debut:number|null=null;
  for(let t=-rayon;t<=rayon+1e-6;t+=pas){
    const X=Math.round(x+nx*t),Y=Math.round(y+ny*t);
    if(X<0||X>=w||Y<0||Y>=h)return null;
    const oui=!!mask[Y*w+X];
    if(oui&&debut===null)debut=t;
    if(!oui&&debut!==null){runs.push([debut,t-pas]);debut=null;}
  }
  if(debut!==null)return null; // bord de bande non observé
  const proches=runs.filter(([a,b])=>b>=-largeur*.6&&a<=largeur*.6);
  if(proches.length!==1)return null;
  const [a,b]=proches[0]!;
  if(a<=-rayon+pas||b>=rayon-pas)return null;
  const ep=b-a+pas,centre=(a+b)/2;
  if(ep<largeur*.55||ep>largeur*1.6||Math.abs(centre)>Math.min(2,largeur*.55))return null;
  return centre;
}

/** Distance approchée au plan initial, dans un repère fixe. Écarte les
 * objets éloignés (étiquette, cintre, décor) de la mesure de calage.
 * Ne permet pas de conclure sur les motifs totalement oubliés. */
export function corridorPlan(mask:Uint8Array,w:number,h:number,rayon=12):Uint8Array{
  if(mask.length!==w*h||w<1||h<1)throw Error("Masque invalide.");
  const d=new Float32Array(mask.length);
  for(let i=0;i<d.length;i++)d[i]=mask[i]?0:1e6;
  const diag=Math.SQRT2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    let v=d[i]!;
    if(x>0)v=Math.min(v,d[i-1]!+1);
    if(y>0){v=Math.min(v,d[i-w]!+1);if(x>0)v=Math.min(v,d[i-w-1]!+diag);if(x+1<w)v=Math.min(v,d[i-w+1]!+diag);}
    d[i]=v;
  }
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
    const i=y*w+x;
    let v=d[i]!;
    if(x+1<w)v=Math.min(v,d[i+1]!+1);
    if(y+1<h){v=Math.min(v,d[i+w]!+1);if(x>0)v=Math.min(v,d[i+w-1]!+diag);if(x+1<w)v=Math.min(v,d[i+w+1]!+diag);}
    d[i]=v;
  }
  return Uint8Array.from(d,v=>v<=rayon?1:0);
}
