import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { User, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { AuthCadre, AsideMarque, Champ, ChampWhatsApp, BoutonPrincipal, whatsappComplet } from "@/components/auth-ui";

/** Après « Continuer avec Google » : on complète le profil (prénom, nom, WhatsApp) une seule fois. */
export const Route = createFileRoute("/bienvenue")({
  ssr: false,
  head: () => ({ meta: [{ title: "Bienvenue · BrodIA" }] }),
  beforeLoad: async () => {
    // la session Google arrive dans l'URL : on laisse le client la lire
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      await new Promise((r) => setTimeout(r, 800));
      const again = await supabase.auth.getSession();
      if (!again.data.session) throw redirect({ to: "/auth", search: { mode: "login" } });
    }
  },
  component: Bienvenue,
});

export function profilComplet(p: { first_name: string | null; last_name: string | null; phone: string | null } | null) {
  return !!(p?.first_name && p?.last_name && p?.phone);
}

function Bienvenue() {
  const nav = useNavigate();
  const [pret, setPret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uid, setUid] = useState("");
  const [f, setF] = useState({ first_name: "", last_name: "", atelier: "" });
  const [pays, setPays] = useState("NE");
  const [numero, setNumero] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return void nav({ to: "/auth", search: { mode: "login" } });
      setUid(u.user.id);
      const { data: p } = await supabase.from("profiles").select("first_name,last_name,phone,atelier,country").eq("id", u.user.id).maybeSingle();
      if (profilComplet(p)) return void nav({ to: "/catalogue", replace: true });
      const m = u.user.user_metadata ?? {};
      setF({
        first_name: p?.first_name ?? m["given_name"] ?? String(m["full_name"] ?? "").split(" ")[0] ?? "",
        last_name: p?.last_name ?? m["family_name"] ?? String(m["full_name"] ?? "").split(" ").slice(1).join(" "),
        atelier: p?.atelier ?? "",
      });
      if (p?.country) setPays(p.country);
      setPret(true);
    })();
  }, [nav]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const phone = whatsappComplet(pays, numero);
    if (!phone) return void toast.error("Numéro WhatsApp invalide.");
    setBusy(true);
    const first_name = f.first_name.trim().slice(0, 40), last_name = f.last_name.trim().slice(0, 40);
    const { error } = await supabase.from("profiles").update({
      first_name, last_name, full_name: `${first_name} ${last_name}`, phone, country: pays,
      atelier: f.atelier.trim().slice(0, 80) || null, updated_at: new Date().toISOString(),
    }).eq("id", uid);
    setBusy(false);
    if (error) return void toast.error("Enregistrement impossible. Réessayez.");
    toast.success("Bienvenue sur BrodIA ! 3 crédits offerts.");
    await nav({ to: "/catalogue", replace: true });
  }

  return (
    <AuthCadre aside={<AsideMarque />}>
      <div className="lg:hidden"><Logo /></div>
      {!pret ? (
        <div className="mt-24 flex justify-center"><span className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
      ) : (<>
        <div className="mt-8 animate-float-in lg:mt-0">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-primary">Dernière étape</p>
          <h1 className="mt-2 font-display text-[2rem] font-bold leading-tight">Complétez votre profil</h1>
          <p className="mt-2 text-muted-foreground">Quelques secondes, une seule fois.</p>
        </div>
        <form onSubmit={submit} className="card-atelier mt-6 space-y-4 rounded-3xl p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-3">
            <Champ label="Prénom" icon={<User />} value={f.first_name} onChange={set("first_name")} required autoComplete="given-name" />
            <Champ label="Nom" value={f.last_name} onChange={set("last_name")} required autoComplete="family-name" />
          </div>
          <ChampWhatsApp pays={pays} setPays={setPays} numero={numero} setNumero={setNumero} />
          <Champ label="Nom de l'atelier (facultatif)" icon={<Store />} value={f.atelier} onChange={set("atelier")} placeholder="Atelier Couture Élégance" />
          <BoutonPrincipal busy={busy}>{busy ? "Un instant…" : "Commencer"}</BoutonPrincipal>
        </form>
      </>)}
    </AuthCadre>
  );
}
