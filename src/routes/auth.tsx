import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ mode: s["mode"] === "signup" ? ("signup" as const) : ("login" as const) }),
  component: Auth,
});

function Auth() {
  const { mode } = Route.useSearch();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ email: "", password: "", full_name: "", atelier: "", phone: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const r = await fetch("/api/inscription", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
      }
      const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim().toLowerCase(), password: f.password });
      if (error) throw new Error("E-mail ou mot de passe incorrect.");
      toast.success(mode === "signup" ? "Bienvenue sur BrodIA ! 3 crédits offerts." : "Content de vous revoir !");
      await nav({ to: "/numeriser" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto min-h-screen max-w-md px-5 pt-8">
      <Link to="/"><Logo /></Link>
      <h1 className="mt-10 font-display text-3xl font-bold">{mode === "signup" ? "Créer mon compte" : "Connexion"}</h1>
      <p className="mt-2 text-muted-foreground">{mode === "signup" ? "30 secondes, sans e-mail de confirmation." : "Retrouvez vos broderies et vos crédits."}</p>
      <form onSubmit={submit} className="mt-7 space-y-3">
        {mode === "signup" && (<>
          <input className="field" placeholder="Votre nom" value={f.full_name} onChange={set("full_name")} required />
          <input className="field" placeholder="Nom de l'atelier (facultatif)" value={f.atelier} onChange={set("atelier")} />
          <input className="field" placeholder="Téléphone / WhatsApp" value={f.phone} onChange={set("phone")} inputMode="tel" />
        </>)}
        <input className="field" type="email" placeholder="Adresse e-mail" value={f.email} onChange={set("email")} required autoComplete="email" />
        <input className="field" type="password" placeholder="Mot de passe (6 caractères min.)" value={f.password} onChange={set("password")} required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
        <button disabled={busy} className="mt-2 w-full rounded-2xl bg-primary py-4 text-lg font-bold text-primary-foreground disabled:opacity-60">
          {busy ? "Un instant…" : mode === "signup" ? "Créer mon compte" : "Se connecter"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {mode === "signup" ? "Déjà inscrit ? " : "Pas encore de compte ? "}
        <Link to="/auth" search={{ mode: mode === "signup" ? "login" : "signup" }} className="font-semibold text-primary">
          {mode === "signup" ? "Se connecter" : "Créer un compte"}
        </Link>
      </p>
    </div>
  );
}
