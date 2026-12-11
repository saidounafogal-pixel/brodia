import {useState} from "react";
import {MESURES,MODELES,type Cle} from "@/lib/atelier/mesures";
import type {Client,Fiche} from "@/lib/atelier/types";

const lignes:Partial<Record<Cle,string>>={
 cou:"M86 64 Q100 75 114 64",carrure:"M67 88 H133",epaule:"M103 74 L135 88",poitrine:"M73 116 Q100 125 127 116",taille:"M78 151 Q100 159 122 151",bassin:"M73 180 Q100 190 127 180",
 long_manche:"M139 90 L160 169",manche_courte:"M139 90 L150 125",tour_bras:"M137 111 L151 114",poignet:"M153 166 L165 169",long_haut:"M139 88 V193",long_boubou:"M141 88 V284",long_pantalon:"M135 151 V284",entrejambe:"M103 200 V284",cuisse:"M104 211 H128",genou:"M104 246 H125",bas_pantalon:"M104 281 H124",tete:"M79 41 Q100 52 121 41",hauteur_poitrine:"M116 86 V118",ecart_poitrine:"M87 118 H113",long_jupe:"M136 151 V277",long_robe:"M141 88 V277",dessous_bras:"M75 129 Q100 138 125 129"};
export function Avatar({cle,sexe}:{cle:Cle;sexe:Client["sexe"]}){
 return <svg viewBox="0 0 200 300" role="img" aria-label={MESURES[cle][0]} className="mx-auto h-52 w-full">
 <g fill="#263249" stroke="#8391a9" strokeWidth="1.8" strokeLinejoin="round">
 <ellipse cx="100" cy="41" rx="22" ry="27"/>
 <path d={sexe==="femme"?"M89 65 V74 L66 86 L55 119 L36 167 L48 175 L72 122 Q80 134 79 151 L70 181 Q69 194 77 203 L79 281 H95 L100 209 L105 281 H121 L123 203 Q131 194 130 181 L121 151 Q120 134 128 122 L152 175 L164 167 L145 119 L134 86 L111 74 V65":"M89 65 V74 L66 86 L55 119 L36 167 L48 175 L72 122 L78 151 L77 201 L79 281 H95 L100 209 L105 281 H121 L123 201 L122 151 L128 122 L152 175 L164 167 L145 119 L134 86 L111 74 V65"}/>
 </g><path d={lignes[cle]} stroke="#f4c56f" strokeWidth="4.5" strokeLinecap="round" fill="none"/>
 </svg>;
}
export function PriseMesures({client,precedentes,onSave,onClose}:{client:Client;precedentes:Fiche[];onSave:(modele:string,mesures:Record<string,number>,requete:string)=>Promise<void>;onClose:()=>void}){
 const [modele,setModele]=useState("boubou"),[index,setIndex]=useState(-1),[valeurs,setValeurs]=useState<Record<string,number>>({}),[requete]=useState(()=>crypto.randomUUID()),[busy,setBusy]=useState(false),[erreur,setErreur]=useState("");
 const cles=MODELES[modele]!.cles,cle=cles[index],fin=index>=cles.length;
 const def=cle?MESURES[cle]:undefined;
 const val=cle&&def?(valeurs[cle]??precedentes.find(f=>f.modele===modele)?.mesures[cle]??def[3]):0;
 function changer(v:number){if(!cle||!def)return;const n=Math.min(def[2],Math.max(def[1],Math.round(v*2)/2));if(Math.floor(n)!==Math.floor(val))navigator.vibrate?.(8);setValeurs(s=>({...s,[cle]:n}));}
 function suivant(){if(cle)setValeurs(s=>({...s,[cle]:val}));setIndex(i=>i+1);}
 async function sauver(){setBusy(true);setErreur("");try{await onSave(modele,valeurs,requete);}catch(e){setErreur(e instanceof Error?e.message:"Enregistrement impossible");}finally{setBusy(false);}}
 return <div className="fixed inset-0 z-50 overflow-auto bg-background p-4"><div className="mx-auto max-w-md space-y-4">
 <div className="flex items-center justify-between"><p className="eyebrow">Prise de mesures · {client.prenom}</p><button className="chip" disabled={busy} onClick={onClose}>Fermer</button></div>
 {index<0?<><h1 className="font-display text-2xl">Quelle tenue ?</h1><div className="grid grid-cols-2 gap-2">{Object.entries(MODELES).map(([k,m])=><button key={k} className="card-atelier p-4 text-left text-sm font-bold" onClick={()=>{setModele(k);setValeurs({});setIndex(0);}}>{m.nom}</button>)}</div></>:fin?<><h1 className="font-display text-2xl">Récapitulatif</h1><p className="text-sm text-muted-foreground">Vérifiez chaque valeur avant d'enregistrer. Les mesures passées ne sont pas écrasées.</p>{cles.map((k,i)=><button key={k} className="card-atelier flex w-full items-center justify-between p-3 text-sm" onClick={()=>setIndex(i)}><span>{MESURES[k][0]}</span><b>{valeurs[k]===undefined?"Passée":valeurs[k]+" cm"}</b></button>)}<button className="btn-or w-full py-4" disabled={busy||!Object.keys(valeurs).length} onClick={()=>void sauver()}>Enregistrer la fiche</button></>:cle&&def?<><div className="flex justify-between text-xs text-muted-foreground"><span>{MODELES[modele]!.nom}</span><span>{index+1} / {cles.length}</span></div><div className="h-1 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:(index+1)/cles.length*100+"%"}}/></div><h1 className="text-center font-display text-2xl font-bold">{def[0]}</h1><p className="text-center text-sm text-muted-foreground">{def[4]}</p><Avatar cle={cle} sexe={client.sexe}/><div className="flex items-center justify-center gap-3"><button className="chip h-12 w-12 text-xl" onClick={()=>changer(val-.5)}>−</button><label className="flex items-baseline gap-1"><input aria-label="Valeur en centimètres" type="number" min={def[1]} max={def[2]} step={.5} value={val} onChange={e=>{if(e.target.value)changer(Number(e.target.value));}} className="w-28 bg-transparent text-center font-display text-4xl font-bold text-primary"/>cm</label><button className="chip h-12 w-12 text-xl" onClick={()=>changer(val+.5)}>+</button></div><input aria-label="Ruban de mesure" type="range" min={def[1]} max={def[2]} step={.5} value={val} onChange={e=>changer(Number(e.target.value))} className="h-12 w-full accent-[#e8bc69]"/><div className="flex justify-between text-xs text-muted-foreground"><span>{def[1]} cm</span><span>{def[2]} cm</span></div><button className="btn-or w-full py-4" onClick={suivant}>Suivant</button><div className="flex justify-between"><button className="chip" onClick={()=>setIndex(i=>i-1)}>Précédent</button><button className="chip" onClick={()=>setIndex(i=>i+1)}>Passer</button></div></>:null}
 {erreur&&<p role="alert" className="text-sm text-rose-300">{erreur}</p>}
 </div></div>;
}
