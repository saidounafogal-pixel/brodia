import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
export const REGIONS=[["NE-1","Agadez"],["NE-2","Diffa"],["NE-3","Dosso"],["NE-4","Maradi"],["NE-5","Tahoua"],["NE-6","Tillabéri"],["NE-7","Zinder"],["NE-8","Niamey"]] as const;
export const CATEGORIES=["tissu","fil","fournitures","electricite","salaires","loyer","transport","materiel","autre"] as const;
export const LIB_CATEGORIE:Record<typeof CATEGORIES[number],string>={tissu:"Tissu",fil:"Fil",fournitures:"Fournitures",electricite:"Électricité",salaires:"Salaires",loyer:"Loyer",transport:"Transport",materiel:"Matériel",autre:"Autre"};
const id=z.string().uuid(),region=z.string().regex(/^NE-[1-8]$/),ville=z.string().trim().min(2).max(100),aid={atelier:id};
async function rpc(n:string,p:Record<string,unknown>){const {supabaseAdmin}=await import("@/integrations/supabase/client.server");const call=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:{message:string}|null}>;const r=await call(n,p);if(r.error)throw Error("Opération impossible. Vérifiez les informations et vos droits.");return JSON.stringify(r.data);}
export const profilSaaS=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.discriminatedUnion("action",[z.object({action:z.literal("configurer"),type:z.enum(["client","atelier"]),region,ville}),z.object({action:z.literal("selection"),...aid})]).parse(v)).handler(({data,context})=>rpc("brodia_profile",{p_user:context.userId,p:data}));
export const annuaire=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({region:region.nullable()}).parse(v)).handler(({data})=>rpc("brodia_directory",{p_region:data.region}));
const schema=z.discriminatedUnion("action",[
z.object({action:z.literal("atelier"),...aid}),z.object({action:z.literal("localisation"),...aid,region,ville,public:z.boolean()}),z.object({action:z.literal("facture"),...aid,reference:z.string().trim().min(5).max(100)}),
z.object({action:z.literal("finance"),...aid}),z.object({action:z.literal("operation"),...aid,requete:id,type:z.enum(["recette","depense","encaissement","remboursement"]),mode:z.enum(["especes","mobile","virement","autre"]),montant:z.number().int().min(1).max(100000000),libelle:z.string().max(200),commande:id.optional(),categorie:z.enum(CATEGORIES).optional()}),
z.object({action:z.literal("annuler_operation"),...aid,operation:id,motif:z.string().trim().min(3).max(200)}),
z.object({action:z.literal("disponibilite"),...aid,ouvert:z.boolean(),message:z.string().max(200)}),
z.object({action:z.literal("import_clients"),...aid,clients:z.array(z.object({prenom:z.string().trim().min(1).max(100),nom:z.string().trim().min(1).max(100),telephone:z.string().trim().min(7).max(20),sexe:z.enum(["homme","femme"])})).min(1).max(500)}),
z.object({action:z.literal("favoris")}),z.object({action:z.literal("favori"),item:id,actif:z.boolean()}),z.object({action:z.literal("avis"),commande:id,note:z.number().int().min(1).max(5),commentaire:z.string().max(500)}),
z.object({action:z.literal("admin")}),z.object({action:z.literal("verification"),...aid,verifie:z.boolean()}),z.object({action:z.literal("valider_facture"),facture:id,valider:z.boolean()})]);
export type SaaSAction=z.infer<typeof schema>;
const saas=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>schema.parse(v)).handler(({data,context})=>rpc("brodia_saas",{p_user:context.userId,p:data}));
export async function agirSaaS<T>(data:SaaSAction):Promise<T>{return JSON.parse(await saas({data})) as T;}

export const croissance=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(({context})=>rpc("brodia_growth",{p_user:context.userId}));
