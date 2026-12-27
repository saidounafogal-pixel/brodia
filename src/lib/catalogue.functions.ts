import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { FORMATS_MAITRES, BUCKET_MAITRES, cheminMaitre, manifeste } from "./catalogue-maitres";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Achat d'un modèle du catalogue avec des crédits (atomique, côté base). */
export const acheterModele = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ itemId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Un client final d'atelier n'achète jamais de fichier machine (contrôle serveur).
    const esp = await (supabaseAdmin.rpc as unknown as (n: string, p: Record<string, unknown>) => Promise<{ data: unknown }>)("espace_utilisateur", { p_user: context.userId });
    if (esp.data !== "atelier" && esp.data !== "admin") return { ok: false as const, code: "client", message: "Les fichiers machine sont réservés aux ateliers." };
    const { data: r, error } = await supabaseAdmin.rpc("buy_item", { _user_id: context.userId, _item_id: data.itemId });
    if (error) {
      if (/CREDITS_EPUISES/.test(error.message)) return { ok: false as const, code: "credits", message: "Crédits insuffisants pour ce modèle." };
      if (/LIMITE_TEST/.test(error.message)) return { ok: false as const, code: "limite", message: "Phase de test : vous avez atteint la limite de nouveaux modèles pour aujourd'hui. Revenez demain." };
      if (/MODELE_INDISPONIBLE/.test(error.message)) return { ok: false as const, code: "indispo", message: "Ce modèle n'est plus disponible." };
      return { ok: false as const, code: "erreur", message: "Achat impossible pour le moment." };
    }
    return { ok: true as const, deja: r === "DEJA_ACHETE" };
  });

/** Plan source d'un modèle acheté : le fichier machine est fabriqué dans le téléphone, à la taille choisie. */
export const planModele = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ itemId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const espace=await (supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>)("espace_utilisateur",{p_user:context.userId});if(espace.error||(espace.data!=="atelier"&&espace.data!=="admin"))throw Error("Fichiers machine réservés aux ateliers.");
    const [{ data: achat }, { data: admin }] = await Promise.all([
      supabaseAdmin.from("purchases").select("id").eq("user_id", context.userId).eq("item_id", data.itemId).maybeSingle(),
      supabaseAdmin.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    if (!achat && admin !== true) throw new Error("Modèle non acheté.");
    const { data: item } = await supabaseAdmin.from("catalogue_items").select("slug,title,width_mm,fabric").eq("id", data.itemId).maybeSingle();
    if (!item) throw new Error("Modèle introuvable.");
    const { data: src } = await supabaseAdmin.from("catalogue_sources").select("plan,width_mm").eq("item_id", data.itemId).maybeSingle();
    if (src && manifeste(src.plan)) throw Error("Ce modèle est un fichier maître : choisissez un format de téléchargement.");
    if (src) return { title: item.title, slug: item.slug, plan: JSON.stringify(src.plan), width: Number(src.width_mm) };
    throw new Error("Fichier source manquant.");
  });

