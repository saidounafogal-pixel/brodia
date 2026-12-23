import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Loader2,X} from "lucide-react";

type Detecteur={detect(src:HTMLVideoElement):Promise<{rawValue:string}[]>};

/**
 * Lecteur de QR code plein écran (caméra arrière). Utilise le détecteur natif du navigateur
 * quand il existe (Chrome Android), sinon jsQR. Appelle onLu une seule fois avec le texte lu.
 */
export function ScannerQR({titre,texte,onLu,onFermer}:{titre:string;texte:string;onLu:(valeur:string)=>void;onFermer:()=>void}){
 const video=useRef<HTMLVideoElement>(null),[erreur,setErreur]=useState(""),[pret,setPret]=useState(false);
 useEffect(()=>{
  let flux:MediaStream|null=null,stop=false,timer=0;
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
  (async()=>{
   try{
    flux=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
    if(stop){flux.getTracks().forEach(t=>t.stop());return;}
    const v=video.current!;v.srcObject=flux;await v.play();setPret(true);
    const Natif=(globalThis as {BarcodeDetector?:new(o:{formats:string[]})=>Detecteur}).BarcodeDetector;
    const natif=Natif?new Natif({formats:["qr_code"]}):null;
    const jsQR=natif?null:(await import("jsqr")).default;
    const lire=async()=>{
     if(stop)return;
     try{
      let valeur="";
      if(natif){const r=await natif.detect(v);valeur=r[0]?.rawValue??"";}
      else if(jsQR&&ctx&&v.videoWidth){
       const l=Math.min(640,v.videoWidth),h=Math.round(v.videoHeight*l/v.videoWidth);canvas.width=l;canvas.height=h;
       ctx.drawImage(v,0,0,l,h);const img=ctx.getImageData(0,0,l,h);valeur=jsQR(img.data,l,h,{inversionAttempts:"dontInvert"})?.data??"";
      }
      if(valeur){stop=true;onLu(valeur);return;}
     }catch{/* image pas encore prête */}
     timer=window.setTimeout(()=>void lire(),180);
    };
    void lire();
   }catch{setErreur("Impossible d'ouvrir la caméra. Autorisez l'accès à la caméra pour ce site, ou scannez le QR code avec l'appareil photo du téléphone.");}
  })();
  const k=(e:KeyboardEvent)=>{if(e.key==="Escape")onFermer();};window.addEventListener("keydown",k);
  return()=>{stop=true;window.clearTimeout(timer);flux?.getTracks().forEach(t=>t.stop());window.removeEventListener("keydown",k);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 return createPortal(<div role="dialog" aria-modal="true" aria-label={titre} className="fixed inset-0 z-[100] flex flex-col bg-black text-white">
  <div className="flex items-center justify-between gap-3 p-4"><div><p className="font-display text-lg font-bold">{titre}</p><p className="text-xs text-white/70">{texte}</p></div><button aria-label="Fermer" onClick={onFermer} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10"><X className="h-5 w-5"/></button></div>
  <div className="relative flex-1 overflow-hidden">
   <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-cover"/>
   {!pret&&!erreur&&<div className="absolute inset-0 grid place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary"/></div>}
   {pret&&<div aria-hidden className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-3xl border-4 border-primary shadow-[0_0_0_9999px_rgba(0,0,0,.55),0_0_40px_var(--primary)]"/>}
   {erreur&&<div className="absolute inset-0 grid place-items-center p-6 text-center text-sm">{erreur}</div>}
  </div>
 </div>,document.body);
}
