/** Aides de lecture non génératives : aucun pixel source modifié, aucun détail inventé. */
const clip=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const lum=(r:number,g:number,b:number)=>0.2126*r+0.7152*g+0.0722*b;

/** Contraste luminance borné et masque de netteté léger. Le repère reste inchangé.
 * La photo originale doit toujours accompagner cette vue, notamment pour les couleurs. */
export function ameliorerPixels(source:Uint8ClampedArray,W:number,H:number):Uint8ClampedArray {
  if(!Number.isInteger(W)||!Number.isInteger(H)||W<1||H<1||W*H>4_000_000||source.length!==W*H*4)throw Error("Dimensions de photo invalides.");
  const n=W*H, y=new Float32Array(n), hist=new Uint32Array(256), out=new Uint8ClampedArray(source);
  for(let i=0;i<n;i++){
    const k=i*4;
    const v=lum(source[k]!,source[k+1]!,source[k+2]!);
    y[i]=v;hist[Math.round(v)]!++;
  }
  function percentile(p:number){
    let acc=0;for(let i=0;i<256;i++){acc+=hist[i]!;if(acc>=Math.ceil(n*p))return i;}return 255;
  }
  const lo=percentile(.02),hi=percentile(.98),range=hi-lo;
  // Un aplat ne contient pas d'information exploitable ; ne pas amplifier son bruit.
  if(range<5)return out;
  const gain=clip(205/range,1,1.65);
  const mid=(hi+lo)/2,shift=clip(128-mid,-28,28);
  for(let row=0;row<H;row++)for(let col=0;col<W;col++){
    const i=row*W+col,k=i*4,v=y[i]!;
    const a=y[row*W+Math.max(0,col-1)]!,b=y[row*W+Math.min(W-1,col+1)]!;
    const c=y[Math.max(0,row-1)*W+col]!,d=y[Math.min(H-1,row+1)*W+col]!;
    const edge=clip((v-(a+b+c+d)/4)*.55,-12,12);
    const delta=clip((v-mid)*(gain-1)+shift+edge,-64,64);
    for(let ch=0;ch<3;ch++)out[k+ch]=clip(source[k+ch]!+delta,0,255);
  }
  return out;
}

/** L'échec d'un modèle n'est pas le verdict définitif sur la qualité de la photo. */
export function reprisePossible(erreur:string|null):boolean {
  if(!erreur)return true;
  if(/^(401|402|403)\b/.test(erreur))return false;
  return /^(404|408|409|422|429|5\d\d)\b|tronqu|réponse vide|fetch|failed|network|timeout|timed out|abort|connexion|interromp/i.test(erreur);
}
export function erreurEtape(erreur:unknown,etape:string):Error{
  const msg=erreur instanceof Error?erreur.message:String(erreur??"");
  if(!msg||/^(failed|failed to fetch|load failed|networkerror|network error|fetch failed|the network connection was lost\.?|aborted)$/i.test(msg.trim())){
    return Error("Connexion interrompue pendant "+etape+". Vérifiez vos fichiers et vos crédits avant de réessayer.");
  }
  return erreur instanceof Error?erreur:Error(msg);
}
