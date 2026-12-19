import {useState} from "react";
import {MESURES,MODELES,mesuresModele,type Cle,type ConfigMesures,type DefMesure} from "@/lib/atelier/mesures";
import type {Client,Fiche} from "@/lib/atelier/types";

const lignes:Partial<Record<Cle,string>>={
 cou:"M86 64 Q100 75 114 64",carrure:"M67 88 H133",epaule:"M103 74 L135 88",poitrine:"M73 116 Q100 125 127 116",taille:"M78 151 Q100 159 122 151",bassin:"M73 180 Q100 190 127 180",
 long_manche:"M139 90 L160 169",manche_courte:"M139 90 L150 125",tour_bras:"M137 111 L151 114",poignet:"M153 166 L165 169",long_haut:"M139 88 V193",long_boubou:"M141 88 V284",long_pantalon:"M135 151 V284",entrejambe:"M103 200 V284",cuisse:"M104 211 H128",genou:"M104 246 H125",bas_pantalon:"M104 281 H124",tete:"M79 41 Q100 52 121 41",hauteur_poitrine:"M116 86 V118",ecart_poitrine:"M87 118 H113",long_jupe:"M136 151 V277",long_robe:"M141 88 V277",dessous_bras:"M75 129 Q100 138 125 129"};
export function Avatar({cle,sexe}:{cle:string;sexe:Client["sexe"]}){
 const trait=lignes[cle as Cle];
 return <svg viewBox="0 0 200 300" role="img" aria-label={MESURES[cle as Cle]?.[0]??cle} className="mx-auto h-52 w-full">
 <g fill="#2a2320" stroke="#8a7f78" strokeWidth="1.8" strokeLinejoin="round">
 <ellipse cx="100" cy="41" rx="22" ry="27"/>
 <path d={sexe==="femme"?"M89 65 V74 L66 86 L55 119 L36 167 L48 175 L72 122 Q80 134 79 151 L70 181 Q69 194 77 203 L79 281 H95 L100 209 L105 281 H121 L123 203 Q131 194 130 181 L121 151 Q120 134 128 122 L152 175 L164 167 L145 119 L134 86 L111 74 V65":"M89 65 V74 L66 86 L55 119 L36 167 L48 175 L72 122 L78 151 L77 201 L79 281 H95 L100 209 L105 281 H121 L123 201 L122 151 L128 122 L152 175 L164 167 L145 119 L134 86 L111 74 V65"}/>
 </g>{trait&&<path d={trait} stroke="#ff8a3d" strokeWidth="4.5" strokeLinecap="round" fill="none"/>}
 </svg>;
}

/**
 * Prise de mesures : choix de la tenue, puis pas à pas (silhouette + ruban) ou saisie rapide en grille.
 * Les champs suivent la configuration de l'atelier. Une fiche enregistrée n'écrase jamais les anciennes.
 */
