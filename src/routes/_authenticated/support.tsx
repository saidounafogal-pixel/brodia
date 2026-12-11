import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, Loader2, MessageCircle, Plus, Send } from "lucide-react";
import { PageTitle } from "@/components/ui-brodia";
import { creerTicket, mesTickets, monTicket, repondreTicket } from "@/lib/support.functions";
import { MESSAGE_MAX, SUPPORT_CATEGORIES, SUPPORT_STATUS, categorie, type SupportCategory, type SupportStatus } from "@/lib/support";

export const Route = createFileRoute("/_authenticated/support")({
  validateSearch: (s: Record<string, unknown>) => ({ t: typeof s["t"] === "string" ? s["t"] : "" }),
  component: Support,
});

const quand = (d: string) => new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function Statut({ s }: { s: string }) {
  const v = SUPPORT_STATUS[s as SupportStatus] ?? SUPPORT_STATUS.open;
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${v.cls}`}>{v.l}</span>;
}

function Support() {
  const { t } = Route.useSearch();
  const [nouveau, setNouveau] = useState(false);
  if (t) return <Conversation id={t} />;
  if (nouveau) return <Nouveau onFini={() => setNouveau(false)} />;
  return <Liste onNouveau={() => setNouveau(true)} />;
}

function Liste({ onNouveau }: { onNouveau: () => void }) {
  const nav = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ["mes-tickets"], queryFn: () => mesTickets() });
  return (
    <div className="space-y-5">
      <PageTitle eyebrow="Support client" title="Écrire à l'équipe" sub="Un problème, une question ou une idée ? Nous vous répondons ici, et vous êtes prévenu par la cloche." />
      <button onClick={onNouveau} className="btn-or w-full py-3.5"><Plus className="h-5 w-5" />Nouveau message</button>
      {isLoading ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : !data?.length ? (
        <div className="card-atelier p-8 text-center text-sm text-muted-foreground"><MessageCircle className="mx-auto mb-2 h-8 w-8 text-primary" />Aucun message pour l'instant.</div>
      ) : (
        <div className="space-y-2">
          {data.map((k) => (
            <button key={k.id} onClick={() => void nav({ to: "/support", search: { t: k.id } })} className="card-atelier flex w-full items-center gap-3 p-4 text-left">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate font-semibold">{k.user_unread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}{k.subject}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{categorie(k.category).l} · {quand(k.last_message_at)}</p>
              </div>
              <Statut s={k.status} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Nouveau({ onFini }: { onFini: () => void }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [cat, setCat] = useState<SupportCategory>("question");
  const [sujet, setSujet] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function envoyer() {
    setBusy(true);
    try {
      const r = await creerTicket({ data: { category: cat, subject: sujet, message: msg, context: { page: document.referrer.slice(0, 200), userAgent: navigator.userAgent.slice(0, 300) } } });
      toast.success("Message envoyé à l'équipe BrodIA.");
      await qc.invalidateQueries({ queryKey: ["mes-tickets"] });
      onFini();
      await nav({ to: "/support", search: { t: r.id } });
    } catch (e) { toast.error(e instanceof Error ? e.message.replace(/^\[.*?\]\s*/, "") : "Envoi impossible."); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <button onClick={onFini} className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground"><ChevronLeft className="h-4 w-4" />Retour</button>
      <PageTitle eyebrow="Support client" title="Nouveau message" />
      <div className="grid grid-cols-2 gap-2">
        {SUPPORT_CATEGORIES.map((c) => (
          <button key={c.k} onClick={() => setCat(c.k)} className={`rounded-2xl border p-3 text-left transition ${cat === c.k ? "border-primary/60 bg-primary/10" : "border-white/10 bg-white/[0.03]"}`}>
            <p className="text-sm font-semibold">{c.l}</p><p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{c.hint}</p>
          </button>
        ))}
      </div>
      <input className="field" placeholder="Titre (ex. Mon fichier DST ne s'ouvre pas)" maxLength={120} value={sujet} onChange={(e) => setSujet(e.target.value)} />
      <textarea className="field min-h-36" placeholder="Expliquez ce qui se passe : modèle, machine, étape…" maxLength={MESSAGE_MAX} value={msg} onChange={(e) => setMsg(e.target.value)} />
      <button onClick={envoyer} disabled={busy || sujet.trim().length < 3 || msg.trim().length < 5} className="btn-or w-full py-3.5">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}Envoyer</button>
    </div>
  );
}

function Conversation({ id }: { id: string }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useQuery({ queryKey: ["ticket", id], queryFn: () => monTicket({ data: { id } }), refetchInterval: 30_000 });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function repondre() {
    setBusy(true);
    try { await repondreTicket({ data: { id, message: msg } }); setMsg(""); await refetch(); void qc.invalidateQueries({ queryKey: ["mes-tickets"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Envoi impossible."); } finally { setBusy(false); }
  }
  if (isLoading) return <Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-primary" />;
  if (!data?.ticket) return <p className="py-16 text-center text-muted-foreground">Conversation introuvable.</p>;
  const ferme = data.ticket.status === "closed";
  return (
    <div className="space-y-4">
      <button onClick={() => void nav({ to: "/support", search: { t: "" } })} className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground"><ChevronLeft className="h-4 w-4" />Mes messages</button>
      <div>
        <div className="flex items-center gap-2"><Statut s={data.ticket.status} /><span className="text-xs text-muted-foreground">{categorie(data.ticket.category).l}</span></div>
        <h1 className="mt-1 font-display text-2xl font-bold">{data.ticket.subject}</h1>
      </div>
      <div className="space-y-2.5">
        {data.messages.map((m) => (
          <div key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${m.from_admin ? "border border-primary/30 bg-primary/10" : "ml-auto bg-white/[0.06]"}`}>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{m.from_admin ? "Équipe BrodIA" : "Vous"} · {quand(m.created_at)}</p>
            <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
          </div>
        ))}
      </div>
      {ferme ? <p className="text-center text-sm text-muted-foreground">Conversation fermée. Ouvrez un nouveau message si besoin.</p> : (
        <div className="space-y-2">
          <textarea className="field min-h-24" placeholder="Votre réponse…" maxLength={MESSAGE_MAX} value={msg} onChange={(e) => setMsg(e.target.value)} />
          <button onClick={repondre} disabled={busy || msg.trim().length < 5} className="btn-or w-full py-3">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}Répondre</button>
        </div>
      )}
    </div>
  );
}
