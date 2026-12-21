import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {basename} from "node:path";
import {redimensionnerDST} from "../src/lib/broderie/redimensionner-dst";
import {STITCH,JUMP,TRIM,COLOR_CHANGE,END,type Pattern} from "../src/lib/broderie/design";
import {writeDST} from "../src/lib/broderie/formats";
import {lireDST,dimensionsDST} from "../src/lib/broderie/lire-dst";

const p:Pattern={name:"TEST",fabric:"#17213a",threads:["#ffffff","#e3b242"],stitches:[[0,0,JUMP],[0,0,STITCH],[30,40,STITCH],[120,5,STITCH],[120,5,TRIM],[120,5,COLOR_CHANGE],[241,100,JUMP],[241,100,STITCH],[250,140,STITCH],[250,140,END]]};
const original=writeDST(p),saved=original.slice();
assert.deepEqual(redimensionnerDST(original,1).bytes,saved);
for(const ratio of [.9,.95,1.05,1.1]){
  const r=redimensionnerDST(original,ratio);
  const decoded=lireDST(r.bytes,p.threads);
  assert.equal(decoded.stitches.filter(s=>s[2]===TRIM).length,1);
  assert.equal(decoded.stitches.filter(s=>s[2]===COLOR_CHANGE).length,1);
  assert.equal(r.points,5);
  const d=dimensionsDST(decoded);
  assert.ok(Math.abs(d.width_mm-25*ratio)<=.11);
  assert.ok(Math.abs(d.height_mm-14*ratio)<=.11);
  assert.deepEqual(original,saved);
}
assert.throws(()=>redimensionnerDST(original,.8));
assert.throws(()=>redimensionnerDST(original,NaN));
assert.throws(()=>redimensionnerDST(original.slice(0,-3),1.1));
const paths=process.argv.slice(2);
if(paths.length)mkdirSync("/tmp/brodia-resize-outputs",{recursive:true});
for(const path of paths){
 const bytes=new Uint8Array(readFileSync(path)),base=redimensionnerDST(bytes,1);
 for(const ratio of [.9,1.1]){
  const r=redimensionnerDST(bytes,ratio);
  assert.ok(Math.abs(r.widthMm-base.widthMm*ratio)<=.11,path);
  assert.ok(Math.abs(r.heightMm-base.heightMm*ratio)<=.11,path);
  assert.equal(r.colors,base.colors,path);
  assert.ok(r.points>=base.points,path);
  writeFileSync("/tmp/brodia-resize-outputs/"+basename(path)+"-"+ratio+".dst",r.bytes);
 }
 console.log(basename(path),base.widthMm,base.heightMm,base.points,base.colors);
}
console.log("Contrôles DST : limites, proportions, couleurs, coupes, fichier original et format OK.");
