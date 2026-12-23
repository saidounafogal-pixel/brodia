import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {Eye,EyeOff,ImagePlus,Loader2,Plus,Shirt,Trash2,X,Check,Store} from "lucide-react";
import {CarteModele,Pastille} from "@/components/carte-modele";
import {useCatalogue} from "@/lib/catalogue";
import {useTenues} from "@/components/catalogue-tenues";
import {TYPES} from "@/lib/atelier/tenues";
import {MODELES} from "@/lib/atelier/mesures";
import {webp} from "@/lib/atelier/photo-client";
import {agirVitrine,type ModeleAtelier,type Vitrine} from "@/lib/atelier/vitrine";
import {Bloc,Retour,Segments,Titre,Vide} from "@/components/atelier/ui";
import type {Nav} from "@/components/atelier/espace-atelier";

/** Lecture du catalogue personnalisé d'un atelier (ses modèles + les modèles BrodIA masqués). */
export function useVitrine(atelier:string|undefined){
 return useQuery({queryKey:["vitrine",atelier],enabled:!!atelier,queryFn:()=>agirVitrine<Vitrine>({action:"lire",atelier:atelier!}),staleTime:30_000});
}

/**
 * Espace « Mon catalogue » de l'atelier : BrodIA fournit une base de modèles,
 * l'atelier ajoute ses propres créations (photos ou mockups, sans fichier DST)
 * et choisit les modèles BrodIA visibles par ses clients.
 */
export function MonCatalogue({aid,gerant,aller}:{aid:string;gerant:boolean;aller:(n:Nav)=>void}){
 const v=useVitrine(aid),cat=useCatalogue(),tenues=useTenues(),qc=useQueryClient();
 const [onglet,setOnglet]=useState<"miens"|"brodia">("miens"),[ajout,setAjout]=useState(false),[edition,setEdition]=useState<ModeleAtelier|null>(null),[busy,setBusy]=useState("");
 const rafraichir=()=>qc.invalidateQueries({queryKey:["vitrine",aid]});
 if(ajout)return <FormulaireModele aid={aid} onFermer={()=>setAjout(false)} onFait={()=>{setAjout(false);void rafraichir();}}/>;
 if(edition)return <FormulaireModele aid={aid} modele={edition} onFermer={()=>setEdition(null)} onFait={()=>{setEdition(null);void rafraichir();}}/>;
 if(v.isError)return <Vide icone={<Store/>} titre="Catalogue indisponible" texte="Vérifiez votre connexion." action={<button className="btn-or px-5 py-2.5" onClick={()=>void v.refetch()}>Réessayer</button>}/>;
 const miens=v.data?.modeles??[],masques=new Set(v.data?.masques??[]);
 const photo=new Map((tenues.data??[]).map(t=>[t.broderie.id,t.photo] as const));
 const brodia=cat.data??[],visibles=brodia.filter(m=>!masques.has(m.id)).length;
 async function basculer(item:string,masque:boolean){setBusy(item);try{await agirVitrine({action:"masquer",atelier:aid,item,masque});await rafraichir();}catch(e){toast.error(e instanceof Error?e.message:"Opération impossible");}finally{setBusy("");}}
 return <>
  <Retour onClick={()=>aller({tab:"accueil"})} label="Accueil"/>
  <Titre action={<a href="/atelier?tab=apercu" className="text-sm font-semibold text-primary">Voir comme mes clients</a>}>Mon catalogue</Titre>
  <p className="text-[15px] text-muted-foreground">BrodIA vous offre une base de modèles. Ajoutez vos propres créations (une photo suffit, pas besoin de fichier DST) et choisissez ce que vos clients voient.</p>
  <Segments valeur={onglet} options={[{v:"miens",l:"Mes modèles",n:miens.length},{v:"brodia",l:"Modèles BrodIA",n:visibles}]} onChange={setOnglet}/>
  {onglet==="miens"?<>
   {gerant&&<button className="btn-or w-full py-3.5" onClick={()=>setAjout(true)}><Plus className="h-5 w-5"/>Ajouter un modèle</button>}
   {v.isLoading?<Squelettes/>:miens.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{miens.map(m=><button key={m.id} disabled={!gerant} onClick={()=>setEdition(m)} className="group block text-left transition active:scale-[.98] disabled:active:scale-100">
    <CarteModele titre={m.titre} tenue={m.photos[0]} haut={m.actif?<Pastille ton="vert">Visible</Pastille>:<Pastille ton="sombre">Masqué</Pastille>}/>
   </button>)}</div>
   :<Vide icone={<Shirt/>} titre="Aucun modèle à vous pour l'instant" texte="Photographiez vos plus belles réalisations ou ajoutez vos mockups : vos clients pourront les commander directement."/>}
  </>:<>
   <p className="text-sm text-muted-foreground">Touchez l'œil pour masquer ou réafficher un modèle BrodIA chez vos clients. {visibles} sur {brodia.length} sont visibles.</p>
   {cat.isLoading?<Squelettes/>:<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{brodia.map(m=>{const cache=masques.has(m.id);return <div key={m.id} className={"relative transition "+(cache?"opacity-45":"")}>
    <CarteModele titre={m.title} tenue={photo.get(m.id)} broderie={m.preview_path}/>
    {gerant&&<button aria-label={cache?"Réafficher ce modèle":"Masquer ce modèle"} disabled={busy===m.id} onClick={()=>void basculer(m.id,!cache)} className="absolute left-2 top-2 grid h-10 w-10 place-items-center rounded-full bg-black/70 text-white ring-1 ring-white/20 backdrop-blur">{busy===m.id?<Loader2 className="h-4 w-4 animate-spin"/>:cache?<EyeOff className="h-4 w-4"/>:<Eye className="h-4 w-4 text-primary"/>}</button>}
   </div>;})}</div>}
  </>}
 </>;
}

