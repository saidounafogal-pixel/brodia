/** Redimensionnement proportionnel d'un DST maître (coordonnées en 0,1 mm).
 * Un DST ne contient pas les objets de remplissage : on conserve ses points,
 * son ordre et ses coupes. Plage volontairement limitée, sans rééchantillonnage
 * de la densité ni modification du fichier original. */
import { STITCH, JUMP } from "./design";
import { dstRecord } from "./formats";
import { MAX_MAITRE } from "../catalogue-maitres";

export const MIN_DST = 0.9;
export const MAX_DST = 1.1;
const bit = (n: number, m: number) => Number(Boolean(n & m));
type RecordDST = { x: number; y: number; kind: "stitch" | "jump" | "color" | "end"; raw: number[] };
function records(bytes: Uint8Array): RecordDST[] {
  if (bytes.length < 518 || bytes.length > MAX_MAITRE || String.fromCharCode(...bytes.subarray(0, 3)) !== "LA:") throw Error("Fichier DST invalide.");
  const out: RecordDST[] = [];
  for (let i = 512; i + 2 < bytes.length; i += 3) {
    const a = bytes[i]!, b = bytes[i + 1]!, c = bytes[i + 2]!;
    const raw = [a,b,c];
    if (a === 0 && b === 0 && c === 0xf3) { out.push({ x:0,y:0,kind:"end",raw }); return out; }
    if ((c & 3) !== 3 || ((c & 0x40) && (c & 0xc3) !== 0xc3)) throw Error("Commande DST non prise en charge pour le redimensionnement.");
    const x = bit(a,1)-bit(a,2)+3*(bit(b,1)-bit(b,2))+9*(bit(a,4)-bit(a,8))+27*(bit(b,4)-bit(b,8))+81*(bit(c,4)-bit(c,8));
    const y = -(bit(a,128)-bit(a,64)+3*(bit(b,128)-bit(b,64))+9*(bit(a,32)-bit(a,16))+27*(bit(b,32)-bit(b,16))+81*(bit(c,32)-bit(c,16)));
    const kind = (c & 0xc3) === 0xc3 ? "color" : c & 0x80 ? "jump" : "stitch";
    if (kind === "color" && (x || y)) throw Error("Commande de changement de fil non standard.");
    out.push({x,y,kind,raw});
  }
  throw Error("Fichier DST incomplet.");
}

export function redimensionnerDST(bytes: Uint8Array, ratio: number) {
  if (!Number.isFinite(ratio) || ratio < MIN_DST - 1e-9 || ratio > MAX_DST + 1e-9) throw Error("Pour ce DST maître, choisissez une taille entre 90 et 110 %.");
  const rs = records(bytes);
  let x=0,y=0,xx=0,yy=0, x0=0,y0=0,x1=0,y1=0, sx0=Infinity,sy0=Infinity,sx1=-Infinity,sy1=-Infinity, points=0,colors=0;
  const body: number[] = [];
  function emit(dx:number,dy:number,kind:number, raw?:number[]) {
    xx+=dx; yy+=dy;
    x0=Math.min(x0,xx); x1=Math.max(x1,xx); y0=Math.min(y0,yy); y1=Math.max(y1,yy);
    if (kind===STITCH) {
      points++; sx0=Math.min(sx0,xx); sx1=Math.max(sx1,xx); sy0=Math.min(sy0,yy); sy1=Math.max(sy1,yy);
    }
    body.push(...(raw??dstRecord(dx,dy,kind)));
  }
  for(let i=0;i<rs.length;i++){
    const r=rs[i]!;
    if(r.kind==="end"||r.kind==="color"){body.push(...r.raw);if(r.kind==="color")colors++;continue;}
    // Une coupe Tajima est codée comme trois petits sauts à somme nulle.
    // Garder leurs deltas physiques exactement (ne pas réduire les coupes).
    const q=rs[i+1],s=rs[i+2];
    if(r.kind==="jump"&&q?.kind==="jump"&&s?.kind==="jump"&&r.x===s.x&&r.y===s.y&&q.x===-2*r.x&&q.y===-2*r.y&&Math.max(Math.abs(r.x),Math.abs(r.y))<=4){
      for(const t of [r,q,s])emit(t.x,t.y,JUMP,t.raw);
      i+=2;continue;
    }
    x+=r.x;y+=r.y;
    const tx=Math.round(x*ratio),ty=Math.round(y*ratio);
    const dx=tx-xx,dy=ty-yy;
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/121));
    const startX=xx,startY=yy;
    for(let k=1;k<=n;k++){
      emit(startX+Math.round(dx*k/n)-xx,startY+Math.round(dy*k/n)-yy,r.kind==="jump"?JUMP:STITCH);
    }
  }
  if(points<2||!Number.isFinite(sx0)||sx1<=sx0||sy1<=sy0||Math.max(-x0,x1,-y0,y1)>99999||body.length+512>MAX_MAITRE)throw Error("Dimensions ou taille du DST hors limites.");
  const stats={widthMm:(sx1-sx0)/10,heightMm:(sy1-sy0)/10,points,colors};
  if(ratio===1)return {bytes, ...stats};
  // Conserver les métadonnées éventuelles (couleurs, auteur, etc.) et réécrire
  // les champs machine avec les extents réels, calculés à partir des commandes.
  const pad=(v:number,n:number)=>String(Math.abs(v)).padStart(n," ");
  const signed=(v:number)=>(v>=0?"+":"-")+pad(v,5);
  const fields:Record<string,string>={ST:pad(body.length/3,7),CO:pad(colors,3),"+X":pad(x1,5),"-X":pad(x0,5),"+Y":pad(y1,5),"-Y":pad(y0,5),AX:signed(xx),AY:signed(-yy),MX:signed(0),MY:signed(0)};
  const end=bytes.subarray(0,512).indexOf(0x1a);
  const header=new TextDecoder().decode(bytes.subarray(0,end<0?512:end)).trimEnd().split("\r").filter(Boolean);
  const seen=new Set<string>();
  const updated=header.map(line=>{const key=line.slice(0,2);if(!(key in fields)||line[2]!==":")return line;seen.add(key);return key+":"+fields[key];});
  for(const [key,value] of Object.entries(fields))if(!seen.has(key))updated.push(key+":"+value);
  const h=new TextEncoder().encode(updated.join("\r")+"\r");
  if(h.length>=512)throw Error("En-tête DST trop long.");
  const out=new Uint8Array(512+body.length);out.fill(0x20,0,512);out.set(h);out[h.length]=0x1a;out.set(body,512);
  return {bytes:out,...stats};
}
