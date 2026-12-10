import {useState} from "react";
import {z} from "zod";
import {toast} from "sonner";
import {adminImporterMaitre} from "@/lib/admin.functions";
import {FORMATS_MAITRES,lireBase64,verifierFormat} from "@/lib/catalogue-maitres";
import {lireDST,dimensionsDST} from "@/lib/broderie/lire-dst";
import {renderPattern} from "@/lib/broderie/render";
import {diagnostiquer} from "@/lib/broderie/analyse";

const schema=z.object({version:z.literal(1),modeles:z.array(z.object({
  reference:z.string().regex(/^BRD-[0-9]{3,8}$/),
  title:z.string().trim().min(2).max(80),description:z.string().max(400),
  category:z.enum(["motif","plastron","col","bordure","manche","ensemble"]),
  tags:z.array(z.string().max(30)).max(12),threads:z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).min(1).max(20),
  fabric:z.string().regex(/^#[0-9a-f]{6}$/i),
  fichiers:z.array(z.object({format:z.enum(FORMATS_MAITRES),base64:z.string().max(1333336)})).min(1).max(5),
})).min(1).max(50)});
type Modele=z.infer<typeof schema>["modeles"][number];
type Ligne={modele:Modele;apercu:string;dimensions:string;points:number;note:number;alertes:string[];prix:string;choisi:boolean;etat:string;importe:boolean};
export function ImportLotMaitres({onClose,onDone}:{onClose:()=>void;onDone:()=>void}){
  const [lignes,setLignes]=useState<Ligne[]>([]);
  const [busy,setBusy]=useState(false),[accord,setAccord]=useState(false);
  function modifier(i:number,v:Partial<Ligne>){setLignes(l=>l.map((m,j)=>i===j?{...m,...v}:m));}
  async function charger(f:File){
    setBusy(true);setAccord(false);setLignes([]);
    try{
      if(f.size>12_000_000)throw Error("Lot trop volumineux (12 Mo maximum).");
      const {modeles}=schema.parse(JSON.parse(await f.text()));
      if(new Set(modeles.map(m=>m.reference)).size!==modeles.length)throw Error("Références en double.");
      const controlees:Ligne[]=[];
      for(const m of modeles){
        const fichiers=m.fichiers.map(f=>({...f,bytes:lireBase64(f.base64)}));
        if(new Set(fichiers.map(f=>f.format)).size!==fichiers.length||fichiers.reduce((s,f)=>s+f.bytes.length,0)>3_000_000)throw Error(m.reference+" : pack invalide.");
        for(const f of fichiers)verifierFormat(f.format,f.bytes);
        const dst=fichiers.find(f=>f.format==="dst");if(!dst)throw Error(m.reference+" : DST obligatoire.");
        const p=lireDST(dst.bytes,m.threads,m.fabric),d=dimensionsDST(p),diag=diagnostiquer(p);
        if(d.width_mm<=0||d.height_mm<=0||Math.max(d.width_mm,d.height_mm)>2000)throw Error(m.reference+" : dimensions invalides.");
        const cv=renderPattern(p,Math.min(5,900/Math.max(d.width_mm,d.height_mm)),6);
        const g=cv.getContext("2d")!;g.save();g.globalAlpha=.48;g.font="bold 13px sans-serif";g.fillStyle="#999";g.fillText("BrodIA · Aperçu",8,18);g.restore();
        controlees.push({modele:m,apercu:cv.toDataURL("image/png"),dimensions:(d.width_mm/10).toFixed(1)+" × "+(d.height_mm/10).toFixed(1)+" cm",points:d.points,note:diag.note,alertes:diag.alertes.filter(a=>a.niveau!=="ok").map(a=>a.titre+" : "+a.detail),prix:"",choisi:true,etat:"À importer",importe:false});
      }
      setLignes(controlees);
    }catch(e){toast.error(e instanceof Error?e.message:"Lot invalide.");}finally{setBusy(false);}
  }
  const selection=lignes.filter(l=>l.choisi&&!l.importe);
  const valide=selection.length>0&&selection.every(l=>/^\d{1,3}$/.test(l.prix)&&Number(l.prix)<=100);
  async function importer(){
    if(!valide||!accord||busy)return;
    setBusy(true);
    try{
      for(const [i,l] of lignes.entries()){
        if(!l.choisi||l.importe)continue;
        modifier(i,{etat:"Import en cours…"});
        try{
          await adminImporterMaitre({data:{...l.modele,price_credits:Number(l.prix),apercuPng:l.apercu,accord:true}});
          modifier(i,{etat:"Brouillon enregistré",importe:true});
        }catch(e){modifier(i,{etat:e instanceof Error?e.message:"Import impossible."});}
      }
      onDone();
    }finally{setBusy(false);}
  }
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-3 sm:p-6"><div className="mx-auto max-w-4xl space-y-4 rounded-2xl border border-white/10 bg-background p-4 sm:p-6">
    <div className="flex items-center justify-between"><div><p className="eyebrow">Collection professionnelle</p><h2 className="font-display text-xl font-bold">Importer une collection</h2></div><button className="chip" disabled={busy} onClick={onClose}>Fermer</button></div>
    <p className="text-sm text-muted-foreground">Sélectionnez import_catalogue.json. Les aperçus et dimensions sont recalculés depuis les DST. Les modèles seront uniquement enregistrés en brouillon.</p>
    <input aria-label="Fichier JSON de collection" type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void charger(f);}}/>
    {lignes.length>0&&<><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{lignes.map((l,i)=><div key={l.modele.reference} className="card-atelier overflow-hidden p-3 space-y-2"><img src={l.apercu} alt={l.modele.title} className="aspect-square w-full rounded-xl bg-card object-contain"/><p className="font-bold">{l.modele.title}</p><p className="text-xs text-muted-foreground">{l.modele.reference} · {l.dimensions} · {l.points.toLocaleString("fr-FR")} pts</p><p className="text-xs">Diagnostic indicatif : {l.note}/100</p>{l.alertes.map((a,j)=><p key={j} className="text-xs text-amber-300">{a}</p>)}<label className="block text-xs">Prix en crédits<input className="field" type="number" min={0} max={100} step={1} value={l.prix} disabled={busy||l.importe} onChange={e=>modifier(i,{prix:e.target.value})} placeholder="À définir"/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={l.choisi} disabled={busy||l.importe} onChange={e=>modifier(i,{choisi:e.target.checked})}/>Importer ce modèle</label><p className="text-xs text-primary" aria-live="polite">{l.etat}</p></div>)}</div>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={accord} disabled={busy} onChange={e=>setAccord(e.target.checked)}/>Je dispose des droits de reproduction et j’ai examiné les fichiers et alertes. Je confirme uniquement leur import en brouillon, pas leur publication.</label>
    <button className="btn-or w-full py-3" disabled={busy||!valide||!accord} onClick={()=>void importer()}>{busy?"Import en cours…":"Enregistrer "+selection.length+" modèle(s) en brouillon"}</button></>}
    <p className="text-xs text-muted-foreground">Un prix doit être choisi explicitement. Les références déjà importées ne seront pas remplacées. Vérifier les fichiers secondaires, le cadre et le tissu avant publication.</p>
  </div></div>;
}
