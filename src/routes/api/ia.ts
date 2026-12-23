import { createFileRoute } from "@tanstack/react-router";
import { SYSTEM, analysePrompt, CORRECTION_PROMPT, FILS_SYSTEM, filsPrompt, extractJson, CONTROLE_SYSTEM, LOCALISER_SYSTEM, VECTORISER_REGLES, RECONSTITUER_LOIS, FICHE_SYSTEM, GEOMETRIE_SYSTEM, GEOMETRIE_CORRECTION } from "@/lib/broderie/prompts";

import { ATELIER_SYSTEM, AUDIT_DESSIN_ATELIER, INVENTAIRE_ATELIER } from "@/lib/broderie/atelier-prompt";
import { requeteAtelierAutorisee } from "@/lib/broderie/import-test";
import { ATELIER_MODELES, ATELIER_MAX_APPELS_DESIGN, politiqueAtelier, messageAtelier } from "@/lib/broderie/politique-atelier";
import { lirePlanAtelier } from "@/lib/broderie/atelier";
import { reprisePossible } from "@/lib/broderie/photo-adaptative";
const modeleAtelier = () => ATELIER_MODELES.principal.model;

type Img = { label: string; data: string };
type Body = { moteur?: "atelier"; kind: "analyse" | "correction" | "fils" | "controle" | "inventaire" | "localiser" | "vectoriser" | "reconstituer" | "fiche" | "geometrie" | "echec"; erreur?: string; consigne?: string; modeleFiche?: "gpt" | "claude"; groupes?: { i: number; couleur: string; part: number }[]; proposition?: Record<number, string>; designId?: string; inventaire?: string; title?: string; widthCm?: number; W?: number; H?: number; images: Img[]; plan?: unknown; formes?: unknown[] };

const MAX_PAYLOAD = 8 * 1024 * 1024;

/** Appel Gemini (réponse JSON). Renvoie le texte, les jetons et l'erreur éventuelle. */
async function gemini(system: string, images: Img[], consigne: string, maxTokens = 8192, reflexion = 0, delai = 55_000) {
  const key = process.env["GEMINI_API_KEY"];
  // modèle principal puis secours : si l'un est saturé (« high demand ») ou trop lent, on passe au suivant
  // tâches légères (repérage, fils, contrôle) : modèles « lite » rapides ; mise au propre : le modèle Flash complet
  const leger = reflexion === 0;
  const liste = leger ? ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-flash-latest"] : ["gemini-3.5-flash", "gemini-flash-latest", "gemini-3.5-flash-lite"];
  const modeles = [...new Set([...(process.env["GEMINI_MODEL"] && !leger ? [process.env["GEMINI_MODEL"]] : []), ...liste])];
  if (!key) return { texte: "", tin: 0, tout: 0, erreur: "pas de clé Gemini", model: modeles[0]! };
  const parts: unknown[] = [];
  for (const im of images) { parts.push({ text: String(im.label).slice(0, 300) }); parts.push({ inline_data: { mime_type: "image/jpeg", data: im.data } }); }
  parts.push({ text: consigne });
  let derniere = "";
  for (const model of modeles) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, thinkingConfig: { thinkingLevel: leger ? "minimal" : "low" } } }),
        signal: AbortSignal.timeout(delai),
      });
      const brut = await r.text();
      let j: { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }; error?: { message?: string } } = {};
      try { j = JSON.parse(brut); } catch { j = { error: { message: brut.slice(0, 120) } }; }
      const texte = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
      if (r.ok && texte) return { texte, tin: j.usageMetadata?.promptTokenCount ?? 0, tout: j.usageMetadata?.candidatesTokenCount ?? 0, erreur: null, model };
      derniere += ` | ${model}: ${(j.error?.message ?? `réponse vide (${j.candidates?.[0]?.finishReason ?? r.status})`).slice(0, 70)}`;
    } catch (e) { derniere += ` | ${model}: ${e instanceof Error ? e.message.slice(0, 60) : "erreur"}`; }
  }
  return { texte: "", tin: 0, tout: 0, erreur: derniere.slice(3, 400) || "erreur", model: modeles[0]! };
}