/** Lien de téléchargement signé (10 min) pour un fichier d'une de mes numérisations. */
export const lienFichier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ designId: z.string().uuid(), format: z.enum(["dst", "exp", "preview", "source"]), emplacement: z.number().int().min(0).max(6).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const espace=await (supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>)("espace_utilisateur",{p_user:context.userId});if(espace.error||(espace.data!=="atelier"&&espace.data!=="admin"))throw Error("Fichiers machine réservés aux ateliers.");
    const { data: d } = await supabaseAdmin.from("designs").select("user_id,title,dst_path,exp_path,preview_path,source_path,stats,paye").eq("id", data.designId).maybeSingle();
    if (!d || d.user_id !== context.userId) throw new Error("Fichier introuvable.");
    // Fichiers machine : seulement après paiement du prix calculé (l'aperçu et la photo restent libres)
    if ((data.format === "dst" || data.format === "exp") && !d.paye) {
      const { data: admin } = await supabaseAdmin.rpc("has_role", { _user_id: context.userId, _role: "admin" });
      if (admin !== true) throw new Error("Fichier à régler avant téléchargement.");
    }
    const emp = data.emplacement ? ((d.stats as { emplacements?: Record<string, string>[] } | null)?.emplacements?.[data.emplacement] ?? null) : null;
    const path = emp ? emp[data.format] : { dst: d.dst_path, exp: d.exp_path, preview: d.preview_path, source: d.source_path }[data.format];
    if (!path) throw new Error("Fichier indisponible.");
    const nom = `${(d.title || "broderie").replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 40)}${emp?.["nom"] ? "_" + emp["nom"] : ""}.${data.format === "preview" ? "png" : data.format === "source" ? "jpg" : data.format}`;
    const { data: s, error } = await supabaseAdmin.storage.from("designs").createSignedUrl(path, 600, { download: nom });
    if (error || !s) throw new Error("Lien indisponible.");
    return { url: s.signedUrl };
  });

/** Un lien privé n'est accordé qu'après achat, pour un format présent au manifeste.
 * La source peut être retirée de la vente sans retirer l'accès des acheteurs. */
export const lienMaitre=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((i:unknown)=>z.object({itemId:z.string().uuid(),format:z.enum(FORMATS_MAITRES)}).parse(i))
  .handler(async({data,context})=>{
    const {supabaseAdmin:db}=await import("@/integrations/supabase/client.server");
    const espace=await (db.rpc.bind(db) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>)("espace_utilisateur",{p_user:context.userId});if(espace.error||(espace.data!=="atelier"&&espace.data!=="admin"))throw Error("Fichiers machine réservés aux ateliers.");
    const {data:achat,error}=await db.from("purchases").select("id").eq("user_id",context.userId).eq("item_id",data.itemId).maybeSingle();
    if(error||!achat)throw Error("Modèle non acheté.");
    const {data:src,error:es}=await db.from("catalogue_sources").select("plan").eq("item_id",data.itemId).maybeSingle();
    const f=manifeste(src?.plan)?.fichiers[data.format],path=cheminMaitre(data.itemId,data.format);
    if(es||!f||f.path!==path)throw Error("Format indisponible.");
    const {data:item}=await db.from("catalogue_items").select("slug").eq("id",data.itemId).maybeSingle();
    if(!item)throw Error("Modèle indisponible.");
    const {data:s,error:err}=await db.storage.from(BUCKET_MAITRES).createSignedUrl(path,120,{download:item.slug+"."+data.format});
    if(err||!s)throw Error("Téléchargement indisponible.");
    return {url:s.signedUrl};
  });

const colonnesCatalogue="id,slug,title,description,category,tags,price_credits,width_mm,height_mm,points,threads,fabric,preview_path,featured,sales_count,created_at,stats";
export const mesModelesCatalogue=createServerFn({method:"GET"})
  .middleware([requireSupabaseAuth])
  .handler(async({context})=>{
    const {supabaseAdmin:db}=await import("@/integrations/supabase/client.server");
    const resultat=[];
    for(let debut=0;;debut+=100){
      const {data:achats,error}=await db.from("purchases").select("item_id,created_at").eq("user_id",context.userId).order("created_at",{ascending:false}).order("id").range(debut,debut+99);
      if(error)throw Error("Achats indisponibles.");
      if(!achats.length)break;
      const {data:items,error:ei}=await db.from("catalogue_items").select(colonnesCatalogue).in("id",achats.map(a=>a.item_id));
      if(ei)throw Error("Modèles indisponibles.");
      for(const a of achats){const item=items.find(m=>m.id===a.item_id);if(item)resultat.push({created_at:a.created_at,item});}
      if(achats.length<100)break;
    }
    return resultat;
  });

