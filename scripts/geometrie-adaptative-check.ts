/** Tests déterministes des primitives, sans IA ni crédit. */
import assert from "node:assert/strict";
import { mkdirSync,writeFileSync } from "node:fs";
import { developperGeometrie,anneauGeometrie,toleranceAtelier,hypotheseCercle } from "../src/lib/broderie/geometrie-adaptative";
import { lirePlanAtelier } from "../src/lib/broderie/atelier";
import { buildDesign } from "../src/lib/broderie/plan";
import { STITCH } from "../src/lib/broderie/design";
import { writeDST,writeEXP } from "../src/lib/broderie/formats";
import { diagnostiquer } from "../src/lib/broderie/analyse";
type Pt=[number,number];
const tol=toleranceAtelier(.5);
const cercle=(centre:Pt,rayon:number)=>({type:"cercle",centre,rayon});
const segment=(de:Pt,a:Pt)=>({type:"segment",de,a});
const arc=(centre:Pt,rayon:number,depart:number,balayage:number)=>({type:"arc",centre,rayon,depart,balayage});
const c=cercle([100,100],50),p=developperGeometrie(c,tol);
assert(p.length>24);assert.deepEqual(p[0],p.at(-1));
for(let i=1;i<p.length;i++){
  const a=p[i-1]!,b=p[i]!;
  assert(Math.abs(50-Math.hypot((a[0]+b[0])/2-100,(a[1]+b[1])/2-100))<=tol+1e-8);
}
const ellipse=developperGeometrie({type:"ellipse",centre:[100,100],rx:55,ry:20,rotation:30},tol);
for(const [x,y] of ellipse){const a=(x-100)*Math.cos(Math.PI/6)+(y-100)*Math.sin(Math.PI/6),b=-(x-100)*Math.sin(Math.PI/6)+(y-100)*Math.cos(Math.PI/6);assert(Math.abs(a*a/3025+b*b/400-1)<1e-8);}
const demi=developperGeometrie(arc([100,100],20,0,180),tol);
assert(demi.every(q=>q[1]>=100-1e-8));
const capsule={type:"compose",ferme:true,segments:[segment([40,60],[40,140]),arc([60,140],20,180,-180),segment([80,140],[80,60]),arc([60,60],20,0,-180)]};
const cap=developperGeometrie(capsule,tol);
assert.deepEqual(cap[0],cap.at(-1));assert(cap.some(q=>q[0]===40&&q[1]===140));assert(cap.some(q=>q[1]>159));assert(cap.some(q=>q[1]<41));
const vague={type:"compose",segments:[{type:"cubique",de:[20,80],controle1:[40,20],controle2:[60,140],a:[80,80]},{type:"quadratique",de:[80,80],controle:[100,20],a:[120,80]}]};
const v=developperGeometrie(vague,tol);assert(v.some(q=>q[1]<65)&&v.some(q=>q[1]>95));assert.deepEqual(v.at(-1),[120,80]);
const retour=developperGeometrie({type:"cubique",de:[50,50],controle1:[100,50],controle2:[0,50],a:[50,50]},tol);
assert(retour.length>4&&retour.some(q=>q[0]>60)&&retour.some(q=>q[0]<40));
const demiEllipse=developperGeometrie({type:"arc_elliptique",centre:[100,100],rx:30,ry:20,rotation:0,depart:0,balayage:-180},tol);
assert(demiEllipse.every(q=>q[1]<=100+1e-8));
assert.throws(()=>developperGeometrie(arc([0,0],10,0,361),tol));
assert.throws(()=>developperGeometrie(cercle([0,0],-1),tol));
assert.throws(()=>developperGeometrie({type:"compose",segments:[segment([0,0],[10,0]),segment([20,0],[30,0])]},tol));
assert.throws(()=>anneauGeometrie(arc([0,0],10,0,180),tol));
assert.throws(()=>developperGeometrie(cercle([0,0],1e6),1e-8));
const losange:Pt[]=[[40,20],[60,40],[40,60],[20,40],[40,20]];
assert.equal(hypotheseCercle(losange),null);
const octo:Pt[]=Array.from({length:9},(_,i)=>[100+50*Math.cos(i*Math.PI/4),100+50*Math.sin(i*Math.PI/4)]);
assert(hypotheseCercle(octo)); // hypothèse, jamais remplacement sans preuve photographique
const satin=(geometrie:unknown,largeur=2)=>({type:"satin",geometrie,largeur});
const group=(trajets:unknown[])=>({type:"groupe",couleur:"#dedbd1",trajets});
const raw=(elements:unknown[],motifs:unknown[] = [])=>({fabric:"#17213a",elements,motifs});
const plan=lirePlanAtelier(raw([group([satin(c),satin(cercle([100,100],40)),{type:"satin",points:losange,largeur:2}])]),200,200,.5);
assert.equal(plan.elements.length,3);
const legacy=plan.elements[2]!;assert(legacy.type==="polyline");assert.deepEqual(legacy.points,losange);
const t=lirePlanAtelier(raw([group([{type:"tatami",geometrie:c,trous:[cercle([85,100],6),cercle([115,100],6)]}])]),200,200,.5);
const el=t.elements[0]!;assert(el.type==="polygon"&&el.holes?.length===2);assert(el.analytique);
const poses=lirePlanAtelier(raw([{type:"pose",motif:"petale",centre:[50,50],echelle:1,angle:0},{type:"pose",motif:"petale",centre:[150,100],echelle:1,angle:90,miroir:true}],[{nom:"petale",groupes:[{couleur:"#dedbd1",trajets:[{...satin({type:"quadratique",de:[0,0],controle:[10,20],a:[20,20]}),largeurs:[1,3,1]}]}]}]),200,200,.5);
assert.equal(poses.elements.length,2);
for(const e of poses.elements){assert(e.type==="polyline"&&e.atelier?.repetition&&e.atelier.analytique);assert.deepEqual(e.atelier.largeurs,[1,3,1]);}
assert.throws(()=>lirePlanAtelier(raw([group([{...satin(c),points:losange}])]),200,200));
assert.throws(()=>lirePlanAtelier(raw([group([satin(cercle([900,900],20))])]),200,200));
// Une vraie broderie numérique et sa relecture indépendante des deltas DST.
const machine=lirePlanAtelier(raw([group([satin(c,2),satin(cercle([100,100],40),2)])]),200,200,1);
const pat=buildDesign(machine,100,"COURBES","coton").build();
const diagnostic=diagnostiquer(pat);
assert.equal(diagnostic.pointsTropCourts,0);
assert.equal(diagnostic.empilements,0);
assert.equal(diagnostic.pointsFlottants,0);
const dst=writeDST(pat),exp=writeEXP(pat);
let x=0,y=0;const xy:Pt[]=[];
const bit=(n:number,m:number)=>Number(Boolean(n&m));
for(let i=512;i+2<dst.length;i+=3){
  const a=dst[i]!,b=dst[i+1]!,c=dst[i+2]!;if(c===243)break;
  x+=bit(a,1)-bit(a,2)+3*(bit(b,1)-bit(b,2))+9*(bit(a,4)-bit(a,8))+27*(bit(b,4)-bit(b,8))+81*(bit(c,4)-bit(c,8));
  y-=bit(a,128)-bit(a,64)+3*(bit(b,128)-bit(b,64))+9*(bit(a,32)-bit(a,16))+27*(bit(b,32)-bit(b,16))+81*(bit(c,32)-bit(c,16));
  if(!(c&128))xy.push([x,y]);
}
assert.deepEqual(xy,pat.stitches.filter(s=>s[2]===STITCH).map(s=>[s[0],s[1]]));
assert(exp.length>0);
mkdirSync("reference-output",{recursive:true});writeFileSync("reference-output/courbes.dst",dst);writeFileSync("reference-output/courbes.exp",exp);
const path=(q:Pt[])=>q.map(([x,y],i)=>[i?"L":"M",x,y].join(" ")).join(" ");
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240" viewBox="0 0 600 240"><rect width="600" height="240" fill="#17213a"/><g stroke="#dedbd1" fill="none" stroke-width="2">'+
  '<path d="'+path(octo)+'"/><g transform="translate(200 0)"><path d="'+path(p)+'"/><path d="'+path(ellipse)+'"/></g><g transform="translate(420 0)"><path d="'+path(cap)+'"/><path d="'+path(v)+'"/></g></g><g fill="white" font-size="12"><text x="35" y="220">Ancienne approximation</text><text x="235" y="220">Courbes analytiques</text><text x="440" y="220">Capsule et Bézier</text></g></svg>';
writeFileSync("reference-output/geometrie-adaptative.svg",svg);
console.log("Géométrie adaptative : cercle, ellipse, arcs, capsule, Bézier, retour, contours concentriques, trous, poses, losange historique et relecture DST OK");
