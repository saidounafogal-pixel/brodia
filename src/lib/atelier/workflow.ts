import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";

/** Les 13 états d'une commande, dans l'ordre du parcours. */
export const STATUTS=["nouvelle","etude","precisions","devis","confirmee","acompte","production","broderie","couture","finitions","prete","livree","annulee"] as const;
export type Statut=typeof STATUTS[number];
export const LIB_STATUT:Record<Statut,string>={nouvelle:"Nouvelle demande",etude:"En cours d'étude",precisions:"En attente de précisions",devis:"Devis envoyé",confirmee:"Commande confirmée",acompte:"En attente d'acompte",production:"En production",broderie:"Broderie en cours",couture:"Couture en cours",finitions:"Finitions",prete:"Prête à récupérer",livree:"Livrée",annulee:"Annulée ou refusée"};
/** Transitions proposées à l'atelier (le serveur reste seul juge). */
export const SUIVANTS:Record<Statut,Statut[]>={nouvelle:["etude","precisions","devis","confirmee","production","annulee"],etude:["precisions","devis","confirmee","production","annulee"],precisions:["etude","devis","confirmee","production","annulee"],devis:["etude","annulee"],confirmee:["acompte","production","broderie","annulee"],acompte:["confirmee","production","annulee"],production:["broderie","couture","prete","annulee"],broderie:["couture","prete","annulee"],couture:["finitions","prete","annulee"],finitions:["prete"],prete:["livree"],livree:[],annulee:[]};
/** Chronologie simplifiée montrée au client. */
export const ETAPES_CLIENT:{titre:string;statuts:Statut[]}[]=[{titre:"Demande",statuts:["nouvelle","etude","precisions"]},{titre:"Devis",statuts:["devis"]},{titre:"Confirmée",statuts:["confirmee","acompte"]},{titre:"Confection",statuts:["production","broderie","couture","finitions"]},{titre:"Prête",statuts:["prete"]},{titre:"Livrée",statuts:["livree"]}];

export type Espace="admin"|"atelier"|"client";
type Rpc=(n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:{message:string}|null}>;
async function rpc(){const {supabaseAdmin}=await import("@/integrations/supabase/client.server");return supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as Rpc;}

export const espaceUtilisateur=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const r=await (await rpc())("espace_utilisateur",{p_user:context.userId});
 return (r.error?"atelier":r.data) as Espace;
});

const id=z.string().uuid(),montant=z.number().int().min(0).max(100000000);
const wf=z.object({atelier:id,commande:id,op:z.enum(["statut","priorite","reception"]).default("statut"),vers:z.enum(STATUTS).optional(),note:z.string().trim().max(1000).optional(),prix:montant.optional(),acompte_demande:montant.optional(),acompte_recu:montant.optional(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()});
const ERREURS:[RegExp,string][]=[[/Broderie à acquérir/,"Acquérez d'abord la broderie (bouton dans la commande)."],[/Motif obligatoire/,"Indiquez le motif."],[/Prix obligatoire/,"Indiquez le prix du devis."],[/réservée au gérant/,"Action réservée au gérant."],[/Transition/,"Cette étape n'est pas possible maintenant."]];
export const workflowCommande=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>wf.parse(v)).handler(async({data,context})=>{
 const r=await (await rpc())("commande_workflow",{p_user:context.userId,p:data});
 if(r.error){const m=ERREURS.find(([re])=>re.test(r.error!.message));throw Error(m?m[1]:"Opération impossible. Vérifiez vos accès.");}
 return JSON.stringify(r.data);
});

export type Vitrine={atelier:{id:string;nom:string;slug:string;couleur:string;ville:string|null;adresse:string|null;whatsapp:string|null;description:string;horaires:string;specialites:string;mode:"broderies"|"tenues"|"les_deux"};modeles:{id:string;titre:string;type:string;sexe:string;description:string;photo:string;broderie:{id:string;titre:string;apercu:string|null;slug:string};prix:number;delai:number}[]};
const vit=z.discriminatedUnion("action",[z.object({action:z.literal("lire"),atelier:id}),z.object({action:z.literal("enregistrer"),atelier:id,description:z.string().max(600),horaires:z.string().max(200),specialites:z.string().max(300),adresse:z.string().max(200),ville:z.string().max(100),mode:z.enum(["broderies","tenues","les_deux"])})]);
export const vitrine=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>vit.parse(v)).handler(async({data,context})=>{
 const r=await (await rpc())("vitrine_action",{p_user:context.userId,p:data});
 if(r.error)throw Error(/gérant/.test(r.error.message)?"Action réservée au gérant.":"Vitrine indisponible.");
 return JSON.stringify(r.data);
});
