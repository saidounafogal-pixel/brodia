import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {MODELES,MESURES,valeurValide,CLE_PERSO,type Cle} from "./mesures";
const id=z.string().uuid();
const txt=z.string().trim().min(1).max(100);
const tel=z.string().transform((v)=>v.replace(/[\s.()-]/g,"")).pipe(z.string().regex(/^\+?[0-9]{7,15}$/,"Numéro WhatsApp invalide : chiffres seulement, avec l'indicatif (ex. +22790000000)."));
const txtMsg=(n:string)=>z.string().trim().min(1,`${n} obligatoire.`).max(100);
const a={atelier:id};
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("liste")}),
 z.object({action:z.literal("creer"),nom:txt.min(2),region:z.string().regex(/^NE-[1-8]$/),ville:z.string().trim().min(2).max(100),whatsapp:tel.or(z.literal("")),source:z.literal("terrain").optional()}),
 z.object({action:z.literal("ouvrir"),...a}),
 z.object({action:z.literal("client"),...a,nom:txtMsg("Nom"),prenom:txtMsg("Prénom"),telephone:tel,sexe:z.enum(["homme","femme"])}),
 z.object({action:z.literal("mesure"),...a,client:id,requete:id,modele:z.string().refine(v=>Object.hasOwn(MODELES,v)),mesures:z.record(z.number()).refine(m=>Object.keys(m).length>0&&Object.entries(m).every(([k,v])=>Object.hasOwn(MESURES,k)?valeurValide(k as Cle,v):CLE_PERSO.test(k)&&Number.isFinite(v)&&v>0&&v<=250&&Number.isInteger(v*2)),"Une mesure est hors des limites habituelles.")}),
 z.object({action:z.literal("mesure_supprimer"),...a,fiche:id}),
 z.object({action:z.literal("mesures_config"),...a,config:z.object({masquees:z.array(z.string().refine(k=>Object.hasOwn(MESURES,k))).max(40),perso:z.array(z.object({cle:z.string().regex(CLE_PERSO),nom:z.string().trim().min(2).max(40)})).max(30)})}),
 z.object({action:z.literal("localisation_atelier"),...a,latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),adresse:z.string().trim().max(200).optional()}),
 z.object({action:z.literal("message_client"),...a,client:id,type:z.enum(["message","localisation"]).default("message"),corps:z.string().trim().max(1000)}),
 z.object({action:z.literal("commande"),...a,client:id,fiche:id,date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),description:z.string().max(500),prix:z.number().int().min(0).max(100000000).nullable(),acompte:z.number().int().min(0).max(100000000)}),
 z.object({action:z.literal("avancer"),...a,commande:id,etape:z.enum(["recue","coupe","broderie","couture","finition","prete","livree"])}),
 z.object({action:z.literal("message"),...a,commande:id,corps:z.string().trim().min(1).max(1000)}),
 z.object({action:z.literal("relance"),...a,commande:id,corps:z.string().max(1000)}),
 z.object({action:z.literal("reglages"),...a,nom:txt.min(2),couleur:z.string().regex(/^#[0-9a-f]{6}$/i),whatsapp:tel.or(z.literal(""))}),
 z.object({action:z.literal("inviter"),...a,type:z.enum(["client","employe"]),client:id.optional()}),
 z.object({action:z.literal("rejoindre"),code:id}),
 z.object({action:z.literal("admin_liste")}),
 z.object({action:z.literal("admin_statut"),...a,statut:z.enum(["actif","suspendu"])}),
]);
export type Action=z.infer<typeof schema>;
export const carnet=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>{const r=schema.safeParse(v);if(!r.success)throw new Error(r.error.issues[0]?.message&&r.error.issues[0].message!=="Invalid"?r.error.issues[0].message:"Informations incomplètes ou invalides.");return r.data;}).handler(async({data,context})=>{
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
 // Fonction nouvelle, types générés après migration. Identité tirée du JWT, jamais de l'entrée.
 if(data.action==="admin_liste"||data.action==="admin_statut"){
 const {data:u,error}=await supabaseAdmin.auth.admin.getUserById(context.userId);
 if(error||u.user?.email?.toLowerCase()!=="saidounafogal@gmail.com")throw Error("Accès réservé au fondateur.");
 }
 const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:{message:string}|null}>;
 const res=await rpc("carnet_action",{p_user:context.userId,p_action:data.action,p:data});
 if(res.error){const m=res.error.message;throw Error(/utilisée par une commande/.test(m)?"Cette fiche sert à une commande : elle ne peut pas être supprimée.":/Localisation indisponible/.test(m)?"Enregistrez d'abord la position de l'atelier dans les réglages.":"Opération impossible. Vérifiez vos accès et les informations saisies.");}
 return JSON.stringify(res.data);
});
export async function agir<T>(data:Action):Promise<T>{return JSON.parse(await carnet({data})) as T;}

export const accueilInvitation=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({slug:z.string().max(150),code:id}).parse(v)).handler(async({data})=>{
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
 const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:{message:string}|null}>;
 const r=await rpc("carnet_invitation",{p_slug:data.slug,p_code:data.code});
 if(r.error)throw Error("Invitation indisponible.");
 return JSON.stringify(r.data);
});
