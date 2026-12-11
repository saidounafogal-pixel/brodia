import assert from "node:assert/strict";
import { lireReferenceBase64, moteurDepuisAdresse, importerReference, MAX_REFERENCE, requeteAtelierAutorisee } from "../src/lib/broderie/import-test";
for(const search of ["","?test=1","?moteur=claude","?moteur=invalid","?comparatif=1","?moteur=atelier"])assert.equal(moteurDepuisAdresse(search),"atelier");
for(const kind of ["localiser","fils","geometrie","controle"])assert.equal(requeteAtelierAutorisee({kind,moteur:"atelier"}),true);
for(const kind of ["analyse","correction","vectoriser","reconstituer","fiche","autre"])assert.equal(requeteAtelierAutorisee({kind,moteur:"atelier"}),false);
for(const moteur of ["claude",undefined,null])assert.equal(requeteAtelierAutorisee({kind:"geometrie",moteur}),false);
assert.equal(requeteAtelierAutorisee(null),false);
const png="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ2sAAAAASUVORK5CYII=";
const data=lireReferenceBase64("data:image/png;base64,"+png);
assert.equal(data.type,"image/png");
assert.equal(Buffer.from(await data.arrayBuffer()).toString("base64"),png);
assert.throws(()=>lireReferenceBase64("data:image/svg+xml;base64,PHN2Zz4="));
assert.throws(()=>lireReferenceBase64("data:image/png;base64,%%%"));
assert.throws(()=>lireReferenceBase64("data:image/png;base64,"+"A".repeat(Math.ceil(MAX_REFERENCE/3)*4+200)));
await assert.rejects(importerReference("http://example.org/a.jpg"),/HTTPS/);
await assert.rejects(importerReference("https://name:secret@example.org/a.jpg"),/HTTPS/);
let requestOptions:RequestInit|undefined;
const originalFetch=globalThis.fetch, originalBitmap=globalThis.createImageBitmap;
try {
  globalThis.fetch=async(_url,options)=>{requestOptions=options;return new Response(data,{headers:{"content-type":"image/png"}});};
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}} as ImageBitmap);
  const f=await importerReference("https://example.org/image.png");
  assert.equal(f.type,"image/png");
  assert.equal(Buffer.from(await f.arrayBuffer()).toString("base64"),png);
  assert.equal(requestOptions?.credentials,"omit");
  assert.equal(requestOptions?.referrerPolicy,"no-referrer");
  assert.equal(requestOptions?.redirect,"error");
  globalThis.fetch=async()=>new Response("not an image",{headers:{"content-type":"text/html"}});
  await assert.rejects(importerReference("https://example.org/index"),/Seules/);
  globalThis.createImageBitmap=async()=>({width:6000,height:6000,close(){}} as ImageBitmap);
  await assert.rejects(importerReference("data:image/png;base64,"+png),/Dimensions/);
} finally {globalThis.fetch=originalFetch;globalThis.createImageBitmap=originalBitmap;}
console.log("Mode test : choix moteur, import PNG exact, types, limites, confidentialité réseau OK");

import { politiqueAtelier, correctionUtile, messageAtelier, ATELIER_MAX_APPELS_DESIGN } from "../src/lib/broderie/politique-atelier";
assert.equal(politiqueAtelier("localiser").model,"openai/gpt-5.4-mini");
assert.equal(politiqueAtelier("controle").maxTokens,1800);
const principal=politiqueAtelier("geometrie"), reprise=politiqueAtelier("geometrie",true);
assert.equal(principal.model,"openai/gpt-5.6-terra");
assert.equal(reprise.model,"openai/gpt-6-sol");
assert.equal(principal.maxTokens*principal.completion/1e6,0.1584);
assert.equal(reprise.maxTokens*reprise.completion/1e6,0.16);
assert.equal(principal.provider.max_price.completion,13.2);
assert.equal(reprise.provider.max_price.completion,10);
assert.equal(correctionUtile(7,true),true);
assert.equal(correctionUtile(8,true),false);
assert.equal(correctionUtile(null,true),false);
assert.equal(correctionUtile(6,false),true);
assert.equal(correctionUtile(null,false),true);
assert.equal(politiqueAtelier("localiser",true).model,"openai/gpt-5.6-terra");
assert.match(messageAtelier("402 maximum cost"),/budget IA/);
assert.equal(ATELIER_MAX_APPELS_DESIGN,19);
console.log("Politique Atelier économique : sélection, plafonds et correction OK");

import { ameliorerPixels, reprisePossible, erreurEtape } from "../src/lib/broderie/photo-adaptative";
import { lirePlanAtelier } from "../src/lib/broderie/atelier";
import sharp from "sharp";
assert.equal(reprisePossible(null),true,"première réponse insuffisante mais sans erreur fournisseur");
for(const err of ["Réponse tronquée","Failed to fetch","503 unavailable","404 model unavailable","429 rate limit","TimeoutError"])assert.equal(reprisePossible(err),true,err);
for(const err of ["402 budget","401 clé","403 forbidden"])assert.equal(reprisePossible(err),false,err);
assert.match(erreurEtape(new Error("Failed"),"la reconstruction").message,/Connexion interrompue pendant la reconstruction/);
assert.throws(()=>lirePlanAtelier({suffisant:false},480,720),/Aucun motif identifiable/);
const apl=new Uint8ClampedArray(16*16*4).fill(70);
assert.deepEqual(ameliorerPixels(apl,16,16),apl);
assert.throws(()=>ameliorerPixels(apl,30,30),/Dimensions/);
// Véritable traitement de pixels sur des images synthétiques de broderie, compressées et floutées.
// Aucune requête payante et aucun fichier client dans le dépôt.
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="960" viewBox="0 0 720 960"><rect width="720" height="960" fill="#414044"/><g stroke="#8b8075" fill="none" stroke-width="12"><path d="M250 120L250 840M470 120L470 840"/><g id="flower"><ellipse cx="360" cy="250" rx="35" ry="70"/><ellipse cx="360" cy="250" rx="35" ry="70" transform="rotate(60 360 250)"/><ellipse cx="360" cy="250" rx="35" ry="70" transform="rotate(120 360 250)"/></g><use href="#flower" transform="translate(0 250)"/><use href="#flower" transform="translate(0 500)"/></g></svg>');
for(const height of [480,720]){
  const jpeg=await sharp(svg).resize({height}).blur(1.2).jpeg({quality:45}).toBuffer();
  const {data,info}=await sharp(jpeg).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const source=new Uint8ClampedArray(data), original=new Uint8ClampedArray(source);
  const enhanced=ameliorerPixels(source,info.width,info.height);
  assert.equal(enhanced.length,source.length);assert.deepEqual(source,original);
  assert.notDeepEqual(enhanced,source);
  for(let i=3;i<source.length;i+=4)assert.equal(enhanced[i],source[i]);
  const extent=(a:Uint8ClampedArray)=>{let lo=255,hi=0;for(let i=0;i<a.length;i+=4){lo=Math.min(lo,a[i]!);hi=Math.max(hi,a[i]!);}return hi-lo;};
  assert.ok(extent(enhanced)>extent(source),"contraste visible accru");
  console.log("Photo compressée "+info.width+"x"+info.height+" : contraste "+extent(source)+" -> "+extent(enhanced)+", source/repère préservés.");
}
console.log("Reprise photos imparfaites, politique de coût et erreurs réseau : OK");
