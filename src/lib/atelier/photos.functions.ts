import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
const schema=z.object({atelier:z.string().uuid(),commande:z.string().uuid()});
async function contexte(user:string,action:string,p:Record<string,unknown>){
 const {supabaseAdmin:sb}=await import("@/integrations/supabase/client.server");
 const rpc=sb.rpc.bind(sb) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>;
 const r=await rpc("tenue_action",{p_user:user,p_action:action,p});
 if(r.error)throw Error("Accès à la photo refusé.");
 return {sb,result:r.data as {path?:string|null;ancien?:string|null}};
}
export const joindrePhotoFinie=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>schema.extend({base64:z.string().min(24).max(2666668).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).parse(v)).handler(async({context,data})=>{
 const p={atelier:data.atelier,commande:data.commande};
 const {sb}=await contexte(context.userId,"photo_autoriser",p);
 const bytes=Uint8Array.from(atob(data.base64),c=>c.charCodeAt(0));
 const txt=(i:number,n:number)=>String.fromCharCode(...bytes.slice(i,i+n));
 if(bytes.length>2000000||txt(0,4)!=="RIFF"||txt(8,4)!=="WEBP")throw Error("Photo WebP invalide.");
 const path=p.atelier+"/"+p.commande+"/"+crypto.randomUUID()+".webp";
 const bucket=sb.storage.from("ateliers");const {error}=await bucket.upload(path,bytes,{contentType:"image/webp",upsert:false});
 if(error)throw Error("Envoi de la photo impossible.");
 try {await contexte(context.userId,"photo_joindre",{...p,path});}catch(e){await bucket.remove([path]);throw e;}
 return {ok:true};
});
export const lirePhotoFinie=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>schema.parse(v)).handler(async({context,data})=>{
 const {sb,result}=await contexte(context.userId,"photo_lire",data);
 if(!result.path)return null;
 const {data:link,error}=await sb.storage.from("ateliers").createSignedUrl(result.path,120);
 if(error)throw Error("Photo indisponible.");
 return link.signedUrl;
});
