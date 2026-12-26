/** Calage conservateur du plan Atelier sur la photo. Aucun appel réseau, aucun point machine.
 * La mesure ignore les couleurs sans contraste et ne crée ni ne supprime de trajet. */
import { dessinAtelier, largeurAtelier } from "./atelier";
import { hypotheseCercle } from "./geometrie-adaptative";
import type { El, Plan } from "./plan";
import type { Pt } from "./geom";
import { corridorPlan, coupeFil, estFil, gainSuffisant, mesureFiable, recouvrement, rgb } from "./mimetisme-masque";
type Box=[number,number,number,number];
type Ajustement={dx:number;dy:number;sx:number;sy:number;epaisseur:number};
export type InfoMimetisme={calque:string;ecarts?:string;avant?:number;apres?:number;fiable:boolean;ajustements:number;couverture?:number};
const identite:Ajustement={dx:0,dy:0,sx:1,sy:1,epaisseur:1};
const canvas=(w:number,h:number)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c;};
function pixels(c:HTMLCanvasElement){return c.getContext("2d")!.getImageData(0,0,c.width,c.height).data;}
function masque(c:HTMLCanvasElement):Uint8Array{
  const p=pixels(c),m=new Uint8Array(c.width*c.height);
  for(let i=0;i<m.length;i++)m[i]=p[i*4+3]!>=96?1:0;
  return m;
}
function limites(m:Uint8Array,w:number,h:number):Box|null{
  let x0=w,y0=h,x1=-1,y1=-1;
  for(let i=0;i<m.length;i++)if(m[i]){const x=i%w,y=Math.floor(i/w);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  return x1>=x0?[x0,y0,x1,y1]:null;
}
function transformer(elements:El[],a:Ajustement,cx:number,cy:number,W:number,H:number):El[]|null{
  let ok=true;
  const T=([x,y]:Pt):Pt=>{
    const q:Pt=[cx+(x-cx)*a.sx+a.dx,cy+(y-cy)*a.sy+a.dy];
    if(q[0]<0||q[0]>W||q[1]<0||q[1]>H)ok=false;return q;
  };
  const resultat=elements.map((e):El=>{
    if(e.type==="polyline"){
      const f=Math.sqrt(a.sx*a.sy)*a.epaisseur;
      return {...e,points:e.points.map(T),...(e.width===undefined?{}:{width:e.width*f}),
        ...(e.atelier?{atelier:{...e.atelier,...(e.atelier.largeurs?{largeurs:e.atelier.largeurs.map(v=>v*f)}:{})}}:{})};
    }
    if(e.type==="polygon")return {...e,points:e.points.map(T),...(e.holes?{holes:e.holes.map(h=>h.map(T))}:{})};
    ok=false;return e;
  });
  return ok?resultat:null;
}
/** Calque et carte d'écarts : cyan = fil détecté absent du dessin,
 * orange = tracé proposé sans pixel de fil détecté. Les ombres peuvent tromper la mesure. */
export function ajusterMimetisme(photo:HTMLCanvasElement,initial:Plan):{plan:Plan;info:InfoMimetisme}{
  const W=photo.width,H=photo.height,scale=Math.min(1,640/Math.max(W,H));
  const rendu=(elements:El[])=>dessinAtelier({...initial,elements},W,H,true,scale);
  let plan=initial,ajustements=0;
  const c0=rendu(plan.elements),w=c0.width,h=c0.height;
  const sx=w/W,sy=h/H;
  const original=canvas(w,h);original.getContext("2d")!.drawImage(photo,0,0,w,h);
  const p=pixels(original),m0=masque(c0),b=limites(m0,w,h);
  const calque=()=>dessinAtelier(plan,W,H,true).toDataURL("image/png");
  let couverture:number|undefined;
  const neutre=()=>({plan,info:{calque:calque(),fiable:false,ajustements:0,...(couverture===undefined?{}:{couverture})}});
  if(!b)return neutre();
  const marge=Math.max(5,Math.round(Math.max(w,h)*.025));
  const [x0,y0,x1,y1]=[Math.max(0,b[0]-marge),Math.max(0,b[1]-marge),Math.min(w-1,b[2]+marge),Math.min(h-1,b[3]+marge)];
  // Calibre la couleur du tissu sur les pixels proches du fond annoncé, dans le cadre du motif.
  const fondAnnonce=rgb(plan.fabric??"#eeeeee"), fils=[...new Set(plan.elements.map(e=>e.color))].map(rgb);
  if(fils.length>12)return neutre();
  const hist=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];
  let n=0;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x,k=i*4;
    if(m0[i]||Math.hypot(p[k]!-fondAnnonce[0],p[k+1]!-fondAnnonce[1],p[k+2]!-fondAnnonce[2])>90)continue;
    for(let j=0;j<3;j++){const v=p[k+j]!;hist[j]![v]=(hist[j]![v]??0)+1;}n++;
  }
  if(n<30)return neutre();
  const median=(a:Uint32Array)=>{let sum=0;for(let i=0;i<256;i++){sum+=a[i]!;if(sum>=n/2)return i;}return 255;};
  const fond:[number,number,number]=[median(hist[0]!),median(hist[1]!),median(hist[2]!)];
  const cible=new Uint8Array(w*h);
  const corridor=corridorPlan(m0,w,h);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x,k=i*4;cible[i]=corridor[i]&&estFil([p[k]!,p[k+1]!,p[k+2]!],fond,fils)?1:0;
  }
  // Couverture : part du fil visible sur toute la zone du motif (pas seulement près des traits) que le dessin
  // recouvre. Un dessin en simples contours d'un motif plein (point de croix, remplissages) tombe sous 55 %.
  {
    const tout=new Uint8Array(w*h);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*w+x,k=i*4;tout[i]=estFil([p[k]!,p[k+1]!,p[k+2]!],fond,fils)?1:0;}
    const epais=dilater(m0,w,h,Math.max(1,Math.round(Math.max(w,h)*.004)));
    const r=recouvrement(tout,epais);
    if(r.photo>=60)couverture=r.commun/r.photo;
  }
  const avant=recouvrement(cible,m0);
  if(!mesureFiable(avant))return neutre();
  // Chaque essai doit améliorer le recouvrement global. Les transformations sont petites
  // et préservent le nombre, les groupes, les couleurs et l'ordre de couture.
  const deltax=Math.min(3,Math.max(1,Math.round(w*.008)))/sx;
  const deltay=Math.min(3,Math.max(1,Math.round(h*.008)))/sy;
  const variantes:Ajustement[]=[
    ...[-1,0,1].flatMap(dx=>[-1,0,1].filter(dy=>dx||dy).map(dy=>({...identite,dx:dx*deltax,dy:dy*deltay}))),
    {...identite,sx:.97},{...identite,sx:1.03},{...identite,sy:.97},{...identite,sy:1.03},
    {...identite,epaisseur:.85},{...identite,epaisseur:1.15},
  ];
  let courant=avant;
  // Si le modèle a encore polygonisé un cercle, la photo tranche. Une hypothèse
  // n'est jamais une correction en soi. Exiger aussi un gain sur le composant
  // isolé et dans la composition entière ; pas d'arrondi global.
  if(plan.elements.length<=80){
    let essais=0;
    for(let index=0;index<plan.elements.length&&essais<12;index++){
      const e=plan.elements[index]!;
      if(e.type!=="polyline"||!e.atelier||e.atelier.analytique||e.atelier.repetition||(e.atelier.largeurs?.length??1)>1)continue;
      const pts=hypotheseCercle(e.points);
      if(!pts||pts.some(p=>p[0]<0||p[0]>W||p[1]<0||p[1]>H))continue;
      essais++;
      const m=masque(rendu([e])),els=plan.elements.filter((_,i)=>i!==index);
      const autres=masque(rendu(els)),local=corridorPlan(m,w,h,4);
      const cibleLocale=Uint8Array.from(cible,(v,i)=>local[i]&&!autres[i]?v:0);
      const avantLocal=recouvrement(cibleLocale,Uint8Array.from(m,(v,i)=>autres[i]?0:v));
      const arrondi:El={...e,points:pts,atelier:{...e.atelier,analytique:true}};
      const m2=masque(rendu([arrondi]));
      const apresLocal=recouvrement(cibleLocale,Uint8Array.from(m2,(v,i)=>autres[i]?0:v));
      if(!gainSuffisant(avantLocal,apresLocal,.035))continue;
      const proposition={...plan,elements:plan.elements.map((v,i)=>i===index?arrondi:v)};
      const verif=recouvrement(cible,masque(rendu(proposition.elements)));
      if(verif.score>courant.score&&verif.commun>=courant.commun){plan=proposition;courant=verif;ajustements++;}
    }
  }
  function optimiser(indices:number[],local:boolean){
    const ensemble=new Set(indices),groupe=indices.map(i=>plan.elements[i]!);
    const groupeMasque=masque(rendu(groupe)),bb=limites(groupeMasque,w,h);
    if(!bb)return;
    const protege=groupe.some(e=>e.type==="polyline"?(e.atelier?.analytique||e.atelier?.repetition):e.type==="polygon"&&(e.analytique||e.repetition));
    // Une primitive et ses copies ne doivent pas être déformées ou déplacées indépendamment.
    if(local&&protege)return;
    const autres=local?masque(rendu(plan.elements.filter((_,i)=>!ensemble.has(i)))):undefined;
    const base=recouvrement(cible,groupeMasque,autres);
    const aire=groupeMasque.reduce((s,v)=>s+v,0);
    if(aire<15)return;
    let meilleur=base,meilleurs:El[]|null=null;
    for(const a of variantes){
      if(protege&&(a.sx!==a.sy||a.epaisseur!==1))continue;
      const els=transformer(groupe,a,(bb[0]+bb[2])/(2*sx),(bb[1]+bb[3])/(2*sy),W,H);
      if(!els)continue;
      const m=recouvrement(cible,masque(rendu(els)),autres);
      if(m.score>meilleur.score&&m.commun>=meilleur.commun){meilleur=m;meilleurs=els;}
    }
    if(meilleurs&&gainSuffisant(base,meilleur,local?Math.max(.0007,.025*aire/Math.max(1,base.dessin)):.008)){
      const choix=new Map(indices.map((i,j)=>[i,meilleurs![j]!]));
      const proposition={...plan,elements:plan.elements.map((e,i)=>choix.get(i)??e)};
      // Relecture du rendu entier : la composition réelle ne doit pas régresser.
      const verif=recouvrement(cible,masque(rendu(proposition.elements)));
      if(verif.score>courant.score&&verif.commun>=courant.commun){plan=proposition;courant=verif;ajustements++;}
    }
  }
  if(plan.elements.length<=180){
    optimiser(plan.elements.map((_,i)=>i),false);
    const groupes=new Map<string,number[]>();
    plan.elements.forEach((e,i)=>{
      const cle=e.type==="polyline"&&e.atelier?"g:"+e.atelier.groupe:"e:"+i;
      groupes.set(cle,[...(groupes.get(cle)??[]),i]);
    });
    // Sur motif complexe, seul le calage global est permis afin de borner le temps de calcul.
    if(groupes.size>1&&groupes.size<=16)for(const ids of groupes.values())optimiser(ids,true);
  }
  // Relevé fin des axes : seulement pour les trajets suffisamment contrastés,
  // continus et bien résolus. Conserve les sommets anguleux et n'altère pas les profils.
  // Les trajets de forme répétée restent ensemble (pas d'ajustement indépendant).
  if(plan.elements.length<=80){
    const signatures=new Map<string,number>();
    const signature=(e:Extract<El,{type:"polyline"}>)=>{
      const x=e.points.map(p=>p[0]),y=e.points.map(p=>p[1]);
      const l=Math.max(...x)-Math.min(...x),h=Math.max(...y)-Math.min(...y);
      return [e.points.length,Math.round(l/Math.max(1,h)*10),Math.round(Math.hypot(l,h)*scale/5)].join(":");
    };
    for(const e of plan.elements)if(e.type==="polyline"){const s=signature(e);signatures.set(s,(signatures.get(s)??0)+1);}
    let nb=0;
    for(let index=0;index<plan.elements.length&&nb<12;index++){
      const e=plan.elements[index]!;
      if(e.type!=="polyline"||!e.atelier||e.atelier.mode!=="satin"||e.atelier.analytique||e.atelier.repetition||e.points.length<3||signatures.get(signature(e))!==1)continue;
      if(plan.elements.filter(t=>t.type==="polyline"&&t.atelier?.groupe===e.atelier?.groupe).length!==1)continue;
      const profile=e.atelier.largeurs??[e.width??1];
      if(profile.length!==1)continue; // préserve le profil variable d'origine
      const width=largeurAtelier(profile,.5)*scale;
      if(width<1.7||width>15)continue;
      nb++;
      const chemin:Pt[]=[e.points[0]!];
      for(let k=1;k<e.points.length;k++){
        const a=e.points[k-1]!,b=e.points[k]!;
        const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*scale/3));
        for(let j=1;j<=n;j++)chemin.push([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]);
        if(chemin.length>1200)break;
      }
      if(chemin.length<6||chemin.length>1200)continue;
      const normaux:(Pt|null)[]=chemin.map((p,i)=>{
        if(i===0||i===chemin.length-1)return null;
        const a=chemin[i-1]!,b=chemin[i+1]!,u:Pt=[(p[0]-a[0])*sx,(p[1]-a[1])*sy],v:Pt=[(b[0]-p[0])*sx,(b[1]-p[1])*sy];
        const L=Math.hypot(...u)*Math.hypot(...v);
        if(L<1e-5||(u[0]*v[0]+u[1]*v[1])/L<.85)return null;
        const dx=u[0]+v[0],dy=u[1]+v[1],d=Math.hypot(dx,dy);
        return d>1e-5?[-dy/d,dx/d]:null;
      });
      const offsets=chemin.map((p,i)=>{const n=normaux[i];return n?coupeFil(cible,w,h,p[0]*sx,p[1]*sy,n[0],n[1],width):null;});
      if(offsets.filter(o=>o!==null).length<chemin.length*.65)continue;
      const pts=chemin.map((p,i):Pt=>{
        const n=normaux[i],o=offsets[i],a=offsets[i-1],b=offsets[i+1];
        if(!n||o==null||a==null||b==null)return p;
        const d=(a+2*o+b)/4*.8;
        return [p[0]+n[0]*d/sx,p[1]+n[1]*d/sy];
      });
      if(pts.some(p=>p[0]<0||p[0]>W||p[1]<0||p[1]>H))continue;
      const candidat={...plan,elements:plan.elements.map((t,i)=>i===index?{...e,points:pts}:t)};
      const test=recouvrement(cible,masque(rendu(candidat.elements)));
      if(gainSuffisant(courant,test,.0007)){plan=candidat;courant=test;ajustements++;}
    }
  }
  const final=masque(rendu(plan.elements)),apres=recouvrement(cible,final);
  const carte=canvas(w,h),g=carte.getContext("2d")!;
  g.drawImage(original,0,0);
  const im=g.getImageData(0,0,w,h);
  for(let i=0;i<final.length;i++){
    if(!!cible[i]===!!final[i])continue;
    const col=cible[i]?[0,215,255]:[255,100,25],k=i*4;
    for(let j=0;j<3;j++)im.data[k+j]=Math.round(.25*im.data[k+j]!+.75*col[j]!);
  }
  g.putImageData(im,0,0);
  return {plan,info:{calque:calque(),ecarts:carte.toDataURL("image/png"),avant:avant.score,apres:apres.score,fiable:true,ajustements,...(couverture===undefined?{}:{couverture})}};
}

function dilater(m:Uint8Array,w:number,h:number,r:number):Uint8Array{
  const a=new Uint8Array(m.length),o=new Uint8Array(m.length);
  for(let y=0;y<h;y++){let last=-1e9;for(let x=0;x<w;x++){if(m[y*w+x])last=x;if(x-last<=r)a[y*w+x]=1;}last=1e9;for(let x=w-1;x>=0;x--){if(m[y*w+x])last=x;if(last-x<=r)a[y*w+x]=1;}}
  for(let x=0;x<w;x++){let last=-1e9;for(let y=0;y<h;y++){if(a[y*w+x])last=y;if(y-last<=r)o[y*w+x]=1;}last=1e9;for(let y=h-1;y>=0;y--){if(a[y*w+x])last=y;if(last-y<=r)o[y*w+x]=1;}}
  return o;
}
