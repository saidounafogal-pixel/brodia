import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {MODELES} from "./mesures";
export const TISSUS=["Bazin riche","Getzner","Wax","Coton","Lin","Voile","Mon propre tissu"] as const;
export const COULEURS=[{nom:"Bleu nuit",hex:"#18334e"},{nom:"Ivoire",hex:"#eee5d3"},{nom:"Émeraude",hex:"#1b4939"},{nom:"Bordeaux",hex:"#642e40"},{nom:"Noir",hex:"#27272a"},{nom:"Bleu ciel",hex:"#a8bfd2"},{nom:"Beige",hex:"#c4a987"},{nom:"Violet",hex:"#6c4b83"}] as const;
export const FILS=[{nom:"Doré",hex:"#d8b36a"},{nom:"Argenté",hex:"#d5d5d5"},{nom:"Bronze",hex:"#b97d49"},{nom:"Noir",hex:"#101010"},{nom:"Blanc",hex:"#ffffff"}] as const;
export const TYPES=["boubou","grand_boubou","caftan","chemise_pantalon","tenue_femme","jupe_pagne","robe"] as const;
export type Tenue={id:string;titre:string;type:string;sexe:string;description:string;photo:string;broderie:{id:string;titre:string;apercu:string|null;credits:number;slug:string}};
export type Eligibilite={id:string;nom:string;whatsapp:string;prix:number;delai:number;mesures:boolean};
export type Offre={tenue_id:string;prix_couture:number;delai:number;actif:boolean};
export type TenueAdmin={id:string;titre:string;type:string;sexe:string;description:string;photo_path:string;broderie_item_id:string;publiee:boolean};
const id=z.string().uuid(), hex=z.string().regex(/^#[0-9a-f]{6}$/i), a={atelier:id};
const schema=z.discriminatedUnion("action",[
z.object({action:z.literal("eligibilite"),tenue:id}),
z.object({action:z.literal("commander"),...a,tenue:id,requete:id,tissu:z.enum(TISSUS),couleur:hex,fil:hex,note:z.string().trim().max(500)}),
z.object({action:z.literal("offres"),...a}),
z.object({action:z.literal("offre"),...a,tenue:id,prix:z.number().int().min(0).max(100000000),delai:z.number().int().min(1).max(90),actif:z.boolean()}),
z.object({action:z.literal("decider"),...a,commande:id,decision:z.enum(["acceptee","refusee"]),motif:z.string().max(500).optional(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}),
z.object({action:z.literal("admin_liste")}),
z.object({action:z.literal("admin_creer"),titre:z.string().trim().min(2).max(120),type:z.enum(TYPES),sexe:z.enum(["homme","femme","enfant"]),description:z.string().max(1500),photo:z.string().url().refine(x=>x.startsWith("https://gpplgftpmrdnuyhkqivk.supabase.co/storage/v1/object/public/catalogue/")),broderie:id}),
z.object({action:z.literal("admin_publier"),tenue:id,publiee:z.boolean()}),
]);
export type ActionTenue=z.infer<typeof schema>;
async function db(){const {supabaseAdmin}=await import("@/integrations/supabase/client.server");return supabaseAdmin;}
export const listeTenues=createServerFn({method:"GET"}).handler(async()=>{
 const sb=await db();const rpc=sb.rpc.bind(sb) as unknown as (n:string,p?:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>;
 const r=await rpc("tenues_publiques");if(r.error)throw Error("Catalogue de tenues indisponible.");return JSON.stringify(r.data);
});
export const actionTenue=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>schema.parse(v)).handler(async({data,context})=>{
 const sb=await db();
 if(data.action.startsWith("admin_")){const {data:u,error}=await sb.auth.admin.getUserById(context.userId);if(error||u.user?.email?.toLowerCase()!=="saidounafogal@gmail.com")throw Error("Accès réservé au fondateur.");}
 const rpc=sb.rpc.bind(sb) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:{message:string}|null}>;
 const p=data.action==="admin_creer"?{...data,mesures:MODELES[data.type]!.cles.filter(c=>c!=="tete")}:data;
 const r=await rpc("tenue_action",{p_user:context.userId,p_action:data.action,p});
 if(r.error){const m=r.error.message;throw Error(m.includes("mensurations")?"Veuillez passer à votre atelier pour vos mensurations.":m.includes("Acquérez")?"Acquérez la broderie dans le catalogue avant acceptation.":"Opération impossible. Vérifiez les informations et vos accès.");}
 return JSON.stringify(r.data);
});
export async function agirTenue<T>(data:ActionTenue):Promise<T>{return JSON.parse(await actionTenue({data})) as T;}