/** Claude (via OpenRouter), réponse complète en une fois : pour les tâches courtes (repérage, fils, contrôle). */
async function claude(system: string, images: Img[], consigne: string, maxTokens = 2048, modele?: string, delai = 80_000, provider?: {max_price:{prompt:number;completion:number}}) {
  const key = process.env["OPENROUTER_API_KEY"];
  const model = modele || process.env["OPENROUTER_MODEL"] || "anthropic/claude-opus-5.5";
  if (!key) return { texte: "", tin: 0, tout: 0, erreur: "pas de clé OpenRouter", model, cout: null as number | null };
  try {
    const content: unknown[] = [];
    for (const im of images) { content.push({ type: "text", text: String(im.label).slice(0, 300) }); content.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${im.data}` } }); }
    content.push({ type: "text", text: consigne + "\nRéponds uniquement par le JSON demandé." });
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "x-title": "BrodIA" },
      body: JSON.stringify({ model, max_tokens: maxTokens, ...(provider ? {provider} : {}), usage: { include: true }, messages: [{ role: "system", content: system }, { role: "user", content }] }),
      signal: AbortSignal.timeout(delai),
    });
    const j = (await r.json().catch(() => ({}))) as { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number }; error?: { message?: string } };
    const texte = j.choices?.[0]?.message?.content ?? "";
    const erreur = !r.ok || !texte ? `${r.status} ${j.error?.message ?? "réponse vide"}`.slice(0, 200) : j.choices?.[0]?.finish_reason === "length" ? "Réponse tronquée" : null;
    return { texte, tin: j.usage?.prompt_tokens ?? 0, tout: j.usage?.completion_tokens ?? 0, erreur, model, cout: Number(j.usage?.cost ?? 0) || null };
  } catch (e) { return { texte: "", tin: 0, tout: 0, erreur: e instanceof Error ? e.message.slice(0, 200) : "erreur", model }; }
}

/** Appel Atelier plafonné ; aucun fallback vers le modèle historique. */
async function appelAtelier(kind:"localiser"|"inventaire"|"geometrie"|"controle",system:string,images:Img[],consigne:string,reprise=false){
  const p=politiqueAtelier(kind,reprise);
  return claude(system,images,consigne,p.maxTokens,p.model,kind==="geometrie"||kind==="inventaire"?170_000:80_000,p.provider);
}

/** Toutes les tâches vont à Claude ; Gemini ne sert qu'en secours si Claude est indisponible (clé absente, crédits épuisés, panne). */
async function ia(system: string, images: Img[], consigne: string, maxTokens = 2048) {
  const c = await claude(system, images, consigne, maxTokens);
  if (!c.erreur) return c;
  const g = { ...(await gemini(system, images, consigne, maxTokens, 0)), cout: c.cout };
  // on garde la trace de l'échec de Claude même quand le secours réussit
  return { ...g, erreur: g.erreur ? `Claude : ${c.erreur} / secours : ${g.erreur}`.slice(0, 300) : null, noteClaude: c.erreur };
}

/** Mémoire d'atelier : les derniers avis de couturiers après la vraie broderie, avec les réglages utilisés.
 *  Donnés en exemples à l'IA de contrôle : elle apprend des résultats réels, sans entraînement payant. */
async function memoireAtelier(db: any): Promise<string> {
  try {
    const { data } = await db.from("design_retours").select("reussi,defaut,designs(stats)").order("created_at", { ascending: false }).limit(40);
    const lignes = (data ?? []).map((r: any) => {
      const c = r.designs?.stats?.controle;
      if (!c?.reglages) return null;
      const g = c.reglages;
      return `- rendu ${g.perles ? "perlé" : "plein"}, symétrie ${g.symetrie === false ? "non" : "oui"}, finesse ${Number(g.biais ?? 1.5).toFixed(1)} : ${r.reussi ? "RÉUSSI" : "RATÉ (" + (r.defaut ?? "?") + ")"}`;
    }).filter(Boolean).slice(0, 15);
    return lignes.length ? "\n\nMémoire d'atelier (avis réels de couturiers après broderie, réglages utilisés) :\n" + lignes.join("\n") + "\nTiens-en compte : évite les réglages qui ont donné des broderies ratées." : "";
  } catch { return ""; }
}

/** Relais vers Claude, en flux continu (évite la coupure des requêtes longues par Cloudflare).
 *  Analyse : débite 1 crédit et crée la broderie. Correction : limitée par broderie.
 *  Chaque appel est journalisé (jetons consommés) pour connaître le coût réel. */
export const Route = createFileRoute("/api/ia")({
  server: {
    handlers: {
      // diagnostic : quelles clés d'IA le serveur voit (oui/non seulement, jamais la valeur)
      GET: async () => Response.json({
        openrouter: !!process.env["OPENROUTER_API_KEY"],
        modele: modeleAtelier(), atelier: modeleAtelier(), moteur_actif: "atelier", strategie: "adaptative-v2", modeles: ATELIER_MODELES,
      }),
      POST: async ({ request }) => {
        const apiKey = process.env["ANTHROPIC_API_KEY"];
        const { getUserFromRequest } = await import("@/lib/auth.server");
        const user = await getUserFromRequest(request);
        if (!user) return Response.json({ error: "Connecte-toi pour numériser." }, { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const role=await (supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n:string,p:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>)("espace_utilisateur",{p_user:user.userId});if(role.error||(role.data!=="atelier"&&role.data!=="admin"))return Response.json({error:"Numérisation réservée aux ateliers."},{status:403});

        const text = await request.text();
        if (text.length > MAX_PAYLOAD) return Response.json({ error: "Images trop lourdes." }, { status: 413 });
        let body: Body;
        try { body = JSON.parse(text) as Body; } catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
        // Toute ancienne requête est arrêtée AVANT start_design et avant le fournisseur.
        // Garder les anciens handlers dans le dépôt ne les rend pas accessibles.
        if (!requeteAtelierAutorisee(body)) return Response.json({ error: "Ce parcours de numérisation est désactivé. Actualisez la page pour utiliser Atelier." }, { status: 409 });
        if (!process.env["OPENROUTER_API_KEY"]) return Response.json({error:"Le service Atelier est temporairement indisponible."},{status:503});
        // Échec après validation du dessin (fabrication des points, contrôle machine) : journalisé avec le dessin validé
        // pour pouvoir le reproduire. Aucun appel au fournisseur, aucun crédit.
        if (body.kind === "echec") {
          const designId = String(body.designId ?? "");
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "echec", model: "client", input_tokens: 0, output_tokens: 0, ok: false, error: String(body.erreur ?? "").slice(0, 500), reponse: JSON.stringify(body.plan ?? null).slice(0, 400000) } as never);
          return Response.json({ ok: true });
        }
        const images = (Array.isArray(body.images)?body.images:[]).filter((i) => typeof i?.data === "string" && i.data.length > 100).slice(0, 4);
        if (!images.length) return Response.json({ error: "Image manquante." }, { status: 400 });

        // Inventaire avant dessin (cahier des charges, étape 3) : la broderie doit exister et appartenir à l'utilisateur.
        if (body.kind === "inventaire") {
          const designId = String(body.designId ?? "");
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,status").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId || d.status !== "analyse") return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          // Peut dépasser 100 s (limite du proxy Cloudflare) : connexion gardée ouverte par des espaces, puis le JSON.
          const travail = (async () => {
          const t0 = Date.now();
          const g = await appelAtelier("inventaire", INVENTAIRE_ATELIER, images, `Photo de ${Number(body.W) || 0} × ${Number(body.H) || 0} pixels, largeur réelle ${Number(body.widthCm) || 15} cm. Fais l'inventaire complet.`);
          let inventaire: unknown = null;
          if (!g.erreur) try { inventaire = extractJson(g.texte); } catch { /* illisible : on dessine sans inventaire */ }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "inventaire", model: g.model, input_tokens: g.tin, output_tokens: g.tout, cost_usd: g.cout ?? null, ok: !!inventaire, error: g.erreur ?? (inventaire ? null : "Inventaire illisible"), duration_ms: Date.now() - t0, ...(inventaire ? {} : { reponse: (g.texte || "").slice(0, 200000) }) } as never);
          return { inventaire };
          })();
          const enc = new TextEncoder();
          return new Response(new ReadableStream({
            async start(c) {
              const tic = setInterval(() => c.enqueue(enc.encode(" ")), 8000);
              try { c.enqueue(enc.encode(JSON.stringify(await travail))); }
              catch { c.enqueue(enc.encode(JSON.stringify({ inventaire: null }))); }
              finally { clearInterval(tic); try { c.close(); } catch { /* flux fermé */ } }
            },
          }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
        }

        // Repérage de la broderie sur la photo entière (avant toute numérisation, sans crédit)
        if (body.kind === "localiser") {
          const premier = body.moteur === "atelier" ? await appelAtelier("localiser",LOCALISER_SYSTEM,images.slice(0,1),"Repère les broderies, même si la photo est compressée ou de résolution modérée.") : await ia(LOCALISER_SYSTEM, images.slice(0, 1), "Repère les broderies.", 2048);
          let g=premier;
          if(body.moteur==="atelier"&&premier.erreur&&reprisePossible(premier.erreur)){
            await supabaseAdmin.from("ai_calls").insert({user_id:user.userId,design_id:null,kind:"localiser",model:premier.model,input_tokens:premier.tin,output_tokens:premier.tout,cost_usd:premier.cout??null,ok:false,error:premier.erreur} as never);
            g=await appelAtelier("localiser",LOCALISER_SYSTEM,images.slice(0,1),"Repère les motifs visibles et leurs emplacements, même sur une photo de résolution modérée.",true);
          }
          let motifs: unknown[] = [];
          try {
            const x = extractJson(g.texte) as unknown;
            // l'IA renvoie parfois directement la liste, ou un autre nom de clé
            const liste = Array.isArray(x) ? x : Object.values((x ?? {}) as Record<string, unknown>).find(Array.isArray);
            if (Array.isArray(liste)) motifs = liste.slice(0, 20);
          } catch { /* vide */ }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: null, kind: "localiser", model: g.model, input_tokens: g.tin, output_tokens: g.tout, ...({ cost_usd: g.cout ?? null } as object), ok: !g.erreur && motifs.length > 0, error: g.erreur ?? (motifs.length ? null : "aucun motif : " + g.texte.slice(0, 300)) });
          if(body.moteur==="atelier" && g.erreur){
            // Le recadrage utilisateur reste exploitable en cas de panne du repérage facultatif.
            if(reprisePossible(g.erreur))return Response.json({motifs:[],repli:"recadrage_client"});
            return Response.json({error:messageAtelier(g.erreur)},{status:g.erreur.startsWith("402")?402:502});
          }
          return Response.json({ motifs });
        }

        let designId = body.designId ?? "";
        const debite = body.kind === "analyse" || body.kind === "fils";
        if (debite) {
          const width = Math.max(3, Math.min(40, Number(body.widthCm) || 15));
          const { data, error } = await supabaseAdmin.rpc("start_design", { _user_id: user.userId, _title: String(body.title ?? "Broderie").slice(0, 80), _width_mm: width * 10 });
          if (error) {
            const out = /CREDITS_EPUISES/.test(error.message), lim = /LIMITE_TEST/.test(error.message);
            return Response.json({ error: lim ? "Phase de test : limite de numérisations atteinte pour aujourd'hui. Revenez demain." : out ? "Tu n'as plus de crédits. Recharge ton compte pour continuer." : "Impossible de démarrer." }, { status: out||lim ? 402 : 500 });
          }
          designId = data as string;
          // Atelier reconstruit ses couleurs avec sa géométrie : le résultat de fils était ignoré.
          if(body.moteur==="atelier"&&body.kind==="fils")return new Response(JSON.stringify({fils:{}}),{headers:{"content-type":"text/plain; charset=utf-8","x-design-id":designId}});
        } else if (body.kind === "correction") {
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,status,corrections").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId || d.status !== "analyse") return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          const { data: s } = await supabaseAdmin.from("app_settings").select("value").eq("key", "passes_correction").maybeSingle();
          const max = Number(s?.value ?? 2);
          if (d.corrections >= max) return Response.json({ error: "Nombre de corrections atteint." }, { status: 429 });
          await supabaseAdmin.from("designs").update({ corrections: d.corrections + 1 }).eq("id", designId);
        } else if (body.kind === "vectoriser") {
          // mise au propre par l'IA (compris dans le crédit de la numérisation, limité par broderie)
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,corrections").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          if (d.corrections >= 8) return Response.json({ error: "Limite atteinte." }, { status: 429 });
          await supabaseAdmin.from("designs").update({ corrections: d.corrections + 1 }).eq("id", designId);
          const consigne = body.plan
            ? CORRECTION_PROMPT + "\n" + VECTORISER_REGLES + "\n\nPlan actuel :\n" + JSON.stringify(body.plan).slice(0, 150_000)
            : analysePrompt(Number(body.W) || 0, Number(body.H) || 0, Number(body.widthCm) || 15) + "\n" + VECTORISER_REGLES;
          // Claude (via OpenRouter) en priorité : c'est l'œil le plus précis pour les formes et les petits contours.
          // Réponse envoyée en flux continu (un plan détaillé peut prendre plus d'une minute à écrire).
          const orKey = process.env["OPENROUTER_API_KEY"];
          if (orKey) {
            const orModel = process.env["OPENROUTER_MODEL"] || "anthropic/claude-opus-5.5";
            const t0 = Date.now();
            const content: unknown[] = [];
            for (const im of images) { content.push({ type: "text", text: String(im.label).slice(0, 300) }); content.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${im.data}` } }); }
            content.push({ type: "text", text: consigne });
            const up = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: { authorization: `Bearer ${orKey}`, "content-type": "application/json", "x-title": "BrodIA" },
              body: JSON.stringify({ model: orModel, stream: true, max_tokens: 24000, usage: { include: true }, messages: [{ role: "system", content: SYSTEM }, { role: "user", content }] }),
            }).catch(() => null);
            if (up && up.ok && up.body) {
              const enc = new TextEncoder();
              const flux = new ReadableStream({
                async start(controller) {
                  const reader = up.body!.getReader(), dec = new TextDecoder();
                  let buf = "", full = "", tin = 0, tout = 0, err = "";
                  try {
                    for (;;) {
                      const { done, value } = await reader.read();
                      if (done) break;
                      buf += dec.decode(value, { stream: true });
                      let i;
                      while ((i = buf.indexOf("\n")) >= 0) {
                        const ligne = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
                        if (!ligne.startsWith("data:")) continue;
                        const data = ligne.slice(5).trim();
                        if (data === "[DONE]") continue;
                        try {
                          const ev = JSON.parse(data) as { choices?: { delta?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } };
                          const t = ev.choices?.[0]?.delta?.content;
                          if (t) { full += t; controller.enqueue(enc.encode(t)); }
                          if (ev.usage) { tin = ev.usage.prompt_tokens ?? tin; tout = ev.usage.completion_tokens ?? tout; }
                          if (ev.error) err = ev.error.message ?? "erreur";
                        } catch { /* ligne partielle */ }
                      }
                    }
                  } catch (e) { err = e instanceof Error ? e.message : "flux interrompu"; }
                  let ok = false;
                  try { const x = extractJson(full) as { elements?: unknown[]; ok?: boolean }; ok = Array.isArray(x.elements) ? x.elements.length > 0 : x.ok === true; } catch { /* illisible */ }
                  await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "vectoriser", model: orModel, input_tokens: tin, output_tokens: tout, ok, error: ok ? null : (err || "plan illisible").slice(0, 300), duration_ms: Date.now() - t0 });
                  controller.close();
                },
              });
              return new Response(flux, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
            }
            const msg = up ? (await up.text().catch(() => "")).slice(0, 200) : "connexion impossible";
            await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "vectoriser", model: orModel, input_tokens: 0, output_tokens: 0, ok: false, error: `${up?.status ?? 0} ${msg}`, duration_ms: Date.now() - t0 });
            // échec de Claude : on passe à Gemini ci-dessous
          }
          const g = await gemini(SYSTEM, images, consigne, 24000, 1024, 80_000);
          let ok = false;
          try { const x = extractJson(g.texte) as { elements?: unknown[]; ok?: boolean }; ok = Array.isArray(x.elements) ? x.elements.length > 0 : x.ok === true; } catch { /* illisible */ }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "vectoriser", model: g.model, input_tokens: g.tin, output_tokens: g.tout, ok, error: ok ? null : (g.erreur ?? "plan illisible") });
          return new Response(ok ? g.texte : "", { status: ok ? 200 : 502, headers: { "content-type": "text/plain; charset=utf-8" } });
        } else if (body.kind === "geometrie") {
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,status,corrections").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          if(body.moteur === "atelier") {
            if(d.status !== "analyse") return Response.json({error:"Broderie déjà terminée."},{status:409});
            if(d.corrections >= ATELIER_MAX_APPELS_DESIGN) return Response.json({error:"Nombre maximal de reconstructions atteint."},{status:429});
            const {data: reserve,error} = await supabaseAdmin.from("designs").update({corrections:d.corrections+1}).eq("id",designId).eq("corrections",d.corrections).eq("status","analyse").select("id").maybeSingle();
            if(error || !reserve) return Response.json({error:"Une reconstruction est déjà en cours."},{status:409});
          }
          const t0 = Date.now();
          // la description peut dépasser 100 s : connexion gardée ouverte (espaces), puis le JSON
          const travail = (async () => {
            const correction = Array.isArray(body.formes);
            if (body.moteur === "atelier") {
              const W=Number(body.W),H=Number(body.H);
              if(!Number.isFinite(W)||!Number.isFinite(H)||W<1||H<1||W>1600||H>1600)return {atelier:null,erreur:"Dimensions de photo invalides."};
              const g=await appelAtelier("geometrie",ATELIER_SYSTEM,images,`Photo de ${W} × ${H} pixels. Largeur du recadrage : ${Number(body.widthCm)||15} cm. ${correction?"Seconde analyse : exploite la vue de contraste, les zooms et les motifs répétés. Ne rejette pas pour un simple flou. Contrôle les proportions, les détails et les espaces vides. Observations du premier essai : "+String(body.consigne??"").slice(0,800):""}${body.inventaire?`\nINVENTAIRE ÉTABLI AVANT LE DESSIN, à respecter élément par élément (nombre d'exemplaires, structure interne, détails fins ; ne simplifie aucun élément listé) :\n${String(body.inventaire).slice(0,6000)}`:""}`,correction);
              let atelier:unknown=null, invalide:string|null=null, insuffisant=false;
              if(!g.erreur)try{
                const raw=extractJson(g.texte) as Record<string,unknown>;
                insuffisant=raw?.["suffisant"]===false;
                lirePlanAtelier(raw,W,H,Math.max(.001,(Number(body.widthCm)||15)*10/W));
                atelier=raw;
              }catch(e){invalide=e instanceof Error?e.message:"Plan illisible";}
              await supabaseAdmin.from("ai_calls").insert({user_id:user.userId,design_id:designId,kind:"geometrie",model:g.model,input_tokens:g.tin,output_tokens:g.tout,cost_usd:g.cout??null,ok:!!atelier,error:g.erreur??invalide,duration_ms:Date.now()-t0,...(atelier?{}:{reponse:(g.texte||"").slice(0,200000)})} as never);
              if(atelier)return {atelier,erreur:null};
              // Une seule reprise plus forte, y compris si le premier modèle déclare la photo insuffisante. Jamais sur 402 ou erreur de clé.
              if(!correction&&reprisePossible(g.erreur))return {atelier:null,reprendre:true,erreur:"Seconde analyse nécessaire."};
              const {error:refundError}=await supabaseAdmin.rpc("refund_design",{_design_id:designId});
              const msg=insuffisant?"Aucun motif identifiable malgré les deux analyses. Essayez un cadrage différent.":messageAtelier(g.erreur);
              return {atelier:null,erreur:msg+(refundError?"":" Votre crédit a été rendu.")};
            }
            const g = correction
              ? await claude(GEOMETRIE_CORRECTION, images.slice(0, 3), `Photo de ${Number(body.W) || 0} × ${Number(body.H) || 0} pixels. Ta liste actuelle :\n${JSON.stringify(body.formes).slice(0, 30000)}\nVérifie et corrige.`, 14000, undefined, 170_000)
              : await claude(GEOMETRIE_SYSTEM, images.slice(0, 4), `Photo de ${Number(body.W) || 0} × ${Number(body.H) || 0} pixels. Décris les formes.`, 12000, undefined, 170_000);
            let formes: unknown[] = [], geometrique = false, corrections: string[] = [];
            try {
              const x = extractJson(g.texte) as { geometrique?: unknown; formes?: unknown[]; corrections?: unknown[] };
              geometrique = x.geometrique === true || (correction && Array.isArray(x.formes));
              if (Array.isArray(x.formes)) formes = x.formes.slice(0, 200);
              if (Array.isArray(x.corrections)) corrections = x.corrections.slice(0, 12).map((v) => String(v).slice(0, 160));
            } catch { /* illisible */ }
            await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "geometrie", model: g.model, input_tokens: g.tin, output_tokens: g.tout, cost_usd: g.cout ?? null, ok: !g.erreur, error: g.erreur ?? (geometrique ? null : "non géométrique"), duration_ms: Date.now() - t0 } as never);
            return { geometrique, formes, corrections };
          })();
          const enc = new TextEncoder();
          const flux = new ReadableStream({
            async start(c) {
              const tic = setInterval(() => c.enqueue(enc.encode(" ")), 8000);
              try { c.enqueue(enc.encode(JSON.stringify(await travail))); }
              catch(e){
                // Toujours renvoyer un JSON lisible si la reconstruction serveur échoue.
                console.error("Atelier reconstruction:",e instanceof Error?e.message.slice(0,150):"erreur");
                if(body.moteur==="atelier"){
                  const {error:refundError}=await supabaseAdmin.rpc("refund_design",{_design_id:designId});
                  try{c.enqueue(enc.encode(JSON.stringify({atelier:null,erreur:"La reconstruction a été interrompue côté serveur."+(refundError?"":" Votre crédit a été rendu.")})));}catch{/* flux fermé */}
                }
              } finally { clearInterval(tic); try{c.close();}catch{/* flux fermé */} }
            },
          });
          return new Response(flux, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
        } else if (body.kind === "fiche") {
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          const modele = body.modeleFiche === "gpt" ? (process.env["OPENROUTER_GPT_MODEL"] || "openai/gpt-5.6-sol") : undefined;
          const t0 = Date.now();
          const g = await claude(FICHE_SYSTEM, images.slice(0, 2), `Largeur de la broderie : ${Number(body.widthCm) || 15} cm. Écris la fiche.`, 6000, modele);
          let elements: unknown[] = [];
          try { const x = extractJson(g.texte) as { elements?: unknown[] }; if (Array.isArray(x.elements)) elements = x.elements.slice(0, 60); } catch { /* illisible */ }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "fiche", model: g.model, input_tokens: g.tin, output_tokens: g.tout, ...({ cost_usd: g.cout ?? null } as object), ok: elements.length > 0, error: g.erreur ?? (elements.length ? null : "fiche vide"), duration_ms: Date.now() - t0 });
          return Response.json({ elements });
        } else if (body.kind === "reconstituer") {
          // dessin reconstitué par le modèle d'image d'OpenAI (via OpenRouter), validé ensuite par le client
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,corrections").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          if (d.corrections >= 14) return Response.json({ error: "Limite atteinte pour cette broderie." }, { status: 429 });
          await supabaseAdmin.from("designs").update({ corrections: d.corrections + 1 }).eq("id", designId);
          const orKey = process.env["OPENROUTER_API_KEY"];
          if (!orKey) return Response.json({ error: "Reconstitution indisponible." }, { status: 503 });
          const modele = process.env["OPENROUTER_IMAGE_MODEL"] || "openai/gpt-image-2.6-sunburst";
          const t0 = Date.now();
          const im = images[0];
          if (!im) return Response.json({ error: "Image manquante." }, { status: 400 });
          const prompt = RECONSTITUER_LOIS + (body.consigne ? `\n\nContext from the analysis: ${String(body.consigne).slice(0, 600)}` : "");
          // la génération peut dépasser 100 s : on garde la connexion ouverte en envoyant des espaces, puis le JSON
          const travail = (async () => {
            let erreur: string | null = null, b64 = "", cout = 0;
            try {
              // format au plus près de celui de la broderie : le motif remplit l'image (meilleure résolution des détails fins)
              const rq = Number(body.W) > 0 && Number(body.H) > 0 ? Number(body.W) / Number(body.H) : 0;
              const formats: [string, number][] = [["1:3", 1 / 3], ["1:2", 1 / 2], ["9:16", 9 / 16], ["2:3", 2 / 3], ["3:4", 3 / 4], ["4:5", 4 / 5], ["1:1", 1], ["5:4", 5 / 4], ["4:3", 4 / 3], ["3:2", 3 / 2], ["16:9", 16 / 9], ["2:1", 2], ["21:9", 21 / 9], ["3:1", 3]];
              const format = rq ? formats.reduce((a, b) => (Math.abs(Math.log(b[1] / rq)) < Math.abs(Math.log(a[1] / rq)) ? b : a))[0] : "auto";
              const r = await fetch("https://openrouter.ai/api/v1/images", {
                method: "POST",
                headers: { authorization: `Bearer ${orKey}`, "content-type": "application/json", "x-title": "BrodIA" },
                body: JSON.stringify({ model: modele, prompt, quality: "xhigh", background: "opaque", output_format: "png", aspect_ratio: format, n: 1,
                  input_references: [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${im.data}` } }] }),
                signal: AbortSignal.timeout(170_000),
              });
              const j = (await r.json().catch(() => ({}))) as { data?: { b64_json?: string }[]; usage?: { cost?: number }; error?: { message?: string } };
              b64 = j.data?.[0]?.b64_json ?? "";
              cout = Number(j.usage?.cost ?? 0) || 0;
              if (!r.ok || !b64) erreur = `${r.status} ${j.error?.message ?? "pas d'image"}`.slice(0, 300);
            } catch (e) { erreur = e instanceof Error ? e.message.slice(0, 200) : "erreur"; }
            await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "reconstituer", model: modele, input_tokens: 0, output_tokens: 0, ok: !erreur, error: erreur, duration_ms: Date.now() - t0, cost_usd: cout } as never);
            return erreur ? { error: "Le dessin n'a pas pu être reconstitué." } : { image: b64, cout };
          })();
          const enc = new TextEncoder();
          const flux = new ReadableStream({
            async start(c) {
              const tic = setInterval(() => c.enqueue(enc.encode(" ")), 8000);
              try { c.enqueue(enc.encode(JSON.stringify(await travail))); } finally { clearInterval(tic); c.close(); }
            },
          });
          return new Response(flux, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
        } else if (body.kind === "controle") {
          // contrôle qualité : compris dans le crédit de la numérisation, limité par broderie
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,status,corrections").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          if(d.status!=="analyse"||d.corrections>=ATELIER_MAX_APPELS_DESIGN)return Response.json({note:null,limite:true});
          const {data:reserve,error:reserveError}=await supabaseAdmin.from("designs").update({corrections:d.corrections+1}).eq("id",designId).eq("status","analyse").eq("corrections",d.corrections).select("id").maybeSingle();
          if(reserveError||!reserve)return Response.json({note:null,limite:true});
          const t1 = Date.now();
          let ok = false, erreur: string | null = null, rep: unknown = null;
          const consigne = "Contrôle la simulation et donne les réglages." + (await memoireAtelier(supabaseAdmin));
          const g = body.moteur === "atelier" ? await appelAtelier("controle",body.consigne==="audit_dessin"?AUDIT_DESSIN_ATELIER:CONTROLE_SYSTEM,images.slice(0,2),body.consigne==="audit_dessin"?"Compare exclusivement les géométries du dessin et de la photo.":consigne) : await ia(CONTROLE_SYSTEM, images.slice(0, 2), consigne, 2048);
          const gModel = g.model, tin = g.tin, tout = g.tout;
          erreur = g.erreur;
          if (!erreur) try {
            const x = extractJson(g.texte) as { note?: unknown; defauts?: unknown; finesse?: unknown; symetrie?: unknown; rendu?: unknown; photo_suffisante?: unknown };
            const note = x.note;
            if (typeof note === "number" && Number.isFinite(note)) {
              ok = true;
              rep = {
                note: Math.max(0, Math.min(10, Math.round(note))),
                defauts: Array.isArray(x.defauts) ? x.defauts.slice(0, 5).map((v) => String(v).slice(0, 160)) : [],
                finesse: ["plus_fin", "plus_plein"].includes(String(x.finesse)) ? String(x.finesse) : "ok",
                symetrie: x.symetrie !== false,
                rendu: x.rendu === "perles" ? "perles" : "plein",
                photo_suffisante: x.photo_suffisante !== false,
              };
            } else erreur = "note absente";
          } catch (e) { erreur = e instanceof Error ? e.message.slice(0, 200) : "erreur"; }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "controle", model: gModel, input_tokens: tin, output_tokens: tout, ...({ cost_usd: g.cout ?? null } as object), ok, error: erreur, duration_ms: Date.now() - t1 });
          return Response.json(rep ?? { note: null, defauts: [], finesse: "ok", symetrie: true, rendu: "plein" });
        } else return Response.json({ error: "Type inconnu." }, { status: 400 });

        // Sans clé Claude : Gemini (si GEMINI_API_KEY), sinon choix automatique des fils. Le tracé direct fonctionne dans tous les cas.
        const geminiKey = process.env["GEMINI_API_KEY"];
        if ((body.moteur === "atelier" || !apiKey) && (geminiKey || process.env["OPENROUTER_API_KEY"]) && body.kind === "fils") {
          const t1 = Date.now();
          const consigne = filsPrompt((body.groupes ?? []).slice(0, 16), body.proposition ?? {});
          const g = body.moteur === "atelier" ? await claude(FILS_SYSTEM, images, consigne, 4096, modeleAtelier()) : await ia(FILS_SYSTEM, images, consigne, 2048);
          const gModel = g.model, tin = g.tin, tout = g.tout, sortie = g.texte;
          let ok = false, erreur: string | null = g.erreur;
          if (!erreur) try {
            const f = (extractJson(sortie) as { fils?: Record<string, unknown> }).fils;
            ok = !!f && Object.keys(f).length > 0;
            if (!ok) erreur = "réponse inexploitable";
          } catch (e) { erreur = e instanceof Error ? e.message.slice(0, 200) : "erreur"; }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "fils", model: gModel, input_tokens: tin, output_tokens: tout, ...({ cost_usd: g.cout ?? null } as object), ok, error: erreur, duration_ms: Date.now() - t1 });
          // si Gemini échoue, on garde la proposition automatique : l'utilisateur obtient quand même son fichier
          const texte = ok ? sortie : JSON.stringify({ fils: body.proposition ?? {}, remarque: "Choix automatique des fils." });
          return new Response(texte, { headers: { "content-type": "text/plain; charset=utf-8", "x-design-id": designId } });
        }
        if (!apiKey) {
          if (body.kind === "fils") {
            await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "fils_auto", model: "automatique", input_tokens: 0, output_tokens: 0, ok: true, duration_ms: 0 });
            return new Response(JSON.stringify({ fils: body.proposition ?? {}, remarque: "Choix automatique des fils." }), { headers: { "content-type": "text/plain; charset=utf-8", "x-design-id": designId } });
          }
          if (debite) await supabaseAdmin.rpc("refund_design", { _design_id: designId });
          return Response.json({ error: "L'IA n'est pas encore configurée sur le serveur." }, { status: 503 });
        }

        const content: unknown[] = [];
        for (const im of images) {
          content.push({ type: "text", text: String(im.label).slice(0, 200) });
          content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: im.data } });
        }
        content.push({
          type: "text",
          text: body.kind === "fils"
            ? filsPrompt((body.groupes ?? []).slice(0, 16), body.proposition ?? {})
            : body.kind === "analyse"
            ? analysePrompt(Number(body.W) || 0, Number(body.H) || 0, Number(body.widthCm) || 15)
            : CORRECTION_PROMPT + "\n\nPlan actuel :\n" + JSON.stringify(body.plan ?? {}).slice(0, 200_000),
        });

        const model = process.env["CLAUDE_MODEL"] || "claude-sonnet-5-5";
        const t0 = Date.now();
        const upstream = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model, max_tokens: body.kind === "fils" ? 1500 : 16000, stream: true, system: body.kind === "fils" ? FILS_SYSTEM : SYSTEM, messages: [{ role: "user", content }] }),
        });

        const log = async (inTok: number, outTok: number, ok: boolean, err?: string) => {
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: body.kind, model, input_tokens: inTok, output_tokens: outTok, ok, error: err ?? null, duration_ms: Date.now() - t0 });
          if (!ok && debite) await supabaseAdmin.rpc("refund_design", { _design_id: designId });
        };

        if (!upstream.ok || !upstream.body) {
          const msg = await upstream.text().catch(() => "");
          await log(0, 0, false, `${upstream.status} ${msg.slice(0, 300)}`);
          const busy = upstream.status === 429 || upstream.status === 529;
          return Response.json({ error: busy ? "L'IA est très demandée, réessaie dans un instant (crédit rendu)." : "Erreur de l'IA (crédit rendu)." }, { status: 502 });
        }

        const enc = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const reader = upstream.body!.getReader();
            const dec = new TextDecoder();
            let buf = "", inTok = 0, outTok = 0, failed = "", full = "";
            try {
              for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                buf += dec.decode(value, { stream: true });
                let i;
                while ((i = buf.indexOf("\n\n")) >= 0) {
                  const frame = buf.slice(0, i); buf = buf.slice(i + 2);
                  const data = frame.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
                  if (!data) continue;
                  let ev: any;
                  try { ev = JSON.parse(data); } catch { continue; }
                  if (ev.type === "message_start") inTok = ev.message?.usage?.input_tokens ?? 0;
                  else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") { full += ev.delta.text; controller.enqueue(enc.encode(ev.delta.text)); }
                  else if (ev.type === "message_delta") outTok = ev.usage?.output_tokens ?? outTok;
                  else if (ev.type === "error") failed = ev.error?.message ?? "erreur";
                }
              }
            } catch (e) {
              failed = e instanceof Error ? e.message : "flux interrompu";
            }
            // Analyse inutilisable (pas de JSON avec des formes) : le serveur rend le crédit lui-même.
            if (!failed && body.kind === "fils") {
              try {
                const j = extractJson(full) as { fils?: Record<string, unknown> };
                if (!j.fils || typeof j.fils !== "object" || !Object.keys(j.fils).length) failed = "fils absents";
              } catch { failed = "réponse illisible"; }
            }
            if (!failed && body.kind === "analyse") {
              try {
                const j = extractJson(full) as { elements?: unknown[] };
                if (!Array.isArray(j.elements) || !j.elements.length) failed = "plan vide";
              } catch { failed = "réponse illisible"; }
            }
            await log(inTok, outTok, !failed, failed || undefined);
            if (failed) controller.enqueue(enc.encode(`\n[[ERREUR_IA]]`));
            controller.close();
          },
        });
        return new Response(stream, {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-design-id": designId },
        });
      },
    },
  },
});
