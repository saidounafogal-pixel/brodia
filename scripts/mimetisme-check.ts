/** Contrôles déterministes du calque : npx --yes tsx scripts/mimetisme-check.ts */
import assert from "node:assert/strict";
import { corridorPlan, coupeFil, estFil, gainSuffisant, mesureFiable, recouvrement } from "../src/lib/broderie/mimetisme-masque";
const w=100,h=80;
function bande(x0:number,x1:number){
  const m=new Uint8Array(w*h);
  for(let y=10;y<70;y++)for(let x=x0;x<=x1;x++)m[y*w+x]=1;
  return m;
}
const cible=bande(40,44),decale=bande(38,42);
const avant=recouvrement(cible,decale),apres=recouvrement(cible,cible);
assert.equal(apres.score,1);
assert.ok(avant.score<apres.score&&gainSuffisant(avant,apres));
assert.ok(!gainSuffisant(apres,avant));
assert.ok(!mesureFiable(recouvrement(cible,new Uint8Array(w*h))));
assert.ok(estFil([60,35,30],[244,239,230],[[70,40,35]]));
assert.ok(!estFil([240,235,225],[244,239,230],[[70,40,35]]));
assert.ok(estFil([210,207,200],[22,29,60],[[220,220,210]]));
assert.ok(!estFil([35,40,45],[30,35,40],[[40,45,50]]));
const offset=coupeFil(cible,w,h,41,40,1,0,5);
assert.ok(offset!==null&&Math.abs(offset-1)<.6,"L'axe doit se rapprocher du milieu de la bande");
const double=bande(38,39),b=bande(43,44);for(let i=0;i<double.length;i++)double[i]=double[i]||b[i]!;
assert.equal(coupeFil(double,w,h,41,40,1,0,5),null,"Ne pas fusionner deux contours distincts");
assert.equal(coupeFil(cible,w,h,41,40,1,0,1),null,"Ne pas inventer les détails sous-résolus");
console.log("Calque : mesures, correction, contraste, contours multiples et abstention OK");

const corridor=corridorPlan(cible,w,h,12);
assert.equal(corridor[40*w+42],1);
assert.equal(corridor[40*w+52],1);
assert.equal(corridor[40*w+59],0);
assert.equal(corridor[0],0);
console.log("Corridor : les objets éloignés ne faussent pas le calage.");
