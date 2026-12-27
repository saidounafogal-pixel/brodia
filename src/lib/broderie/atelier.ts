/** Atelier vectoriel : l'IA décrit le fil, le navigateur programme les points.
 * Aucun motif spécifique au vêtement de référence dans ce moteur.
 * Toutes les coordonnées du plan sont en pixels de la photo recadrée.
 */
import type { Pt } from "./geom";
import type { Plan, El } from "./plan";
import { anneauGeometrie, developperGeometrie, toleranceAtelier } from "./geometrie-adaptative";
export type AtelierTrait = { mode: "satin" | "droit"; groupe: string; largeurs?: number[]; analytique?: boolean; repetition?: boolean };

const distance = (a: Pt, b: Pt) => Math.hypot(b[0]-a[0], b[1]-a[1]);
const lerp = (a: number,b: number,t: number) => a+(b-a)*t;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Couleur tolérante : « edddcf », « #EDC » ou « #edddcf » donnent « #edddcf » ; tout le reste est refusé. */
export function couleurHex(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let c = v.trim().toLowerCase().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/.test(c)) c = c.split("").map((x) => x + x).join("");
  return /^[0-9a-f]{6}$/.test(c) ? "#" + c : null;
}
function obj(v: unknown): Record<string,unknown> { if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("Objet atelier invalide."); return v as Record<string,unknown>; }
function pt(v: unknown): Pt { if (!Array.isArray(v) || v.length !== 2 || !finite(v[0]) || !finite(v[1])) throw Error("Coordonnée atelier invalide."); return [v[0],v[1]]; }
function pts(v: unknown,n=2): Pt[] { if (!Array.isArray(v) || v.length<n || v.length>1000) throw Error("Trajet atelier invalide."); return v.map(pt); }
function positive(v:unknown):number {if (!finite(v)||v<=0) throw Error("Largeur atelier invalide."); return v;}
/** Largeur oubliée ou nulle (oubli fréquent de l'IA) : épaisseur standard d'un trait, au lieu de rejeter tout le dessin. */
function largeurOu(v:unknown,defaut:number):number {return finite(v)&&v>0?v:defaut;}
function list(v: unknown, max: number): unknown[] { if (!Array.isArray(v)||v.length>max) throw Error("Liste atelier invalide.");return v; }

export function echantillonnerAtelier(path: Pt[], pas: number): Pt[] {
  if (!(pas>0) || !Number.isFinite(pas) || path.length<2) return [];
  const p:Pt[]=[path[0]!], ds=[0];
  for (const q of path.slice(1)) {const d=distance(q,p.at(-1)!);if(d>1e-7){p.push(q);ds.push(ds.at(-1)!+d);}}
  const total=ds.at(-1)!; if(total<1e-7)return [];
  const n=Math.max(2,Math.ceil(total/pas)+1); if(n>100000)throw Error("Trajet trop long.");
  const out:Pt[]=[];let j=0;
  for(let i=0;i<n;i++){const t=i===n-1?total:i*total/(n-1);while(j<ds.length-2&&ds[j+1]!<t)j++;const f=(t-ds[j]!)/(ds[j+1]!-ds[j]!);out.push([lerp(p[j]![0],p[j+1]![0],f),lerp(p[j]![1],p[j+1]![1],f)]);}
  return out;
}
export function largeurAtelier(profil: number[], t: number): number {
  const u=Math.max(0,Math.min(1,t))*(profil.length-1), i=Math.floor(u);
  return lerp(profil[i]!,profil[Math.min(i+1,profil.length-1)]!,u-i);
}
/** Sous-couche sur l'axe à l'aller (2,1 mm), zigzag perpendiculaire au retour.
 * Pas de retracé raster, ni remplacement arbitraire des filets par un point triple.
 * Une avance de 0,23 mm correspond à un espacement de 0,46 mm sur chaque bord.
 */
export function satinAtelier(path:Pt[], profil:number[], avance=0.23):Pt[]{
  if(!profil.length||profil.some(v=>!Number.isFinite(v)||v<=0))throw Error("Profil satin invalide.");
  const aller=echantillonnerAtelier(path,2.1);
  // Auto Spacing (Wilcom) : une colonne étroite se tasse d'elle-même, on espace donc ses points ;
  // facteur 1,7 sous 0,8 mm de large, 1 à partir de 2 mm.
  const wMax=Math.max(...profil), facteur=wMax>=2?1:wMax<=0.8?1.7:1.7-0.7*(wMax-0.8)/1.2;
  const q=echantillonnerAtelier([...path].reverse(),avance*facteur);
  if(q.length<2)return [];
  const out:Pt[]=[];
  const add=(p:Pt)=>{if(!out.length||distance(p,out.at(-1)!)>0.08)out.push(p);};
  aller.forEach(add);add(q[0]!);
  for(let i=0;i<q.length;i++){
    const a=q[Math.max(0,i-1)]!,b=q[Math.min(q.length-1,i+1)]!,p=q[i]!;
    const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.max(Math.hypot(dx,dy),1e-9);
    const w=Math.max(0.65,Math.min(4,largeurAtelier(profil,1-i/(q.length-1))));
    const off=w/2*(i%2===0?1:-1);add([p[0]-dy/l*off,p[1]+dx/l*off]);
  }
  add(q.at(-1)!);return out;
}

