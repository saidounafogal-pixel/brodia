import {monEspace,type MonEspace} from "@/lib/atelier/espace";
import {ChoixCompte,RegionVille,type TypeCompte} from "@/components/atelier/inscription-choix";
import {profilSaaS} from "@/lib/atelier/saas";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Mail, Lock, User, Store, Gift, ShieldCheck, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { AuthCadre, AsideMarque, Champ, ChampMotDePasse, ChampWhatsApp, BoutonGoogle, Separateur, BoutonPrincipal, whatsappComplet, useGoogleActif } from "@/components/auth-ui";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): {mode:"signup"|"login";retour?:string|undefined} => ({ mode: s["mode"] === "signup" ? ("signup" as const) : ("login" as const), retour: typeof s["retour"]==="string" && /^\/a\/[a-z0-9-]+(\?(invite=[0-9a-f-]{36}|origine=brodia(&modele=[0-9a-f-]{36})?))?$/i.test(s["retour"]) ? s["retour"] : undefined }),
  head: () => ({ meta: [{ title: "Connexion · BrodIA" }] }),
  component: Auth,
});

export async function continuerAvecGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/bienvenue`, queryParams: { prompt: "select_account" } },
  });
  if (error) toast.error("Connexion Google indisponible pour le moment. Utilisez votre e-mail.");
}

function Auth() {
  const { mode, retour } = Route.useSearch();
  const inscription = mode === "signup";
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const googleActif = useGoogleActif();
  const [f, setF] = useState({ full_name: "", atelier: "", email: "", password: "" });
  const [type,setType]=useState<TypeCompte>("client"),[region,setRegion]=useState(""),[ville,setVille]=useState("");
  const [pays, setPays] = useState("NE");
  const [numero, setNumero] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (inscription) {
        if(!region||ville.trim().length<2)throw Error("Choisissez votre région et votre ville.");
        const phone = whatsappComplet(pays, numero);
        if (!phone) throw new Error("Numéro WhatsApp invalide.");
        const r = await fetch("/api/inscription", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, phone, country: pays }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? "Inscription impossible pour le moment.");
      }
      const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim().toLowerCase(), password: f.password });
      if (error) throw new Error("E-mail ou mot de passe incorrect.");
      if(inscription){try{await profilSaaS({data:{action:"configurer",type:retour?"client":type,region,ville}});}catch{if(retour){window.location.assign(retour);return;}window.location.assign("/bienvenue");return;}}
      toast.success(inscription ? "Bienvenue sur BrodIA !" : "Content de vous revoir !");
      if(retour){window.location.assign(retour);return;}
      const espace=await monEspace().then(x=>JSON.parse(x) as MonEspace).catch(()=>null);
      await nav({ to: espace?.espace==="visiteur"?"/bienvenue":inscription&&type==="atelier"?"/atelier":"/catalogue" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    } finally { setBusy(false); }
  }

  async function google() { setBusy(true); await continuerAvecGoogle(); setBusy(false); }

  return (
    <AuthCadre aside={<AsideMarque />}>
      <Link to="/" className="lg:hidden"><Logo /></Link>

      <div className="mt-8 animate-float-in lg:mt-0">
        <h1 className="font-display text-[2rem] font-bold leading-tight">{retour ? (inscription ? "Créez votre compte" : "Connectez-vous") : inscription ? "Rejoignez BrodIA" : "Bon retour parmi nous"}</h1>
        <p className="mt-2 text-muted-foreground">{inscription ? "Choisissez votre tenue ou développez votre activité de couture." : "Retrouvez votre espace et vos commandes."}</p>
      </div>

      <div className="mt-6 grid grid-cols-2 rounded-2xl bg-secondary p-1" role="tablist">
        {(["login", "signup"] as const).map((m) => (
          <Link key={m} to="/auth" search={{ mode: m, retour }} replace role="tab" aria-selected={mode === m}
            className={`rounded-xl py-2.5 text-center text-sm font-bold transition ${mode === m ? "bg-background text-foreground shadow" : "text-muted-foreground"}`}>
            {m === "login" ? "Connexion" : "Inscription"}
          </Link>
        ))}
      </div>

      <div className="card-atelier mt-5 rounded-3xl p-5 sm:p-6">
        {googleActif && !retour && (<>
          <BoutonGoogle onClick={google} busy={busy} />
          <Separateur />
        </>)}

        <form onSubmit={submit} className="space-y-4">
          {inscription && (<>
            {!retour&&<ChoixCompte value={type} onChange={setType}/>}
            <RegionVille region={region} ville={ville} setRegion={setRegion} setVille={setVille}/>
            <Champ label="Nom complet" icon={<User />} value={f.full_name} onChange={set("full_name")} required minLength={3} autoComplete="name" placeholder="Aïcha Moussa" />
            <ChampWhatsApp pays={pays} setPays={setPays} numero={numero} setNumero={setNumero} />
            {!retour&&type==="atelier"&&<Champ label="Nom de l'atelier (facultatif)" icon={<Store />} value={f.atelier} onChange={set("atelier")} placeholder="Atelier Couture Élégance" />}
          </>)}
          <Champ label="Adresse e-mail" icon={<Mail />} type="email" value={f.email} onChange={set("email")} required autoComplete="email" placeholder="vous@exemple.com" />
          <ChampMotDePasse label="Mot de passe" icon={<Lock />} value={f.password} onChange={set("password")} required minLength={6}
            autoComplete={inscription ? "new-password" : "current-password"} placeholder={inscription ? "6 caractères minimum" : "Votre mot de passe"} />
          <BoutonPrincipal busy={busy}>{busy ? "Un instant…" : inscription ? "Créer mon compte" : "Se connecter"}</BoutonPrincipal>
        </form>
      </div>

      {inscription && type==="atelier" && !retour ? (
        <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs text-muted-foreground">
          <span className="flex flex-col items-center gap-1.5"><Gift className="h-5 w-5 text-primary" />30 jours d’essai</span>
          <span className="flex flex-col items-center gap-1.5"><Zap className="h-5 w-5 text-primary" />Fichier en 1 minute</span>
          <span className="flex flex-col items-center gap-1.5"><ShieldCheck className="h-5 w-5 text-primary" />Données protégées</span>
        </div>
      ) : (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Mot de passe oublié ? <OubliWhatsApp />
        </p>
      )}
    </AuthCadre>
  );
}

function OubliWhatsApp() {
  const [num, setNum] = useState<string | null>(null);
  useEffect(() => {
    supabase.from("app_settings").select("value").eq("key", "whatsapp_support").maybeSingle()
      .then(({ data }) => setNum(String(data?.value ?? "").replace(/\D/g, "") || null));
  }, []);
  if (!num) return <span>Contactez le support.</span>;
  const msg = encodeURIComponent("Bonjour, j'ai oublié mon mot de passe BrodIA.");
  return <a href={`https://wa.me/${num}?text=${msg}`} target="_blank" rel="noreferrer" className="font-semibold text-primary">Écrivez-nous sur WhatsApp</a>;
}
