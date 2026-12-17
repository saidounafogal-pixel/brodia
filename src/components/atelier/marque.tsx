import {useEffect} from "react";

/** Texte lisible (foncé ou clair) sur la couleur de l'atelier. */
export function contraste(hex:string){const n=parseInt(hex.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255;return (0.299*r+0.587*g+0.114*b)>150?"#14172a":"#ffffff";}
const valide=(c?:string|null)=>!!c&&/^#[0-9a-f]{6}$/i.test(c);

/** Applique la couleur de l'atelier à toute l'interface (boutons, onglets, accents). */
export function useCouleurAtelier(couleur?:string|null){
 useEffect(()=>{
  if(!valide(couleur))return;
  const r=document.documentElement.style;
  r.setProperty("--primary",couleur!);r.setProperty("--primary-foreground",contraste(couleur!));r.setProperty("--ring",couleur!);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",couleur!);
  return()=>{r.removeProperty("--primary");r.removeProperty("--primary-foreground");r.removeProperty("--ring");};
 },[couleur]);
}

export const initiales=(s:string)=>s.trim().split(/\s+/).slice(0,2).map(m=>m[0]?.toUpperCase()??"").join("")||"?";
const TEINTES=["#2f8f75","#b5527a","#6b5fd3","#c8742e","#3a7bd5","#8a6d3b","#4f9a3a","#b0453f"];
const teinte=(s:string)=>TEINTES[[...s].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7)%TEINTES.length]!;

/** Pastille ronde avec les initiales d'une personne, couleur stable par nom. */
export function Avatar({nom,taille=40}:{nom:string;taille?:number}){
 const c=teinte(nom);
 return <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full font-bold" style={{width:taille,height:taille,fontSize:taille*0.36,background:c+"2b",color:c,boxShadow:`inset 0 0 0 1.5px ${c}55`}}>{initiales(nom)}</span>;
}

/** Logo de l'atelier, ou ses initiales sur sa couleur si aucun logo n'est défini. */
export function LogoAtelier({nom,logo,couleur,taille=40}:{nom:string;logo?:string|null;couleur?:string|null;taille?:number}){
 if(logo)return <img src={logo} alt={nom} className="shrink-0 rounded-2xl bg-white object-contain" style={{width:taille,height:taille}}/>;
 const c=valide(couleur)?couleur!:"#e8bc69";
 return <span className="grid shrink-0 place-items-center rounded-2xl font-display font-bold" style={{width:taille,height:taille,fontSize:taille*0.4,background:c,color:contraste(c)}}>{initiales(nom)}</span>;
}

/** Réduit une image (logo) en WebP carré 512 px dans le navigateur. */
export async function imageCarreeWebp(fichier:File):Promise<string>{
 const bmp=await createImageBitmap(fichier);const t=512,cv=document.createElement("canvas");cv.width=t;cv.height=t;
 const ctx=cv.getContext("2d")!;ctx.fillStyle="#ffffff";ctx.fillRect(0,0,t,t);
 const k=Math.min(t/bmp.width,t/bmp.height);const w=bmp.width*k,h=bmp.height*k;ctx.drawImage(bmp,(t-w)/2,(t-h)/2,w,h);
 return cv.toDataURL("image/webp",0.85);
}
