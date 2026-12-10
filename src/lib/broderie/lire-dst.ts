/** Décodeur Tajima DST : ne modifie jamais les octets du fichier maître. */
import { STITCH,JUMP,TRIM,COLOR_CHANGE,END,type Pattern,type Stitch } from "./design";
import { MAX_MAITRE } from "../catalogue-maitres";
const bit=(n:number,m:number)=>Number(Boolean(n&m));
export function lireDST(b:Uint8Array,threads:string[],fabric="#17213a"):Pattern{
  if(b.length<518||b.length>MAX_MAITRE||b[0]!==76||b[1]!==65||b[2]!==58)throw Error("En-tête DST invalide.");
  let x=0,y=0,fin=false,blocs=1,points=0;
  const st:Stitch[]=[];
  for(let i=512;i+2<b.length;i+=3){
    const a=b[i]!,d=b[i+1]!,c=b[i+2]!;
    if(c===243&&a===0&&d===0){st.push([x,y,END]);fin=true;break;}
    if((c&3)!==3||(c&0x40&&((c&0xc3)!==0xc3)))throw Error("Commande DST non prise en charge.");
    if((c&195)===195){st.push([x,y,COLOR_CHANGE]);blocs++;continue;}
    const dx=bit(a,1)-bit(a,2)+3*(bit(d,1)-bit(d,2))+9*(bit(a,4)-bit(a,8))+27*(bit(d,4)-bit(d,8))+81*(bit(c,4)-bit(c,8));
    const dy=-(bit(a,128)-bit(a,64)+3*(bit(d,128)-bit(d,64))+9*(bit(a,32)-bit(a,16))+27*(bit(d,32)-bit(d,16))+81*(bit(c,32)-bit(c,16)));
    x+=dx;y+=dy;
    if(Math.abs(x)>50000||Math.abs(y)>50000)throw Error("Déplacement DST hors limite.");
    if(c&128){
      st.push([x,y,JUMP]);
      const n=st.length;
      if(n>=3){const q=st[n-3]!,r=st[n-2]!,s=st[n-1]!,p=st[n-4];
        if(p&&q[2]===JUMP&&r[2]===JUMP&&s[2]===JUMP&&q[0]-p[0]===2&&r[0]-q[0]===-4&&s[0]-r[0]===2&&q[1]-p[1]===2&&r[1]-q[1]===-4&&s[1]-r[1]===2)st.splice(n-3,3,[x,y,TRIM]);
      }
    }else{st.push([x,y,STITCH]);points++;}
    if(st.length>90000||blocs>20)throw Error("Motif trop complexe : 90 000 commandes maximum.");
  }
  if(!fin||points<2||threads.length!==blocs||threads.some(c=>!/^#[0-9a-f]{6}$/i.test(c))||!/^#[0-9a-f]{6}$/i.test(fabric))throw Error("DST incomplet ou nombre de fils incorrect (un fil par bloc).");
  return {stitches:st,threads,name:"CATALOGUE",fabric};
}
export function dimensionsDST(p:Pattern){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,points=0;
  for(const [x,y,c] of p.stitches)if(c===STITCH){points++;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  return {width_mm:(x1-x0)/10,height_mm:(y1-y0)/10,points};
}