/** JSON compact : des groupes de trajets et des motifs réutilisables avec pose, rotation et miroir.
 * Rejet intégral si un élément est invalide : ne jamais livrer un dessin partiellement lu.
 */
export function lirePlanAtelier(raw:unknown,W:number,H:number,mmParPixel=0.5):Plan {
  const root=obj(raw);
  if(root["suffisant"]===false)throw Error("Aucun motif identifiable dans cette analyse.");
  if(!finite(W)||!finite(H)||W<=0||H<=0)throw Error("Dimensions photo invalides.");
  const fabric=couleurHex(root["fabric"]);
  if(!fabric)throw Error("Couleur du tissu absente.");
  const elements:El[]=[];
  const motifs=new Map<string,unknown[]>();
  for(const v of list(root["motifs"]??[],100)){
    const m=obj(v); if(typeof m["nom"]!=="string"||motifs.has(m["nom"]))throw Error("Motif invalide.");
    motifs.set(m["nom"],list(m["groupes"],500));
  }
  let groupe=0, total=0;
  type T=(p:Pt)=>Pt;
  // Un trajet qui déborde légèrement (≤ 10 %) est ramené dans la photo ; un trajet franchement hors cadre est écarté.
  // Le plan n'est rejeté que si plus d'un trajet sur dix est écarté : une seule erreur de l'IA ne fait plus échouer toute la numérisation.
  let trajets=0, ecartes=0;
  class HorsCadre extends Error {}
  const check=(p:Pt):Pt=>{
    if(!p.every(Number.isFinite))throw Error("Coordonnée atelier invalide.");
    if(p[0]<-W*.1||p[0]>W*1.1||p[1]<-H*.1||p[1]>H*1.1)throw new HorsCadre("Trajet hors de la photo.");
    return [Math.min(W,Math.max(0,p[0])),Math.min(H,Math.max(0,p[1]))];
  };
  let piece=0;
  function ajouter(v:unknown,T:T,scale:number,angle:number,miroir:boolean,repetition=false){
    const g=obj(v), lu=couleurHex(g["couleur"]);
    if(!lu)throw Error("Couleur de fil invalide.");
    const fil:string=lu;
    const id=String(groupe++);
    for(const u of list(g["trajets"],1000)){
      trajets++;
      try{ajouterTrajet(u);}catch(e){if(e instanceof HorsCadre){ecartes++;continue;}throw e;}
    }
    function ajouterTrajet(u:unknown){
      const t=obj(u), type=t["type"], analytique=t["geometrie"]!==undefined;
      if(analytique&&t["points"]!==undefined)throw Error("Deux descriptions du même trajet.");
      const tol=toleranceAtelier(mmParPixel,scale);
      const source=analytique?(type==="tatami"?anneauGeometrie(t["geometrie"],tol):developperGeometrie(t["geometrie"],tol)):pts(t["points"],type==="tatami"?3:2);
      const points=source.map(p=>check(T(p)));
      total+=points.length;
      if(elements.length>=1800||total>30000)throw Error("Motif trop complexe : recadrez une zone.");
      if(type==="tatami"){
        const holes=list(t["trous"]??[],50).map(h=>(Array.isArray(h)?pts(h,3):anneauGeometrie(h,tol)).map(p=>check(T(p))));
        total += holes.reduce((n,h)=>n+h.length,0);
        if(total>30000)throw Error("Motif trop complexe : recadrez une zone.");
        const a=finite(t["angle"])?t["angle"]:45;
        elements.push({type:"polygon",points,color:fil,holes,angle:(miroir?180-a:a)+angle,...(analytique||list(t["trous"]??[],50).some(h=>!Array.isArray(h))?{analytique:true}:{}),...(repetition?{repetition:true}:{}),piece});
      }else if(type==="satin"||type==="droit"){
        const w=largeurOu(t["largeur"],t["type"]==="droit"?1.2:2)*scale;
        if(w>Math.max(W,H)*.1)throw Error("Trait trop large : utiliser un remplissage.");
        const profil=t["largeurs"]===undefined?undefined:list(t["largeurs"],32).map(n=>largeurOu(n,w/scale)*scale);
        if(profil&&(!profil.length||profil.some(n=>n>Math.max(W,H)*.1)))throw Error("Profil invalide.");
        elements.push({type:"polyline",points,color:fil,width:w,atelier:{mode:type,groupe:id,...(profil?{largeurs:profil}:{}),...(analytique?{analytique:true}:{}),...(repetition?{repetition:true}:{})},piece});
      }else throw Error("Type de point inconnu.");
    }
  }
  for(const v of list(root["elements"],1800)){
    const item=obj(v);
    piece++; // une pièce = un élément de premier niveau (groupe ou motif posé) : c'est l'unité qu'on touche pour la retoucher
    if(item["type"]==="groupe")ajouter(item,p=>p,1,0,false);
    else if(item["type"]==="pose"){
      const nom=item["motif"],m=typeof nom==="string"?motifs.get(nom):undefined;
      if(!m)throw Error("Motif répété inconnu.");
      const c=pt(item["centre"]), scale=largeurOu(item["echelle"],1), a=finite(item["angle"])?item["angle"]:0;
      const mir=item["miroir"]===true, rad=a*Math.PI/180, ca=Math.cos(rad),sa=Math.sin(rad);
      const T=(p:Pt):Pt=>{const x=p[0]*scale*(mir?-1:1),y=p[1]*scale;return[c[0]+x*ca-y*sa,c[1]+x*sa+y*ca];};
      for(const g of m)ajouter(g,T,scale,a,mir,true);
    }else throw Error("Élément atelier inconnu.");
  }
  if(ecartes>Math.max(1,trajets*.1))throw Error("Trajet hors de la photo.");
  if(!elements.length)throw Error("Aucune broderie reconnue.");
  if(elements.every(e=>e.color.toLowerCase()===fabric.toLowerCase()))throw Error("La couleur du fil ne se distingue pas du tissu.");
  return {fabric,elements,moteur:"atelier",...(ecartes?{ecartes}:{})};
}

