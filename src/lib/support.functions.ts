import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { categorie, messageSchema, nouveauTicketSchema, TICKETS_PAR_JOUR } from "./support";

const db = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
type Db = Awaited<ReturnType<typeof db>>;
async function admin(sb: Db, userId: string) {
  const { data } = await sb.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (data !== true) throw new Error("Accès réservé à l'administrateur.");
}
async function notifier(sb: Db, user: string, titre: string, corps: string, lien: string) {
  await sb.from("notifications").insert({ user_id: user, title: titre.slice(0, 100), body: corps.slice(0, 500), link: lien });
}
async function notifierAdmins(sb: Db, titre: string, corps: string) {
  const { data } = await sb.from("user_roles").select("user_id").eq("role", "admin");
  if (data?.length) await sb.from("notifications").insert(data.map((r) => ({ user_id: r.user_id, title: titre.slice(0, 100), body: corps.slice(0, 500), link: "/admin?section=support" })));
}
async function fil(sb: Db, id: string) {
  const [{ data: ticket }, { data: messages }] = await Promise.all([
    sb.from("support_tickets").select("*").eq("id", id).maybeSingle(),
    sb.from("support_messages").select("id,body,from_admin,created_at").eq("ticket_id", id).order("created_at"),
  ]);
  return { ticket, messages: messages ?? [] };
}

/* ── Client ── */

export const creerTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => nouveauTicketSchema.parse(d))
  .handler(async ({ data, context }) => {
    const sb = await db();
    const { count } = await sb.from("support_tickets").select("id", { count: "exact", head: true })
      .eq("user_id", context.userId).gte("created_at", new Date(Date.now() - 86400_000).toISOString());
    if ((count ?? 0) >= TICKETS_PAR_JOUR) throw new Error("Vous avez déjà envoyé plusieurs messages aujourd'hui. Répondez plutôt dans une conversation existante.");
    const { data: t, error } = await sb.from("support_tickets").insert({ user_id: context.userId, category: data.category, subject: data.subject, context: data.context }).select("id").single();
    if (error || !t) throw new Error("Envoi impossible, réessayez.");
    const { error: e2 } = await sb.from("support_messages").insert({ ticket_id: t.id, author_id: context.userId, body: data.message });
    if (e2) { await sb.from("support_tickets").delete().eq("id", t.id); throw new Error("Envoi impossible, réessayez."); }
    const { data: p } = await sb.from("profiles").select("full_name,atelier").eq("id", context.userId).maybeSingle();
    await notifierAdmins(sb, `Support · ${categorie(data.category).l} · ${p?.full_name || p?.atelier || "Un client"}`, data.subject).catch(() => null);
    return { id: t.id };
  });

export const mesTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = await db();
    const { data } = await sb.from("support_tickets").select("id,category,subject,status,user_unread,created_at,last_message_at")
      .eq("user_id", context.userId).order("last_message_at", { ascending: false }).limit(50);
    return data ?? [];
  });

export const monTicket = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = await db();
    const f = await fil(sb, data.id);
    if (!f.ticket || f.ticket.user_id !== context.userId) throw new Error("Conversation introuvable.");
    if (f.ticket.user_unread) await sb.from("support_tickets").update({ user_unread: false }).eq("id", data.id);
    return f;
  });

export const repondreTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), message: messageSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = await db();
    const { data: t } = await sb.from("support_tickets").select("user_id,subject,status").eq("id", data.id).maybeSingle();
    if (!t || t.user_id !== context.userId) throw new Error("Conversation introuvable.");
    if (t.status === "closed") throw new Error("Cette conversation est fermée. Ouvrez un nouveau message.");
    const now = new Date().toISOString();
    const { error } = await sb.from("support_messages").insert({ ticket_id: data.id, author_id: context.userId, body: data.message });
    if (error) throw new Error("Envoi impossible, réessayez.");
    await sb.from("support_tickets").update({ admin_unread: true, status: t.status === "resolved" ? "open" : t.status, last_message_at: now, updated_at: now }).eq("id", data.id);
    await notifierAdmins(sb, "Support · nouvelle réponse d'un client", t.subject).catch(() => null);
    return { ok: true };
  });

/* ── Administrateur ── */

export const adminTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ statut: z.enum(["actifs", "tous", "open", "in_progress", "resolved", "closed"]).default("actifs") }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const sb = await db();
    await admin(sb, context.userId);
    let q = sb.from("support_tickets").select("id,user_id,category,subject,status,admin_unread,created_at,last_message_at").order("last_message_at", { ascending: false }).limit(300);
    if (data.statut === "actifs") q = q.in("status", ["open", "in_progress"]);
    else if (data.statut !== "tous") q = q.eq("status", data.statut);
    const { data: rows } = await q;
    const ids = [...new Set((rows ?? []).map((r) => r.user_id))];
    const { data: gens } = ids.length ? await sb.from("profiles").select("id,full_name,atelier,phone,country").in("id", ids) : { data: [] };
    const { count: nonLus } = await sb.from("support_tickets").select("id", { count: "exact", head: true }).eq("admin_unread", true);
    return { tickets: rows ?? [], qui: Object.fromEntries((gens ?? []).map((p) => [p.id, p])), nonLus: nonLus ?? 0 };
  });

export const adminTicket = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = await db();
    await admin(sb, context.userId);
    const f = await fil(sb, data.id);
    if (!f.ticket) throw new Error("Conversation introuvable.");
    if (f.ticket.admin_unread) await sb.from("support_tickets").update({ admin_unread: false }).eq("id", data.id);
    const [{ data: client }, { data: u }] = await Promise.all([
      sb.from("profiles").select("full_name,atelier,phone,country,credits").eq("id", f.ticket.user_id).maybeSingle(),
      sb.auth.admin.getUserById(f.ticket.user_id),
    ]);
    return { ...f, client: client ? { ...client, email: u?.user?.email ?? null } : null };
  });

export const adminRepondre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), message: messageSchema, statut: z.enum(["open", "in_progress", "resolved", "closed"]).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = await db();
    await admin(sb, context.userId);
    const { data: t } = await sb.from("support_tickets").select("user_id,subject").eq("id", data.id).maybeSingle();
    if (!t) throw new Error("Conversation introuvable.");
    const now = new Date().toISOString();
    const { error } = await sb.from("support_messages").insert({ ticket_id: data.id, author_id: context.userId, from_admin: true, body: data.message });
    if (error) throw new Error("Envoi impossible.");
    await sb.from("support_tickets").update({ user_unread: true, admin_unread: false, status: data.statut ?? "in_progress", last_message_at: now, updated_at: now }).eq("id", data.id);
    await notifier(sb, t.user_id, "L'équipe BrodIA vous a répondu", `« ${t.subject} » : ${data.message.slice(0, 120)}`, `/support?t=${data.id}`).catch(() => null);
    return { ok: true };
  });

export const adminStatutTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), statut: z.enum(["open", "in_progress", "resolved", "closed"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = await db();
    await admin(sb, context.userId);
    const { data: t } = await sb.from("support_tickets").update({ status: data.statut, updated_at: new Date().toISOString() }).eq("id", data.id).select("user_id,subject").maybeSingle();
    if (t && data.statut === "resolved") await notifier(sb, t.user_id, "Votre demande est résolue", t.subject, `/support?t=${data.id}`).catch(() => null);
    return { ok: true };
  });
