import "./catalogue-maitres-check";
import "./geometrie-adaptative-check";
import "./mimetisme-check";
/** Régression Atelier : géométrie historique mesurée à la main, jamais utilisée en production.
 * npx tsx scripts/reference-check.ts [DST historique] [dossier sortie]
 * Ne teste pas la reconnaissance de la photo par GPT. */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";
import { lirePlanAtelier } from "../src/lib/broderie/atelier";
import { buildDesign } from "../src/lib/broderie/plan";
import { stats, STITCH, type Pattern } from "../src/lib/broderie/design";
import { diagnostiquer } from "../src/lib/broderie/analyse";
import { writeDST, writeEXP } from "../src/lib/broderie/formats";
import { decouper, fabriquerMorceaux, CADRES } from "../src/lib/broderie/decoupe";
type Pt=[number,number];
type Trajet={type:"satin"|"droit";points:Pt[];largeur:number;largeurs?:number[]};
const elements:{type:"groupe";couleur:string;trajets:Trajet[]}[]=[];
const color="#dedbd1";
const satin=(points:Pt[],largeur:number,largeurs?:number[]):Trajet=>({type:"satin",points,largeur,...(largeurs?{largeurs}:{})});
const droit=(points:Pt[]):Trajet=>({type:"droit",points,largeur:.65});
const group=(...trajets:Trajet[])=>elements.push({type:"groupe",couleur:color,trajets});
const line=(p:Pt[],w:number)=>group(satin(p,w));
function diamond(x:number,y:number,rx:number,ry:number,w:number){
  const p:Pt[]=[[x,y-ry],[x+rx,y],[x,y+ry],[x-rx,y],[x,y-ry]];
  const t:Trajet[]=[];for(let i=0;i<4;i++){const q:Pt[]=[p[i]!,p[i+1]!];t.push(satin(q,w),droit(q));}group(...t);
}
function flower(x:number,y:number,r=5.9){
  const t:Trajet[]=[];for(const a of [-Math.PI/2,0,Math.PI/2,Math.PI]){
    const vx=Math.cos(a),vy=Math.sin(a),root:Pt=[x+vx*.65,y+vy*.65];
    t.push(satin([root,[x+vx*r,y+vy*r]],2.4,[1,2.45,2.7,1.1]),droit([root,[x,y]]));
  }group(...t);
}
function side(sign:number){
  const x=sign*58,outer=x+sign*9.1,inner=x-sign*9.1;
  line([[outer,0],[outer,264]],1.7);line([[outer,0],[inner,17],[inner,264]],1.65);
  for(let i=0;17+i*11.1<259;i++){const y=17+i*11.1;if(y+5.55>264)break;diamond(x,y,5.6,5.45,1.45);if(i%2===0)diamond(x,y,2.2,2.35,.9);else for(const s of [-1,1])line([[x+s*6.5,y-2.6],[x+s*7.2,y],[x+s*6.5,y+2.6]],.95);}
  flower(x,270,6.4);
}
side(-1);
line([[-3.5,26],[-3.5,137]],1.1);line([[3.5,26],[3.5,137]],1.1);
for(let i=0;28.5+i*5.1<137;i++)diamond(0,28.5+i*5.1,2.65,2.55,1);
diamond(0,142.5,3.5,4.5,1.6);
for(const y of [182,243,304])for(const [rx,ry,w] of [[34.5,30.5,2.1],[28.8,25.4,1.65],[14.6,13.3,2.25],[9.4,8.5,2],[4.6,4.15,1.55]] as [number,number,number][])diamond(0,y,rx,ry,w);
for(const y of [212.5,273.5])for(const x of [-27.5,27.5])flower(x,y,6.5);
flower(0,343,4.9);line([[0,343],[0,374]],1.55);diamond(0,386,10.3,10.3,1.85);diamond(0,386,6.3,6.3,1.55);diamond(0,386,2.6,2.6,1.1);side(1);
for(const g of elements)for(const t of g.trajets)t.points=t.points.map(([x,y])=>[x+75,y+5]);
const plan=lirePlanAtelier({suffisant:true,fabric:"#17213a",elements},150,410);
const p=buildDesign(plan,134.2,"REFERENCE_ATELIER","coton").build();
const diagnostic=diagnostiquer(p),a=stats(p);
assert(a.points>10000 && a.points<90000,"Nombre de points plausible");
assert(Math.abs(a.largeur_mm-135.8)<4 && Math.abs(a.hauteur_mm-397.6)<5,"Dimensions");
assert.equal(a.fils.length,1);
assert(a.point_max_mm<=7.5,"Longueur de point");
assert.throws(()=>lirePlanAtelier({suffisant:false},150,410));
assert.throws(()=>lirePlanAtelier({fabric:"#000000",elements:[{type:"groupe",couleur:"#ffffff",trajets:[{type:"satin",points:[[0,0],[1000,0]],largeur:1}]}]},150,410));
const morceaux=fabriquerMorceaux(decouper(plan,134.2,CADRES.find(c=>c.id==="20x30")!),"test","coton");
assert(morceaux.length>=2,"Découpage requis");
for(const m of morceaux){const s=stats(m.pattern);assert(s.largeur_mm<=192 && s.hauteur_mm<=292 || s.largeur_mm<=292 && s.hauteur_mm<=192,"Cadre");}
const reference=process.argv[2]??"docs/reference/BrodAI_Losanges_Complet.dst",out=process.argv[3]??"reference-output";
mkdirSync(out,{recursive:true});writeFileSync(join(out,"atelier.dst"),writeDST(p));writeFileSync(join(out,"atelier.exp"),writeEXP(p));
type RecordDST=[number,number,boolean];
function readDST(data:Uint8Array){
  const records:RecordDST[]=[];let x=0,y=0,points=0,jumps=0,coupes=0,max=0;
  const xy:Pt[]=[];const bit=(v:number,m:number)=>Number(Boolean(v&m));
  for(let i=512;i+2<data.length;i+=3){const a=data[i]!,b=data[i+1]!,c=data[i+2]!;if(c===243)break;if((c&195)===195)throw Error("Référence monochrome attendue");
    const dx=bit(a,1)-bit(a,2)+3*(bit(b,1)-bit(b,2))+9*(bit(a,4)-bit(a,8))+27*(bit(b,4)-bit(b,8))+81*(bit(c,4)-bit(c,8));
    const dy=-(bit(a,128)-bit(a,64)+3*(bit(b,128)-bit(b,64))+9*(bit(a,32)-bit(a,16))+27*(bit(b,32)-bit(b,16))+81*(bit(c,32)-bit(c,16)));
    const jump=!!(c&128);records.push([dx,dy,jump]);x+=dx;y+=dy;if(jump)jumps++;else{points++;xy.push([x,y]);max=Math.max(max,Math.hypot(dx,dy)/10);}
  }
  for(let i=0;i+2<records.length;i++){const [a,b,j]=records[i]!,[c,d,k]=records[i+1]!,[e,f,l]=records[i+2]!;if(j&&k&&l&&a===2&&c===-4&&e===2&&b===f&&d===-2*b)coupes++;}
  const xs=xy.map(q=>q[0]),ys=xy.map(q=>q[1]);
  return {records,stats:{largeur_mm:(Math.max(...xs)-Math.min(...xs))/10,hauteur_mm:(Math.max(...ys)-Math.min(...ys))/10,points,jumps,coupes,max}};
}
function svg(records:RecordDST[],offset:number){
  let x=0,y=0,paths="",last=false;
  for(const [dx,dy,j] of records){const X=x+dx,Y=y+dy;if(!j&&last)paths+=`M${x/10} ${y/10}L${X/10} ${Y/10}`;x=X;y=Y;last=!j;}
  return `<g transform="translate(${offset} 0)"><path d="${paths}" fill="none" stroke="#dedbd1" stroke-width=".24" stroke-linecap="round"/></g>`;
}
const actual=readDST(writeDST(p));
const original=existsSync(reference)?readFileSync(reference):inflateSync(Buffer.from(readFileSync("docs/reference/boubou-marine.dst.zlib.b64","utf8").trim(),"base64"));
assert.equal(createHash("sha256").update(original).digest("hex"),"41ac08dfb60d0092ea41d98c0f7a3b1aefaa68781a74eaae0d43d628b4118f74","Authenticité de la référence");
writeFileSync(join(out,"historique.dst"),original);
const hist=readDST(original);
const rapport={reference:hist?.stats??{largeur_mm:135.8,hauteur_mm:397.6,points:30025,coupes:165,source:"mesures historiques, fichier absent"},atelier:actual.stats,diagnostic,decoupes:morceaux.length,comparaisonBinaire:!!hist};
writeFileSync(join(out,"rapport.json"),JSON.stringify(rapport,null,2));console.log(JSON.stringify(rapport,null,2));
const drawing=`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1200" viewBox="-80 -215 320 430"><rect x="-80" y="-215" width="320" height="430" fill="#17213a"/><text x="0" y="-204" fill="white" font-size="5" text-anchor="middle">${hist?"DST historique":"Référence absente"}</text><text x="160" y="-204" fill="white" font-size="5" text-anchor="middle">Atelier sécurisé</text>${hist?svg(hist.records,0):""}${svg(actual.records,160)}</svg>`;
await sharp(Buffer.from(drawing)).png().toFile(join(out,"comparaison.png"));

// Un résultat de référence n’est acceptable que si le contrôle machine le confirme aussi.
assert.equal(diagnostic.empilements,0,"Aucun empilement critique après quantification");
assert.equal(diagnostic.pointsTropCourts,0,"Aucun point court après quantification");
assert.equal(diagnostic.pointsFlottants,0,"Aucun point flottant");
assert.equal(diagnostic.sautsNonCoupes,0,"Aucun saut long sans coupe");
assert(diagnostic.arretsManquants<=5,"Points d’arrêt à vérifier");