export function PriseMesures({client,precedentes,config,initial,onSave,onClose}:{client:Client;precedentes:Fiche[];config?:ConfigMesures|null|undefined;initial?:{modele:string;mesures:Record<string,number>;rapide?:boolean}|undefined;onSave:(modele:string,mesures:Record<string,number>,requete:string)=>Promise<void>;onClose:()=>void}){
 const [modele,setModele]=useState(initial?.modele??"boubou"),[index,setIndex]=useState(initial?0:-1),[rapide,setRapide]=useState(!!initial?.rapide),[valeurs,setValeurs]=useState<Record<string,number>>(initial?.mesures??{}),[requete]=useState(()=>crypto.randomUUID()),[busy,setBusy]=useState(false),[erreur,setErreur]=useState("");
 const defs=mesuresModele(modele,config),def=defs[index],fin=index>=defs.length;
 const ancienne=(k:string)=>precedentes.find(f=>f.modele===modele)?.mesures[k];
 const val=def?(valeurs[def.cle]??ancienne(def.cle)??def.defaut):0;
 const borne=(d:DefMesure,v:number)=>Math.min(d.max,Math.max(d.min,Math.round(v*2)/2));
 function changer(v:number){if(!def)return;const n=borne(def,v);if(Math.floor(n)!==Math.floor(val))navigator.vibrate?.(8);setValeurs(s=>({...s,[def.cle]:n}));}
 function suivant(){if(def)setValeurs(s=>({...s,[def.cle]:val}));setIndex(i=>i+1);}
 async function sauver(v=valeurs){setBusy(true);setErreur("");try{await onSave(modele,v,requete);}catch(e){setErreur(e instanceof Error?e.message:"Enregistrement impossible");}finally{setBusy(false);}}
 const remplies=Object.keys(valeurs).length;
 return <div className="fixed inset-0 z-50 overflow-auto bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><div className="mx-auto max-w-md space-y-4">
 <div className="flex items-center justify-between"><p className="eyebrow">Mesures · {client.prenom} {client.nom}</p><button className="chip" disabled={busy} onClick={onClose}>Fermer</button></div>
 {index<0?<><h1 className="font-display text-2xl">Quelle tenue ?</h1><div className="grid grid-cols-2 gap-2">{Object.entries(MODELES).map(([k,m])=><button key={k} className="card-atelier p-4 text-left text-sm font-bold" onClick={()=>{setModele(k);setValeurs({});setIndex(0);}}>{m.nom}<span className="mt-1 block text-xs font-normal text-muted-foreground">{mesuresModele(k,config).length} mesures</span></button>)}</div></>
 :<>
  <div className="grid grid-cols-2 gap-1 rounded-full bg-white/[.05] p-1 text-sm font-semibold">{([[false,"Pas à pas"],[true,"Saisie rapide"]] as const).map(([r,l])=><button key={l} onClick={()=>{setRapide(r);if(!r)setIndex(0);}} className={"rounded-full py-2 "+(rapide===r?"bg-primary text-primary-foreground":"text-muted-foreground")}>{l}</button>)}</div>
  {rapide?<form className="space-y-3" onSubmit={e=>{e.preventDefault();void sauver();}}>
   <div className="flex items-baseline justify-between"><h1 className="font-display text-2xl">{MODELES[modele]?.nom}</h1><span className="text-xs text-muted-foreground">{remplies} / {defs.length} remplies</span></div>
   <div className="grid grid-cols-2 gap-2">{defs.map(d=><label key={d.cle} className="rounded-2xl border border-white/10 bg-card px-3 py-2"><span className="block truncate text-[11px] text-muted-foreground">{d.nom}</span>
    <span className="flex items-baseline gap-1"><input inputMode="decimal" type="number" min={d.min} max={d.max} step={.5} placeholder={ancienne(d.cle)!==undefined?String(ancienne(d.cle)):"–"} value={valeurs[d.cle]??""} onChange={e=>{const v=e.target.value;setValeurs(s=>{const n={...s};if(v==="")delete n[d.cle];else n[d.cle]=Number(v);return n;});}} className="w-full bg-transparent text-lg font-semibold tabular-nums outline-none placeholder:text-muted-foreground/50"/><span className="text-xs text-muted-foreground">cm</span></span></label>)}</div>
   <p className="text-xs text-muted-foreground">Laissez vide une mesure inutile. Les valeurs grisées sont celles de la dernière fiche.</p>
   <button className="btn-or w-full py-4" disabled={busy||!remplies||defs.some(d=>valeurs[d.cle]!==undefined&&(valeurs[d.cle]!<d.min||valeurs[d.cle]!>d.max))}>Enregistrer la fiche</button>
  </form>
  :fin?<><h1 className="font-display text-2xl">Récapitulatif</h1><p className="text-sm text-muted-foreground">Vérifiez chaque valeur avant d'enregistrer. Les mesures passées ne sont pas écrasées.</p>{defs.map((d,i)=><button key={d.cle} className="card-atelier flex w-full items-center justify-between p-3 text-sm" onClick={()=>setIndex(i)}><span>{d.nom}</span><b>{valeurs[d.cle]===undefined?"Passée":valeurs[d.cle]+" cm"}</b></button>)}<button className="btn-or w-full py-4" disabled={busy||!remplies} onClick={()=>void sauver()}>Enregistrer la fiche</button></>
  :def?<><div className="flex justify-between text-xs text-muted-foreground"><span>{MODELES[modele]?.nom}</span><span>{index+1} / {defs.length}</span></div><div className="h-1 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:(index+1)/defs.length*100+"%"}}/></div><h1 className="text-center font-display text-2xl font-bold">{def.nom}</h1>{def.aide&&<p className="text-center text-sm text-muted-foreground">{def.aide}</p>}<Avatar cle={def.cle} sexe={client.sexe}/><div className="flex items-center justify-center gap-3"><button className="chip h-12 w-12 text-xl" onClick={()=>changer(val-.5)}>−</button><label className="flex items-baseline gap-1"><input aria-label="Valeur en centimètres" type="number" min={def.min} max={def.max} step={.5} value={val} onChange={e=>{if(e.target.value)changer(Number(e.target.value));}} className="w-28 bg-transparent text-center font-display text-4xl font-bold text-primary"/>cm</label><button className="chip h-12 w-12 text-xl" onClick={()=>changer(val+.5)}>+</button></div><input aria-label="Ruban de mesure" type="range" min={def.min} max={def.max} step={.5} value={val} onChange={e=>changer(Number(e.target.value))} className="h-12 w-full accent-[#ff8a3d]"/><div className="flex justify-between text-xs text-muted-foreground"><span>{def.min} cm</span><span>{def.max} cm</span></div><button className="btn-or w-full py-4" onClick={suivant}>Suivant</button><div className="flex justify-between"><button className="chip" onClick={()=>setIndex(i=>i-1)}>Précédent</button><button className="chip" onClick={()=>setIndex(i=>i+1)}>Passer</button></div></>:null}
 </>}
 {erreur&&<p role="alert" className="text-sm text-rose-300">{erreur}</p>}
 </div></div>;
}
