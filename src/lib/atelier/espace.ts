import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";

export type Espace="admin"|"atelier"|"client"|"visiteur";
export type MonAtelier={id:string;nom:string;slug:string;couleur:string;logo:string|null;whatsapp:string|null;role:"gerant"|"employe"|"client";mode:"broderies"|"tenues"|"les_deux"};
export type MonEspace={espace:Espace;atelier:MonAtelier|null;region?:string|null;type_compte?:"client"|"atelier"|null;fidele?:boolean;test?:PhaseTest};
export type PhaseTest={actif:boolean;dst_par_jour?:number;dst_restants?:number;numerisations_par_jour?:number;numerisations_restantes?:number};
type Rpc=(n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:{message:string}|null}>;
// Tables récentes absentes des types générés : client non typé pour ces deux requêtes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function admin(){const {supabaseAdmin}=await import("@/integrations/supabase/client.server");return supabaseAdmin as any;}
async function rpc(){const sb=await admin();return sb.rpc.bind(sb) as unknown as Rpc;}

/** Espace et atelier de l'utilisateur (couleurs, logo, rôle), calculés côté serveur. */
export const monEspace=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const r=await (await rpc())("mon_espace",{p_user:context.userId});
 if(!r.error && (r.data as MonEspace|null)?.atelier?.role==="gerant") await (await rpc())("brodia_rappel_echeance",{p_user:context.userId});
 return JSON.stringify(r.error?{espace:"visiteur",atelier:null}:r.data);
});

/** Nom, couleur et logo d'un atelier pour sa page de bienvenue (public, aucune donnée personnelle). */
export const atelierPublic=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({slug:z.string().min(1).max(150)}).parse(v)).handler(async({data})=>{
 const r=await (await rpc())("atelier_public",{p_slug:data.slug});
 return JSON.stringify(r.error?null:r.data);
});

const tel=z.string().transform(v=>v.replace(/[\s.()-]/g,"")).pipe(z.string().regex(/^\+?[0-9]{7,15}$/,"Numéro WhatsApp invalide : chiffres seulement, avec l'indicatif (ex. +22790000000)."));
const valider=<T extends z.ZodTypeAny>(s:T)=>(v:unknown):z.infer<T>=>{const r=s.safeParse(v);if(!r.success)throw new Error(r.error.issues[0]?.message||"Informations incomplètes.");return r.data;};

export const rejoindreAtelier=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(valider(z.object({slug:z.string().min(1).max(150),prenom:z.string().trim().min(1,"Prénom obligatoire.").max(100),nom:z.string().trim().min(1,"Nom obligatoire.").max(100),telephone:tel,sexe:z.enum(["homme","femme"]),origine:z.enum(["direct","brodia"]).optional(),campagne:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).optional()}))).handler(async({data,context})=>{
 const r=await (await rpc())("atelier_rejoindre_lien",{p_user:context.userId,p:data});
 if(r.error)throw Error(/Client fidèle/.test(r.error.message)?"Vous êtes déjà client d'un atelier partenaire : vos commandes passent par votre atelier.":/autre atelier/.test(r.error.message)?"Ce compte est déjà client d'un autre atelier.":/Compte atelier/.test(r.error.message)?"Ce compte est un compte atelier. Utilisez un autre compte pour vos commandes personnelles.":"Inscription impossible. Vérifiez vos informations.");
 return JSON.stringify(r.data);
});

export const commanderModele=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(valider(z.object({modele:z.string().uuid().optional(),modele_atelier:z.string().uuid().optional(),atelier:z.string().uuid().optional(),requete:z.string().uuid(),tissu:z.string().max(60),couleur:z.string().regex(/^#[0-9a-f]{6}$/i),fil:z.string().regex(/^#[0-9a-f]{6}$/i).or(z.literal("")),note:z.string().max(1000)}).refine(v=>!!v.modele!==!!v.modele_atelier,"Modèle manquant."))).handler(async({data,context})=>{
 const r=await (await rpc())("client_commander",{p_user:context.userId,p:data});
 if(r.error)throw Error(/nouvelles commandes/.test(r.error.message)?"Votre atelier est complet pour le moment et ne prend pas de nouvelles commandes. Réessayez plus tard ou contactez-le.":/Modèle indisponible/.test(r.error.message)?"Ce modèle n'est plus disponible.":"Commande impossible. Réessayez.");
 return JSON.stringify(r.data);
});

/** Logo de l'atelier (gérant uniquement), image WebP déjà réduite par le navigateur. */
export const logoAtelier=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(valider(z.object({atelier:z.string().uuid(),image:z.string().max(700_000)}))).handler(async({data,context})=>{
 const sb=await admin();
 const {data:m}=await sb.from("atelier_membres").select("role").eq("atelier_id",data.atelier).eq("user_id",context.userId).maybeSingle();
 if(m?.role!=="gerant")throw Error("Action réservée au gérant.");
 const b64=data.image.replace(/^data:image\/webp;base64,/,"");
 const octets=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 if(octets.length<100||octets.length>500_000||String.fromCharCode(...octets.slice(8,12))!=="WEBP")throw Error("Image invalide.");
 const chemin=`ateliers/${data.atelier}-${Date.now()}.webp`;
 const up=await sb.storage.from("catalogue").upload(chemin,octets,{contentType:"image/webp",upsert:false});
 if(up.error)throw Error("Envoi du logo impossible.");
 const url=sb.storage.from("catalogue").getPublicUrl(chemin).data.publicUrl;
 const {error}=await sb.from("ateliers").update({logo_path:url}).eq("id",data.atelier);
 if(error)throw Error("Enregistrement du logo impossible.");
 return url;
});
