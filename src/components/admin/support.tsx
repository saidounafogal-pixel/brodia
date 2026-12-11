import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, MessageCircle, Send } from "lucide-react";
import { adminRepondre, adminStatutTicket, adminTicket, adminTickets } from "@/lib/support.functions";
import { SUPPORT_STATUS, categorie, type SupportStatus } from "@/lib/support";
import { Carte, Chargement } from "./ui";

const quand = (d: string) => new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const FILTRES = [{ k: "actifs", l: "À traiter" }, { k: "resolved", l: "Résolus" }, { k: "closed", l: "Fermés" }, { k: "tous", l: "Tous" }] as const;

/** Boîte de réception du support client. */
export function SupportAdmin() {
  const [statut, setStatut] = useState<(typeof FILTRES)[number]["k"]>("actifs");
  const [sel, setSel] = useState<string | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["admin-tickets", statut], queryFn: () => adminTickets({ data: { statut } }), refetchInterval: 30_000 });
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {FILTRES.map((f) => <button key={f.k} onClick={() => setStatut(f.k)} className={`chip text-xs ${statut === f.k ? "border-primary/60 bg-primary/15 text-primary" : ""}`}>{f.l}</button>)}
          {!!data?.nonLus && <span className="ml-auto self-center text-xs font-bold text-primary">{data.nonLus} non lu(s)</span>}
        </div>
        {isLoading ? <Chargement /> : !data?.tickets.length ? (
          <div className="card-atelier p-8 text-center text-sm text-muted-foreground"><MessageCircle className="mx-auto mb-2 h-7 w-7 text-primary" />Aucun message.</div>
        ) : data.tickets.map((t) => {
          const q = data.qui[t.user_id];
          return (
            <button key={t.id} onClick={() => setSel(t.id)} className={`card-atelier w-full p-3.5 text-left ${sel === t.id ? "ring-1 ring-primary/60" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-2 truncate text-sm font-semibold">{t.admin_unread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}{t.subject}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${SUPPORT_STATUS[t.status as SupportStatus]?.cls ?? ""}`}>{SUPPORT_STATUS[t.status as SupportStatus]?.l}</span>
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">{q?.full_name || q?.atelier || "Client"} · {categorie(t.category).l} · {quand(t.last_message_at)}</p>
            </button>
          );
        })}
      </div>
      {sel ? <Fil id={sel} /> : <Carte titre="Conversation"><p className="py-10 text-center text-sm text-muted-foreground">Choisissez un message à gauche.</p></Carte>}
    </div>
  );
}

function Fil({ id }: { id: string }) {
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useQuery({ queryKey: ["admin-ticket", id], queryFn: () => adminTicket({ data: { id } }) });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const maj = () => Promise.all([refetch(), qc.invalidateQueries({ queryKey: ["admin-tickets"] })]);
  async function repondre(statut?: SupportStatus) {
    setBusy(true);
    try { await adminRepondre({ data: { id, message: msg, ...(statut ? { statut } : {}) } }); setMsg(""); await maj(); toast.success("Réponse envoyée, le client est notifié."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Envoi impossible."); } finally { setBusy(false); }
  }
  async function statut(s: SupportStatus) { await adminStatutTicket({ data: { id, statut: s } }); await maj(); }
  if (isLoading || !data) return <Chargement />;
  const c = data.client;
  return (
    <Carte titre={data.ticket!.subject}>
      <div className="mb-3 rounded-xl bg-white/[0.04] p-3 text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">{c?.full_name || "Client"}{c?.atelier ? ` · ${c.atelier}` : ""}</p>
        <p>{[c?.email, c?.phone, c?.country, c ? `${c.credits} crédit(s)` : null].filter(Boolean).join(" · ")}</p>
        {c?.phone && <a href={`https://wa.me/${c.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="mt-1 inline-block font-semibold text-primary">Écrire sur WhatsApp</a>}
      </div>
      <div className="max-h-[50vh] space-y-2.5 overflow-y-auto">
        {data.messages.map((m) => (
          <div key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${m.from_admin ? "ml-auto border border-primary/30 bg-primary/10" : "bg-white/[0.06]"}`}>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{m.from_admin ? "Vous" : "Client"} · {quand(m.created_at)}</p>
            <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
          </div>
        ))}
      </div>
      <textarea className="field mt-3 min-h-24" placeholder="Votre réponse au client…" value={msg} onChange={(e) => setMsg(e.target.value)} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button onClick={() => void repondre()} disabled={busy || msg.trim().length < 5} className="btn-or px-4 py-2.5 text-sm">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Répondre</button>
        <button onClick={() => void repondre("resolved")} disabled={busy || msg.trim().length < 5} className="btn-ligne px-4 py-2.5 text-sm">Répondre et résoudre</button>
        <button onClick={() => void statut("resolved")} className="chip text-xs">Marquer résolu</button>
        <button onClick={() => void statut("closed")} className="chip text-xs">Fermer</button>
      </div>
    </Carte>
  );
}
