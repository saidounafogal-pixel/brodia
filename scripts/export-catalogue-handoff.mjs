// Usage: node scripts/export-catalogue-handoff.mjs BRD-008
// Exécuter exclusivement en local / environnement serveur autorisé.
import {createClient} from "@supabase/supabase-js";
import {createHash} from "node:crypto";
import {mkdtemp, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
const ref=process.argv[2];
if(!ref||!/^BRD-[0-9]{3,8}$/.test(ref))throw Error("Référence BRD valide requise.");
const url="https://gpplgftpmrdnuyhkqivk.supabase.co";
if(process.env.SUPABASE_URL&&process.env.SUPABASE_URL.replace(/\/$/,"")!==url)throw Error("Projet Supabase incorrect.");
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!key)throw Error("SUPABASE_SERVICE_ROLE_KEY doit être fourni par l’environnement serveur sécurisé. Ne pas le coller dans le code ni dans la conversation.");
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const {data,error}=await db.from("brodia_catalogue_handoff").select("payload").eq("reference",ref).single();
if(error||!data)throw Error("Lot privé introuvable ou accès serveur non autorisé.");
const p=data.payload;
if(p?.version!==1||!Array.isArray(p.modeles)||p.modeles.length!==1||p.modeles[0].reference!==ref)throw Error("Lot invalide.");
const files=p.modeles[0].fichiers;
if(!Array.isArray(files)||!files.some(f=>f.format==="dst")||new Set(files.map(f=>f.format)).size!==files.length)throw Error("Formats invalides.");
const expected={
 "BRD-008":{
 dst:"acd3c7e0f0e42a711602ce73c7ff9d969751df758b120261fd1b2b71699bc2f4",
 exp:"7c92120772f615d8155b21eaddb4e98bebdd4752052c6e3362ba337f445cfa4c"
 }
};
for(const f of files){
 if(!["dst","exp","pes","jef","vp3"].includes(f.format)||typeof f.base64!=="string"||!f.base64.length||f.base64.length>1333336||!/^[A-Za-z0-9+/]+={0,2}$/.test(f.base64))throw Error("Fichier invalide.");
 const b=Buffer.from(f.base64,"base64");
 if(!b.length||b.length>1000000)throw Error("Taille invalide.");
 const hash=createHash("sha256").update(b).digest("hex");
 if(expected[ref]&&expected[ref][f.format]!==hash)throw Error("Empreinte incorrecte: "+f.format);
 console.log(f.format.toUpperCase(),b.length,"octets; SHA-256",hash);
}
if(ref==="BRD-008"&&files.length!==2)throw Error("Le lot BRD-008 doit contenir DST et EXP.");
// Répertoire temporaire privé hors dépôt. Ne jamais ajouter les maîtres commerciaux à Git.
const dir=await mkdtemp(join(tmpdir(),"brodia-catalogue-"));
const path=join(dir,"import_catalogue.json");
await writeFile(path,JSON.stringify(p,null,2),{encoding:"utf8",mode:0o600,flag:"wx"});
console.log("Lot récupéré dans :",path);
console.log("Importer dans Admin > Bibliothèque > Importer une collection. Choisir le prix selon la décision du fondateur, examiner les alertes et enregistrer en brouillon.");
