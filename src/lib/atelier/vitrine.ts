import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {TYPES} from "./tenues";

/**
 * Catalogue personnalisé d'un atelier : ses propres modèles (photos ou mockups, sans fichier DST)
 * et les modèles BrodIA qu'il masque à ses clients. Tout est contrôlé ici, côté serveur :
 * lecture réservée aux membres et clients de l'atelier, modification réservée au gérant.
 */
export type ModeleAtelier={id:string;titre:string;type:string;description:string;photos:string[];actif:boolean;created_at:string};
export type Vitrine={modeles:ModeleAtelier[];masques:string[];gerant:boolean};

const id=z.string().uuid();
const photo=z.string().min(100).max(1_400_000).regex(/^[A-Za-z0-9+/]+={0,2}$/);
const infos={titre:z.string().trim().min(2,"Nom du modèle trop court.").max(120),type:z.enum(TYPES),description:z.string().trim().max(1500)};
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("lire"),atelier:id}),
 z.object({action:z.literal("creer"),atelier:id,...infos,photos:z.array(photo).min(1,"Ajoutez au moins une photo.").max(4)}),
 z.object({action:z.literal("modifier"),atelier:id,modele:id,...infos,actif:z.boolean()}),
 z.object({action:z.literal("supprimer"),atelier:id,modele:id}),
 z.object({action:z.literal("masquer"),atelier:id,item:id,masque:z.boolean()}),
]);
export type ActionVitrine=z.infer<typeof schema>;
const valider=(v:unknown)=>{const r=schema.safeParse(v);if(!r.success)throw new Error(r.error.issues[0]?.message||"Informations incomplètes.");return r.data;};

// Table récente absente des types générés.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function db(){const {supabaseAdmin}=await import("@/integrations/supabase/client.server");return supabaseAdmin as any;}

function octetsWebp(b64:string){
 const o=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 if(o.length<100||o.length>1_000_000||String.fromCharCode(...o.slice(0,4))!=="RIFF"||String.fromCharCode(...o.slice(8,12))!=="WEBP")throw Error("Photo invalide : utilisez une image JPG, PNG ou WebP.");
 return o;
}

export const actionVitrine=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(valider).handler(async({data,context})=>{
 const sb=await db();
 const {data:membre}=await sb.from("atelier_membres").select("role").eq("atelier_id",data.atelier).eq("user_id",context.userId).maybeSingle();
 const gerant=membre?.role==="gerant";
 if(data.action==="lire"){
  let client=false;
  if(!membre){const {data:c}=await sb.from("atelier_clients").select("id").eq("atelier_id",data.atelier).eq("user_id",context.userId).maybeSingle();client=!!c;}
  if(!membre&&!client)throw Error("Accès refusé.");
  let q=sb.from("atelier_modeles").select("id,titre,type,description,photos,actif,created_at").eq("atelier_id",data.atelier).order("created_at",{ascending:false}).limit(300);
  if(!membre)q=q.eq("actif",true);
  const [{data:modeles,error},{data:a}]=await Promise.all([q,sb.from("ateliers").select("catalogue_masques").eq("id",data.atelier).maybeSingle()]);
  if(error)throw Error("Catalogue indisponible.");
  return JSON.stringify({modeles:modeles??[],masques:a?.catalogue_masques??[],gerant} satisfies Vitrine);
 }
 if(!gerant)throw Error("Action réservée au gérant de l'atelier.");
 const bucket=sb.storage.from("catalogue");
 if(data.action==="creer"){
  const {count}=await sb.from("atelier_modeles").select("id",{count:"exact",head:true}).eq("atelier_id",data.atelier);
  if((count??0)>=300)throw Error("Limite de 300 modèles atteinte.");
  const fichiers=data.photos.map(octetsWebp),chemins:string[]=[];
  try{
   for(const o of fichiers){
    const chemin=`ateliers/${data.atelier}/modeles/${crypto.randomUUID()}.webp`;
    const up=await bucket.upload(chemin,o,{contentType:"image/webp",upsert:false});
    if(up.error)throw Error("Envoi de la photo impossible.");
    chemins.push(chemin);
   }
   const photos=chemins.map(c=>bucket.getPublicUrl(c).data.publicUrl as string);
   const {data:m,error}=await sb.from("atelier_modeles").insert({atelier_id:data.atelier,titre:data.titre,type:data.type,description:data.description,photos,created_by:context.userId}).select("id").single();
   if(error)throw Error("Enregistrement du modèle impossible.");
   return JSON.stringify(m);
  }catch(e){if(chemins.length)await bucket.remove(chemins);throw e;}
 }
 if(data.action==="modifier"){
  const {data:m,error}=await sb.from("atelier_modeles").update({titre:data.titre,type:data.type,description:data.description,actif:data.actif,updated_at:new Date().toISOString()}).eq("id",data.modele).eq("atelier_id",data.atelier).select("id").maybeSingle();
  if(error||!m)throw Error("Modification impossible.");
  return JSON.stringify(m);
 }
 if(data.action==="supprimer"){
  const {data:m,error}=await sb.from("atelier_modeles").delete().eq("id",data.modele).eq("atelier_id",data.atelier).select("photos").maybeSingle();
  if(error||!m)throw Error("Suppression impossible.");
  // Les commandes passées gardent leur photo : on ne retire du stockage que les images qu'aucune commande n'affiche.
  const prefixe=bucket.getPublicUrl("").data.publicUrl as string;
  const libres:string[]=[];
  for(const url of (m.photos as string[])){
   const {count}=await sb.from("commandes_atelier").select("id",{count:"exact",head:true}).eq("atelier_id",data.atelier).eq("personnalisation->>photo",url);
   if(!count&&url.startsWith(prefixe))libres.push(url.slice(prefixe.length));
  }
  if(libres.length)await bucket.remove(libres);
  return JSON.stringify({ok:true});
 }
 // Masquer ou réafficher un modèle BrodIA dans le catalogue des clients.
 const {data:item}=await sb.from("catalogue_items").select("id").eq("id",data.item).eq("published",true).maybeSingle();
 if(!item)throw Error("Modèle introuvable.");
 const {data:a}=await sb.from("ateliers").select("catalogue_masques").eq("id",data.atelier).maybeSingle();
 const set=new Set<string>(a?.catalogue_masques??[]);
 if(data.masque)set.add(data.item);else set.delete(data.item);
 const {error}=await sb.from("ateliers").update({catalogue_masques:[...set]}).eq("id",data.atelier);
 if(error)throw Error("Enregistrement impossible.");
 return JSON.stringify({masques:[...set]});
});
export async function agirVitrine<T>(data:ActionVitrine):Promise<T>{return JSON.parse(await actionVitrine({data})) as T;}
