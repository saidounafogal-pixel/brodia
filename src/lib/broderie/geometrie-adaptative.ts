/** Géométrie analytique Atelier. Les primitives explicites sont développées une seule fois
 * en polylignes à erreur bornée, communes à la validation, la couture et la découpe.
 * Aucun lissage implicite des anciennes polylignes et aucun code fourni par l'IA. */
import type { Pt } from "./geom";
const MAX=2048;
const dist=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a:Pt,b:Pt,t=.5):Pt=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function num(v:unknown):number{
  if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>1e6)throw Error("Paramètre géométrique invalide.");
  return v;
}
function point(v:unknown):Pt{
  if(!Array.isArray(v)||v.length!==2)throw Error("Point géométrique invalide.");
  return [num(v[0]),num(v[1])];
}
function objet(v:unknown):Record<string,unknown>{
  if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Primitive invalide.");
  return v as Record<string,unknown>;
}
function rayon(v:unknown){const x=num(v);if(x<=0)throw Error("Rayon invalide.");return x;}
function ajout(out:Pt[],p:Pt){if(out.length>=MAX)throw Error("Courbe trop complexe.");out.push(p);}
function distanceSegment(p:Pt,a:Pt,b:Pt):number{
  const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
  const t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0;
  return dist(p,[a[0]+t*dx,a[1]+t*dy]);
}
function bezier(c:Pt[],tol:number):Pt[]{
  const out:Pt[]=[c[0]!];
  function subdiviser(p:Pt[],profondeur:number){
    const a=p[0]!,b=p.at(-1)!;
    const erreur=Math.max(...p.slice(1,-1).map(q=>distanceSegment(q,a,b)));
    // La longueur du polygone de contrôle empêche de perdre un retour sur lui-même.
    const longueur=p.slice(1).reduce((s,q,i)=>s+dist(p[i]!,q),0);
    if(erreur<=tol&&longueur-dist(a,b)<=tol){ajout(out,b);return;}
    if(profondeur>=18)throw Error("Courbe trop complexe.");
    let row=p;const left=[a],right=[b];
    while(row.length>1){row=row.slice(1).map((q,i)=>mix(row[i]!,q));left.push(row[0]!);right.unshift(row.at(-1)!);}
    subdiviser(left,profondeur+1);subdiviser(right,profondeur+1);
  }
  subdiviser(c,0);return out;
}
function primitive(v:unknown,tol:number):Pt[]{
  const g=objet(v),type=g["type"];
  if(type==="segment")return [point(g["de"]),point(g["a"])];
  if(type==="quadratique")return bezier([point(g["de"]),point(g["controle"]),point(g["a"])],tol);
  if(type==="cubique")return bezier([point(g["de"]),point(g["controle1"]),point(g["controle2"]),point(g["a"])],tol);
  if(type!=="cercle"&&type!=="ellipse"&&type!=="arc"&&type!=="arc_elliptique")throw Error("Primitive géométrique inconnue.");
  const c=point(g["centre"]),circulaire=type==="cercle"||type==="arc";
  const rx=rayon(circulaire?g["rayon"]:g["rx"]),ry=circulaire?rx:rayon(g["ry"]);
  const angle=(circulaire?0:num(g["rotation"]??0))*Math.PI/180;
  const depart=num(g["depart"]??0)*Math.PI/180;
  const complet=type==="cercle"||type==="ellipse";
  const balayage=complet?360:num(g["balayage"]);
  if(!balayage||Math.abs(balayage)>360)throw Error("Balayage invalide.");
  const amplitude=balayage*Math.PI/180,r=Math.max(rx,ry);
  // Erreur de corde majorée par r * delta² / 8, valable aussi pour une ellipse tournée.
  const pas=Math.min(Math.PI/12,Math.sqrt(8*tol/r));
  const n=Math.max(2,Math.ceil(Math.abs(amplitude)/pas));
  if(n>=MAX)throw Error("Courbe trop complexe.");
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const out:Pt[]=Array.from({length:n+1},(_,i)=>{
    const t=depart+amplitude*i/n,x=rx*Math.cos(t),y=ry*Math.sin(t);
    return [c[0]+x*cos-y*sin,c[1]+x*sin+y*cos];
  });
  if(complet||Math.abs(balayage)===360)out[n]=[...out[0]!];
  return out;
}
/** Tolérance dans le repère de la primitive, après prise en compte de l'échelle de pose.
 * 0,1 mm est une cible géométrique et non un espacement de piqûres. */