export const ficheAchetee=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((i:unknown)=>z.object({slug:z.string().min(1).max(120)}).parse(i))
  .handler(async({data,context})=>{
    const {supabaseAdmin:db}=await import("@/integrations/supabase/client.server");
    const {data:item}=await db.from("catalogue_items").select(colonnesCatalogue).eq("slug",data.slug).maybeSingle();
    if(!item)return null;
    const {data:achat,error}=await db.from("purchases").select("id").eq("user_id",context.userId).eq("item_id",item.id).maybeSingle();
    return !error&&achat?item:null;
  });

/** Renommer une de mes numérisations. */
export const renommerNumerisation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ designId: z.string().uuid(), titre: z.string().trim().min(2).max(80) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("designs").update({ title: data.titre, updated_at: new Date().toISOString() }).eq("id", data.designId).eq("user_id", context.userId);
    if (error) throw new Error("Renommage impossible.");
    return { ok: true };
  });

/** Prix d'une de mes numérisations (calculé par le serveur sur le DST enregistré) et état du paiement. */
export const prixMaNumerisation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ designId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const d = await prixServeur(supabaseAdmin, data.designId, context.userId);
    const { data: p } = await supabaseAdmin.from("profiles").select("credits").eq("id", context.userId).maybeSingle();
    return { prix: d.prix, paye: d.paye, detail: d.detail, solde: Number(p?.credits ?? 0) };
  });

/** Règlement d'une numérisation : le prix est relu en base (fixé par le serveur), jamais envoyé par le client. */
export const payerMaNumerisation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ designId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const espace = await (supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n: string, p: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)("espace_utilisateur", { p_user: context.userId });
    if (espace.error || (espace.data !== "atelier" && espace.data !== "admin")) throw Error("Fichiers machine réservés aux ateliers.");
    const d = await prixServeur(supabaseAdmin, data.designId, context.userId);
    if (d.paye) return { ok: true as const, paye: true, prix: d.prix };
    const { data: r, error } = await (supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n: string, p: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)("facturer_design", { _design_id: data.designId, _prix: d.prix, _cout_usd: d.detail?.coutIaUsd ?? 0 });
    if (error) throw Error("Paiement impossible. Réessayez.");
    const res = r as { paye: boolean; reste?: number; solde?: number };
    if (!res.paye) return { ok: false as const, paye: false, prix: d.prix, manque: Math.max(0, (res.reste ?? d.prix) - (res.solde ?? 0)) };
    return { ok: true as const, paye: true, prix: d.prix };
  });

type DbServeur = { from: (t: string) => any; storage: { from: (b: string) => { download: (p: string) => Promise<{ data: Blob | null; error: unknown }> } } };
async function prixServeur(db: DbServeur, designId: string, userId: string) {
  const { data: d } = await db.from("designs").select("user_id,status,paye,prix_credits,dst_path,stats").eq("id", designId).maybeSingle();
  if (!d || d.user_id !== userId || d.status !== "pret") throw Error("Fichier introuvable.");
  const stats = (d.stats ?? {}) as { complexite?: import("./tarif-numerisation").DetailPrix; emplacements?: { dst?: string }[] };
  if (d.prix_credits && stats.complexite) return { prix: Number(d.prix_credits), paye: !!d.paye, detail: stats.complexite };
  // prix absent (ancien fichier, calcul interrompu) : recalculé sur les DST stockés
  const chemins = [d.dst_path, ...(stats.emplacements ?? []).slice(1).map((e) => e.dst)].filter((x): x is string => !!x);
  const dsts: Uint8Array[] = [];
  for (const c of chemins) { const { data: f } = await db.storage.from("designs").download(c); if (f) dsts.push(new Uint8Array(await f.arrayBuffer())); }
  if (!dsts.length) throw Error("Fichier indisponible.");
  const { calculerPrix } = await import("./prix-numerisation.server");
  const detail = await calculerPrix(db, designId, dsts);
  await db.from("designs").update({ prix_credits: detail.prix, stats: { ...(d.stats ?? {}), complexite: detail } }).eq("id", designId);
  return { prix: detail.prix, paye: !!d.paye, detail };
}