function Squelettes(){return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[0,1,2,3].map(i=><div key={i} className="aspect-[3/4] animate-pulse rounded-[1.4rem] bg-white/[.04]"/>)}</div>;}

function FormulaireModele({aid,modele,onFermer,onFait}:{aid:string;modele?:ModeleAtelier;onFermer:()=>void;onFait:()=>void}){
 const [titre,setTitre]=useState(modele?.titre??""),[type,setType]=useState<string>(modele?.type??"boubou"),[description,setDescription]=useState(modele?.description??""),[actif,setActif]=useState(modele?.actif??true);
 const [photos,setPhotos]=useState<{b64:string;url:string}[]>([]),[busy,setBusy]=useState(""),fichier=useRef<HTMLInputElement>(null);
 async function choisir(liste:FileList|null){
  if(!liste?.length)return;setBusy("photo");
  try{const ajout:{b64:string;url:string}[]=[];for(const f of [...liste].slice(0,4-photos.length)){const b64=await webp(f);ajout.push({b64,url:"data:image/webp;base64,"+b64});}setPhotos(p=>[...p,...ajout].slice(0,4));}
  catch(e){toast.error(e instanceof Error?e.message:"Photo illisible");}finally{setBusy("");if(fichier.current)fichier.current.value="";}
 }
 async function enregistrer(){
  setBusy("save");
  try{
   const t=TYPES.includes(type as typeof TYPES[number])?type as typeof TYPES[number]:"boubou";
   if(modele)await agirVitrine({action:"modifier",atelier:aid,modele:modele.id,titre,type:t,description,actif});
   else await agirVitrine({action:"creer",atelier:aid,titre,type:t,description,photos:photos.map(p=>p.b64)});
   toast.success(modele?"Modèle mis à jour":"Modèle ajouté à votre catalogue");onFait();
  }catch(e){toast.error(e instanceof Error?e.message:"Enregistrement impossible");}finally{setBusy("");}
 }
 async function supprimer(){
  if(!modele||!window.confirm("Supprimer ce modèle de votre catalogue ? Les commandes déjà passées restent intactes."))return;
  setBusy("del");try{await agirVitrine({action:"supprimer",atelier:aid,modele:modele.id});toast.success("Modèle supprimé");onFait();}catch(e){toast.error(e instanceof Error?e.message:"Suppression impossible");}finally{setBusy("");}
 }
 const images=modele?modele.photos:photos.map(p=>p.url);
 const pret=titre.trim().length>=2&&(!!modele||photos.length>0)&&!busy;
 return <>
  <Retour onClick={onFermer} label="Mon catalogue"/>
  <Titre>{modele?"Modifier le modèle":"Nouveau modèle"}</Titre>
  <Bloc titre="Photos">
   <div className="grid grid-cols-4 gap-2">{images.map((src,i)=><div key={i} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-white/[.04]"><img src={src} alt="" className="h-full w-full object-cover"/>{!modele&&<button aria-label="Retirer la photo" onClick={()=>setPhotos(p=>p.filter((_,j)=>j!==i))} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"><X className="h-4 w-4"/></button>}</div>)}
    {!modele&&photos.length<4&&<button onClick={()=>fichier.current?.click()} disabled={busy==="photo"} className="grid aspect-[3/4] place-items-center rounded-2xl border border-dashed border-primary/50 text-primary">{busy==="photo"?<Loader2 className="h-6 w-6 animate-spin"/>:<span className="flex flex-col items-center gap-1 text-xs font-semibold"><ImagePlus className="h-6 w-6"/>Ajouter</span>}</button>}
   </div>
   <input ref={fichier} type="file" accept="image/*" multiple className="hidden" onChange={e=>void choisir(e.target.files)}/>
   <p className="text-xs text-muted-foreground">{modele?"Pour changer les photos, supprimez ce modèle et recréez-le.":"Jusqu'à 4 photos : la tenue portée, un mockup, un détail de la broderie. La première sert de couverture."}</p>
  </Bloc>
  <Bloc titre="Informations">
   <label className="block text-sm text-muted-foreground">Nom du modèle<input className="field mt-1" maxLength={120} placeholder="Ex. Grand boubou brodé or" value={titre} onChange={e=>setTitre(e.target.value)}/></label>
   <label className="block text-sm text-muted-foreground">Type de tenue<select className="field mt-1" value={type} onChange={e=>setType(e.target.value)}>{TYPES.map(t=><option key={t} value={t}>{MODELES[t]?.nom??t}</option>)}</select></label>
   <label className="block text-sm text-muted-foreground">Description (facultatif)<textarea className="field mt-1" rows={3} maxLength={1500} placeholder="Tissu conseillé, délai, détails de la broderie…" value={description} onChange={e=>setDescription(e.target.value)}/></label>
   {modele&&<button type="button" onClick={()=>setActif(!actif)} aria-pressed={actif} className="flex w-full items-center justify-between rounded-2xl bg-white/[.04] px-4 py-3 text-left text-sm font-semibold"><span>{actif?"Visible par mes clients":"Masqué pour mes clients"}</span>{actif?<Eye className="h-5 w-5 text-primary"/>:<EyeOff className="h-5 w-5 text-muted-foreground"/>}</button>}
  </Bloc>
  <button className="btn-or w-full py-3.5" disabled={!pret} onClick={()=>void enregistrer()}>{busy==="save"?<Loader2 className="h-5 w-5 animate-spin"/>:<Check className="h-5 w-5"/>}{modele?"Enregistrer":"Ajouter à mon catalogue"}</button>
  {modele&&<button className="btn-ligne w-full py-3 text-rose-300" disabled={!!busy} onClick={()=>void supprimer()}>{busy==="del"?<Loader2 className="h-4 w-4 animate-spin"/>:<Trash2 className="h-4 w-4"/>}Supprimer ce modèle</button>}
 </>;
}
