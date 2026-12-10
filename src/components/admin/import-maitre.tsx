import {useState} from "react";
import {toast} from "sonner";
import {adminImporterMaitre} from "@/lib/admin.functions";
import {FORMATS_MAITRES,MAX_MAITRE,verifierFormat,type FormatMaitre} from "@/lib/catalogue-maitres";
import {lireDST,dimensionsDST} from "@/lib/broderie/lire-dst";
import {renderPattern} from "@/lib/broderie/render";
import {diagnostiquer} from "@/lib/broderie/analyse";

const base64=(file:File)=>new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(Error("Lecture impossible."));
  reader.onload=()=>resolve(String(reader.result).split(",")[1]??"");reader.readAsDataURL(file);
});
export function ImportMaitre({onClose,onDone}:{onClose:()=>void;onDone:()=>void}){
  const [fichiers,setFichiers]=useState<Partial<Record<FormatMaitre,File>>>({});
  const [titre,setTitre]=useState(""),[description,setDescription]=useState(""),[tags,setTags]=useState("");
  const [categorie,setCategorie]=useState<"motif"|"plastron"|"col"|"bordure"|"manche"|"ensemble">("motif");
  const [prix,setPrix]=useState(2),[couleurs,setCouleurs]=useState("#dedbd1"),[fabric,setFabric]=useState("#17213a");
  const [apercu,setApercu]=useState<string|null>(null),[diag,setDiag]=useState<ReturnType<typeof diagnostiquer>|null>(null);
  const [accord,setAccord]=useState(false),[busy,setBusy]=useState(false);
  const invalider=()=>{setApercu(null);setDiag(null);setAccord(false);};
  const threads=()=>couleurs.split(/[ ,;]+/).filter(Boolean);
  async function controle(){
    if(!fichiers.dst){toast.error("Choisissez le DST maître.");return;}
    setBusy(true);invalider();
    try{
      let total=0;
      for(const f of FORMATS_MAITRES){const fi=fichiers[f];if(!fi)continue;const b=new Uint8Array(await fi.arrayBuffer());verifierFormat(f,b);total+=b.length;}
      if(total>3_000_000)throw Error("Pack trop lourd (3 Mo maximum).");
      const p=lireDST(new Uint8Array(await fichiers.dst.arrayBuffer()),threads(),fabric);
      const m=dimensionsDST(p);
      if(m.width_mm<=0||m.height_mm<=0||Math.max(m.width_mm,m.height_mm)>2000)throw Error("Dimensions hors limites.");
      const cv=renderPattern(p,Math.min(5,900/Math.max(m.width_mm,m.height_mm)),6);
      const g=cv.getContext("2d")!;
      // Aperçu public, pas un fichier de points vectoriels.
      g.save();g.globalAlpha=.48;g.font="bold 13px sans-serif";g.fillStyle="#999999";g.fillText("BrodIA · Aperçu",8,18);g.restore();
      setApercu(cv.toDataURL("image/png"));setDiag(diagnostiquer(p));
    }catch(e){toast.error(e instanceof Error?e.message:"Contrôle impossible.");}finally{setBusy(false);}
  }
  async function importer(){
    if(!apercu||!diag||!accord||!fichiers.dst)return;
    setBusy(true);
    try{
      const packs=await Promise.all(FORMATS_MAITRES.filter(f=>fichiers[f]).map(async format=>({format,base64:await base64(fichiers[format]!)})));
      await adminImporterMaitre({data:{title:titre.trim(),description,category:categorie,tags:tags.split(",").map(t=>t.trim()).filter(Boolean).slice(0,12),price_credits:prix,threads:threads(),fabric,fichiers:packs,apercuPng:apercu,accord:true}});
      toast.success("Modèle importé en brouillon. Vérifiez sa fiche avant publication.");onDone();
    }catch(e){toast.error(e instanceof Error?e.message:"Import impossible.");}finally{setBusy(false);}
  }
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 p-3 sm:p-6"><div className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-background p-4 sm:p-6 space-y-4">
    <div className="flex items-center justify-between"><div><p className="eyebrow">Collection professionnelle</p><h2 className="font-display text-xl font-bold">Importer un fichier maître</h2></div><button disabled={busy} onClick={onClose} className="chip">Fermer</button></div>
    <p className="text-sm text-muted-foreground">Importez le DST validé et ses conversions contrôlées hors ligne. Aucun retracé ni appel IA. Chaque fichier est limité à {MAX_MAITRE/1e6} Mo.</p>
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      {FORMATS_MAITRES.map(f=><label key={f} className="rounded-xl border border-white/10 p-3 text-sm"><strong>.{f.toUpperCase()} {f==="dst"?"(obligatoire)":"(facultatif)"}</strong><input type="file" accept={"."+f} className="mt-2 block w-full text-xs" onChange={e=>{const file=e.target.files?.[0];setFichiers(v=>({...v,[f]:file}));invalider();}}/></label>)}
      <label className="text-sm">Couleurs dans l'ordre des blocs (codes hex séparés par virgules)<input className="field mt-1" value={couleurs} onChange={e=>{setCouleurs(e.target.value);invalider();}}/></label>
      <label className="text-sm">Couleur du tissu<input className="ml-3" type="color" value={fabric} onChange={e=>{setFabric(e.target.value);invalider();}}/></label>
    </fieldset>
    <button className="btn-ligne w-full py-3" disabled={busy||!fichiers.dst} onClick={()=>void controle()}>{busy?"Traitement…":"Lire le DST et générer l'aperçu"}</button>
    {apercu&&diag&&<div className="grid gap-3 sm:grid-cols-2"><img src={apercu} alt="Simulation issue du DST" className="max-h-80 w-full rounded-xl object-contain bg-card"/><div className="card-atelier p-3 text-sm space-y-2"><p className="font-bold">{(diag.largeurMm/10).toFixed(1)} × {(diag.hauteurMm/10).toFixed(1)} cm</p><p>{diag.points.toLocaleString("fr-FR")} points · {diag.fils} bloc(s) · {diag.coupes} coupes</p><p>Point maximal : {diag.pointMaxMm.toFixed(2)} mm</p><p>Diagnostic indicatif : {diag.note}/100</p>{diag.alertes.filter(a=>a.niveau!=="ok").map((a,i)=><p key={i} className="text-xs text-amber-400">{a.titre} : {a.detail}</p>)}<p className="text-xs text-muted-foreground">La lecture du DST et les signatures des autres fichiers ne remplacent pas leur vérification indépendante ni un essai sur tissu.</p></div></div>}
    <fieldset disabled={busy} className="space-y-3">
      <input className="field" placeholder="Titre du modèle" maxLength={80} value={titre} onChange={e=>setTitre(e.target.value)}/>
      <textarea className="field" placeholder="Description" maxLength={400} value={description} onChange={e=>setDescription(e.target.value)}/>
      <input className="field" placeholder="Mots-clés séparés par des virgules" value={tags} onChange={e=>setTags(e.target.value)}/>
      <div className="grid grid-cols-2 gap-2"><label className="text-sm">Catégorie<select className="field" value={categorie} onChange={e=>setCategorie(e.target.value as typeof categorie)}>{["motif","plastron","col","bordure","manche","ensemble"].map(c=><option key={c}>{c}</option>)}</select></label><label className="text-sm">Prix en crédits<input className="field" type="number" min={0} max={100} value={prix} onChange={e=>setPrix(Number(e.target.value))}/></label></div>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={accord} disabled={!diag} onChange={e=>setAccord(e.target.checked)}/>Je dispose des droits de vente, j'ai vérifié chaque fichier et j'ai examiné les alertes du DST. Le modèle sera enregistré en brouillon.</label>
    </fieldset>
    <button disabled={busy||!accord||!apercu||titre.trim().length<2} className="btn-or w-full py-3" onClick={()=>void importer()}>Enregistrer le modèle en brouillon</button>
  </div></div>;
}