/** Dessin de validation sans fabriquer de points : les mêmes vecteurs que le futur fichier. */
export function dessinAtelier(plan:Plan,W:number,H:number,transparent=false,echelle=1):HTMLCanvasElement{
  const cv=document.createElement("canvas");cv.width=Math.max(1,Math.round(W*echelle));cv.height=Math.max(1,Math.round(H*echelle));
  const g=cv.getContext("2d")!;g.scale(cv.width/W,cv.height/H);
  if(!transparent){g.fillStyle=plan.fabric??"#eeeeee";g.fillRect(0,0,W,H);}
  g.lineJoin="round";g.lineCap="round";
  for(const e of plan.elements){
    if(e.type==="polygon"){
      g.fillStyle=e.color;g.beginPath();
      for(const ring of [e.points,...(e.holes??[])]){g.moveTo(...ring[0]!);for(const p of ring.slice(1))g.lineTo(...p);g.closePath();}
      g.fill("evenodd");
    }else if(e.type==="polyline"&&e.style==="perles"&&e.grille){
      // perles sur grille : une petite perle par case (les croisements sont déjà dessinés par l'autre ligne)
      g.fillStyle=e.color;const r=Math.max(.5,(e.width??1)/2),ry=Math.max(.5,Math.min(e.grille.pas[0],e.grille.pas[1])*.36);
      e.points.forEach((q,i)=>{if(e.grille!.deja[i])return;g.beginPath();g.ellipse(q[0],q[1],r,ry,0,0,Math.PI*2);g.fill();});
    }else if(e.type==="polyline"){
      const profile=e.atelier?.largeurs??[e.width??1];
      const p=e.points;
      if(p.length<2)continue;
      g.strokeStyle=e.color;
      if(profile.length===1){
        g.lineWidth=profile[0]!;g.beginPath();g.moveTo(...p[0]!);
        for(const q of p.slice(1))g.lineTo(...q);
        g.stroke();continue;
      }
      const ds=[0];for(let i=1;i<p.length;i++)ds.push(ds[i-1]!+distance(p[i-1]!,p[i]!));
      const L=ds.at(-1)!;if(!L)continue;
      for(let i=1;i<p.length;i++){
        const a=p[i-1]!,b=p[i]!,len=ds[i]!-ds[i-1]!;
        if(!len)continue;
        const n=Math.max(1,Math.ceil(len/Math.max(.5,(e.width??1)/4)));
        for(let j=0;j<n;j++){
          const t=(ds[i-1]!+len*(j+.5)/n)/L;
          g.lineWidth=largeurAtelier(profile,t);g.beginPath();
          g.moveTo(lerp(a[0],b[0],j/n),lerp(a[1],b[1],j/n));
          g.lineTo(lerp(a[0],b[0],(j+1)/n),lerp(a[1],b[1],(j+1)/n));g.stroke();
        }
      }
    }
  }
  return cv;
}