export function toleranceAtelier(mmParPixel:number,pose=1):number{
  if(!Number.isFinite(mmParPixel)||mmParPixel<=0||!Number.isFinite(pose)||pose<=0)throw Error("Échelle géométrique invalide.");
  return Math.min(.2,.1/mmParPixel)/pose;
}
/** écart de raccord soudé, en multiples de la tolérance (≈ 1,5 mm à l'échelle habituelle) */
export const RACCORD_MAX=15;
export function developperGeometrie(raw:unknown,tol:number):Pt[]{
  if(!Number.isFinite(tol)||tol<=0)throw Error("Tolérance invalide.");
  const g=objet(raw);
  if(g["type"]!=="compose")return primitive(g,tol);
  const segments=g["segments"];
  if(!Array.isArray(segments)||!segments.length||segments.length>128)throw Error("Trajet composé invalide.");
  // Extrémité oubliée par l'IA dans un trajet enchaîné : « de » manquant = fin du morceau précédent,
  // « a » manquant = début du morceau suivant (ou du premier si le contour est fermé). Rien n'est inventé.
  const morceaux=segments.map(x=>(x&&typeof x==="object"&&!Array.isArray(x)?{...(x as Record<string,unknown>)}:x));
  morceaux.forEach((m,i)=>{
    if(!m||typeof m!=="object"||Array.isArray(m))return;
    const r=m as Record<string,unknown>;
    if(r["type"]==="cercle"||r["type"]==="arc"||r["type"]==="ellipse")return;
    const suiv=morceaux[i+1]??(g["ferme"]===true?morceaux[0]:undefined), prec=morceaux[i-1];
    const finPrec=prec&&typeof prec==="object"?(prec as Record<string,unknown>)["a"]:undefined;
    // segment écrit avec un seul point qui ne prolonge pas le précédent : ce point est l'arrivée, le départ est la fin du précédent
    if(r["type"]==="segment"&&r["a"]===undefined&&Array.isArray(r["de"])&&Array.isArray(finPrec)){
      const de=r["de"] as number[], f=finPrec as number[];
      if(Math.hypot((de[0]??0)-(f[0]??0),(de[1]??0)-(f[1]??0))>tol*RACCORD_MAX){r["a"]=de;r["de"]=finPrec;}
    }
    if(r["a"]===undefined&&suiv&&typeof suiv==="object"&&Array.isArray((suiv as Record<string,unknown>)["de"]))r["a"]=(suiv as Record<string,unknown>)["de"];
    if(r["de"]===undefined&&prec&&typeof prec==="object"&&Array.isArray((prec as Record<string,unknown>)["a"]))r["de"]=(prec as Record<string,unknown>)["a"];
  });
  const out:Pt[]=[];
  for(const s of morceaux){
    const p=primitive(s,tol);
    if(out.length){
      // Tolérance de raccord bornée à la précision de la courbe ; ne crée pas de liaison visible.
      // Les extrémités calculées à la main par l'IA ne tombent jamais exactement au même point :
      // un petit écart est soudé (le point suivant rejoint le précédent), un vrai trou reste refusé.
      const ecart=dist(out.at(-1)!,p[0]!);
      if(ecart>tol*RACCORD_MAX)throw Error("Raccord géométrique discontinu.");
      for(const q of p.slice(1))ajout(out,q);
    }else for(const q of p)ajout(out,q);
  }
  if(g["ferme"]===true){
    if(dist(out[0]!,out.at(-1)!)>tol)throw Error("Contour composé non fermé.");
    out[out.length-1]=[...out[0]!];
  }
  return out;
}
export function anneauGeometrie(raw:unknown,tol:number):Pt[]{
  const p=developperGeometrie(raw,tol);
  if(p.length<4||dist(p[0]!,p.at(-1)!)>tol)throw Error("Surface analytique non fermée.");
  return p.slice(0,-1);
}

/** Hypothèse seulement : un polygone régulier à 8 sommets ou plus peut être un
 * cercle mal décrit OU un vrai polygone. Ne jamais l'appliquer sans preuve pixel.
 * Les losanges, étoiles, polylignes ouvertes et échantillonnages ambigus sont exclus. */
export function hypotheseCercle(path:Pt[],tol=.15):Pt[]|null{
  if(path.length<9||path.length>65||dist(path[0]!,path.at(-1)!)>.01)return null;
  const p=path.slice(0,-1),n=p.length;
  const c:Pt=[p.reduce((s,q)=>s+q[0],0)/n,p.reduce((s,q)=>s+q[1],0)/n];
  const rs=p.map(q=>dist(q,c)),r=rs.reduce((s,v)=>s+v,0)/n;
  if(r<4||rs.some(v=>Math.abs(v-r)>r*.035))return null;
  const a=p.map(q=>Math.atan2(q[1]-c[1],q[0]-c[0]));
  const d=a.map((v,i)=>Math.atan2(Math.sin(a[(i+1)%n]!-v),Math.cos(a[(i+1)%n]!-v)));
  const signe=Math.sign(d[0]!);
  if(!signe||d.some(v=>Math.sign(v)!==signe||Math.abs(Math.abs(v)-2*Math.PI/n)>.25*2*Math.PI/n))return null;
  return developperGeometrie({type:"arc",centre:c,rayon:r,depart:a[0]!*180/Math.PI,balayage:signe*360},tol);
}
