import { createFileRoute } from "@tanstack/react-router";
import { SYSTEM, analysePrompt, CORRECTION_PROMPT, FILS_SYSTEM, filsPrompt, extractJson, CONTROLE_SYSTEM, LOCALISER_SYSTEM, VECTORISER_REGLES } from "@/lib/broderie/prompts";

type Img = { label: string; data: string };
type Body = { kind: "analyse" | "correction" | "fils" | "controle" | "localiser" | "vectoriser"; groupes?: { i: number; couleur: string; part: number }[]; proposition?: Record<number, string>; designId?: string; title?: string; widthCm?: number; W?: number; H?: number; images: Img[]; plan?: unknown };

const MAX_PAYLOAD = 8 * 1024 * 1024;

/** Appel Gemini (réponse JSON). Renvoie le texte, les jetons et l'erreur éventuelle. */
async function gemini(system: string, images: Img[], consigne: string, maxTokens = 8192) {
  const key = process.env["GEMINI_API_KEY"];
  const model = process.env["GEMINI_MODEL"] || "gemini-flash-latest";
  if (!key) return { texte: "", tin: 0, tout: 0, erreur: "pas de clé Gemini", model };
  try {
    const parts: unknown[] = [];
    for (const im of images) { parts.push({ text: String(im.label).slice(0, 300) }); parts.push({ inline_data: { mime_type: "image/jpeg", data: im.data } }); }
    parts.push({ text: consigne });
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: 0 } }),
    });
    const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }; error?: { message?: string } };
    const texte = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    const erreur = !r.ok || !texte ? (j.error?.message ?? `réponse vide (${j.candidates?.[0]?.finishReason ?? r.status})`).slice(0, 200) : null;
    return { texte, tin: j.usageMetadata?.promptTokenCount ?? 0, tout: j.usageMetadata?.candidatesTokenCount ?? 0, erreur, model };
  } catch (e) { return { texte: "", tin: 0, tout: 0, erreur: e instanceof Error ? e.message.slice(0, 200) : "erreur", model }; }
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
      POST: async ({ request }) => {
        const apiKey = process.env["ANTHROPIC_API_KEY"];
        const { getUserFromRequest } = await import("@/lib/auth.server");
        const user = await getUserFromRequest(request);
        if (!user) return Response.json({ error: "Connecte-toi pour numériser." }, { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const text = await request.text();
        if (text.length > MAX_PAYLOAD) return Response.json({ error: "Images trop lourdes." }, { status: 413 });
        let body: Body;
        try { body = JSON.parse(text) as Body; } catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
        const images = (body.images ?? []).filter((i) => typeof i?.data === "string" && i.data.length > 100).slice(0, 4);
        if (!images.length) return Response.json({ error: "Image manquante." }, { status: 400 });

        // Repérage de la broderie sur la photo entière (avant toute numérisation, sans crédit)
        if (body.kind === "localiser") {
          const g = await gemini(LOCALISER_SYSTEM, images.slice(0, 1), "Repère les broderies.", 4096);
          let motifs: unknown[] = [];
          try { const x = extractJson(g.texte) as { motifs?: unknown[] }; if (Array.isArray(x.motifs)) motifs = x.motifs.slice(0, 20); } catch { /* vide */ }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: null, kind: "localiser", model: g.model, input_tokens: g.tin, output_tokens: g.tout, ok: !g.erreur && motifs.length > 0, error: g.erreur });
          return Response.json({ motifs });
        }

        let designId = body.designId ?? "";
        const debite = body.kind === "analyse" || body.kind === "fils";
        if (debite) {
          const width = Math.max(3, Math.min(40, Number(body.widthCm) || 15));
          const { data, error } = await supabaseAdmin.rpc("start_design", { _user_id: user.userId, _title: String(body.title ?? "Broderie").slice(0, 80), _width_mm: width * 10 });
          if (error) {
            const out = /CREDITS_EPUISES/.test(error.message);
            return Response.json({ error: out ? "Tu n'as plus de crédits. Recharge ton compte pour continuer." : "Impossible de démarrer." }, { status: out ? 402 : 500 });
          }
          designId = data as string;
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
          const g = await gemini(SYSTEM, images, consigne, 32768);
          let ok = false;
          try { const x = extractJson(g.texte) as { elements?: unknown[]; ok?: boolean }; ok = Array.isArray(x.elements) ? x.elements.length > 0 : x.ok === true; } catch { /* illisible */ }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "vectoriser", model: g.model, input_tokens: g.tin, output_tokens: g.tout, ok, error: ok ? null : (g.erreur ?? "plan illisible") });
          return new Response(ok ? g.texte : "", { status: ok ? 200 : 502, headers: { "content-type": "text/plain; charset=utf-8" } });
        } else if (body.kind === "controle") {
          // contrôle qualité : compris dans le crédit de la numérisation, limité par broderie
          const { data: d } = await supabaseAdmin.from("designs").select("id,user_id,corrections").eq("id", designId).maybeSingle();
          if (!d || d.user_id !== user.userId) return Response.json({ error: "Broderie introuvable." }, { status: 404 });
          if (d.corrections >= 10) return Response.json({ note: null, defauts: [], finesse: "ok", symetrie: true, rendu: "plein", limite: true });
          await supabaseAdmin.from("designs").update({ corrections: d.corrections + 1 }).eq("id", designId);
          const gKey = process.env["GEMINI_API_KEY"];
          if (!gKey) return Response.json({ note: null, defauts: [], finesse: "ok", symetrie: true, rendu: "plein" });
          const gModel = process.env["GEMINI_MODEL"] || "gemini-flash-latest";
          const t1 = Date.now();
          let ok = false, erreur: string | null = null, tin = 0, tout = 0, rep: unknown = null;
          try {
            const parts: unknown[] = [];
            for (const im of images.slice(0, 2)) { parts.push({ text: String(im.label).slice(0, 200) }); parts.push({ inline_data: { mime_type: "image/jpeg", data: im.data } }); }
            parts.push({ text: "Contrôle la simulation et donne les réglages." + (await memoireAtelier(supabaseAdmin)) });
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gModel}:generateContent`, {
              method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": gKey },
              body: JSON.stringify({ systemInstruction: { parts: [{ text: CONTROLE_SYSTEM }] }, contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192, temperature: 0 } }),
            });
            const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }; error?: { message?: string } };
            tin = j.usageMetadata?.promptTokenCount ?? 0; tout = j.usageMetadata?.candidatesTokenCount ?? 0;
            const brut = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
            if (!brut) throw new Error(`réponse vide (${(j.candidates?.[0] as { finishReason?: string } | undefined)?.finishReason ?? j.error?.message ?? r.status})`);
            const x = extractJson(brut) as { note?: unknown; defauts?: unknown; finesse?: unknown; symetrie?: unknown; rendu?: unknown };
            const note = Number(x.note);
            if (r.ok && Number.isFinite(note)) {
              ok = true;
              rep = {
                note: Math.max(0, Math.min(10, Math.round(note))),
                defauts: Array.isArray(x.defauts) ? x.defauts.slice(0, 5).map((v) => String(v).slice(0, 160)) : [],
                finesse: ["plus_fin", "plus_plein"].includes(String(x.finesse)) ? String(x.finesse) : "ok",
                symetrie: x.symetrie !== false,
                rendu: x.rendu === "perles" ? "perles" : "plein",
              };
            } else erreur = j.error?.message?.slice(0, 200) ?? "réponse inexploitable";
          } catch (e) { erreur = e instanceof Error ? e.message.slice(0, 200) : "erreur"; }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "controle", model: gModel, input_tokens: tin, output_tokens: tout, ok, error: erreur, duration_ms: Date.now() - t1 });
          return Response.json(rep ?? { note: null, defauts: [], finesse: "ok", symetrie: true, rendu: "plein" });
        } else return Response.json({ error: "Type inconnu." }, { status: 400 });

        // Sans clé Claude : Gemini (si GEMINI_API_KEY), sinon choix automatique des fils. Le tracé direct fonctionne dans tous les cas.
        const geminiKey = process.env["GEMINI_API_KEY"];
        if (!apiKey && geminiKey && body.kind === "fils") {
          const gModel = process.env["GEMINI_MODEL"] || "gemini-flash-latest";
          const t1 = Date.now();
          let sortie = "", ok = false, erreur: string | null = null, tin = 0, tout = 0;
          try {
            const parts: unknown[] = [];
            for (const im of images) { parts.push({ text: String(im.label).slice(0, 200) }); parts.push({ inline_data: { mime_type: "image/jpeg", data: im.data } }); }
            parts.push({ text: filsPrompt((body.groupes ?? []).slice(0, 16), body.proposition ?? {}) });
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gModel}:generateContent`, {
              method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": geminiKey },
              body: JSON.stringify({ systemInstruction: { parts: [{ text: FILS_SYSTEM }] }, contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192, temperature: 0 } }),
            });
            const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }; error?: { message?: string } };
            tin = j.usageMetadata?.promptTokenCount ?? 0; tout = j.usageMetadata?.candidatesTokenCount ?? 0;
            sortie = (j.candidates?.[0]?.content?.parts ?? []).map((x) => x.text ?? "").join("");
            const f = (extractJson(sortie) as { fils?: Record<string, unknown> }).fils;
            ok = r.ok && !!f && Object.keys(f).length > 0;
            if (!ok) erreur = j.error?.message?.slice(0, 200) ?? "réponse inexploitable";
          } catch (e) { erreur = e instanceof Error ? e.message.slice(0, 200) : "erreur"; }
          await supabaseAdmin.from("ai_calls").insert({ user_id: user.userId, design_id: designId, kind: "fils", model: gModel, input_tokens: tin, output_tokens: tout, ok, error: erreur, duration_ms: Date.now() - t1 });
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
