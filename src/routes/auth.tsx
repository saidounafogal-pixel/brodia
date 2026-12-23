import { BRODIA_ORIGIN, estLienEnrolement } from "@/lib/site-url";
import {monEspace,type MonEspace} from "@/lib/atelier/espace";
import {RegionVille} from "@/components/atelier/inscription-choix";
import {ChoixProfil} from "@/components/choix-profil";
import {creerAtelierInscription,CLE_SOURCE} from "@/lib/atelier/inscription-atelier";
import {profilSaaS} from "@/lib/atelier/saas";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Mail, Lock, User, Store, ImagePlus, ArrowLeft, ShoppingBag, Scissors, X, ScanLine } from "lucide-react";
import { ScannerQR } from "@/components/scanner-qr";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { AuthCadre, AsideMarque, Champ, ChampMotDePasse, ChampWhatsApp, BoutonGoogle, Separateur, BoutonPrincipal, whatsappComplet, useGoogleActif } from "@/components/auth-ui";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): {mode:"signup"|"login";type?:"client"|"atelier"|undefined;retour?:string|undefined;src?:"terrain"|undefined} => ({ src: s["src"]==="terrain" ? "terrain" as const : undefined, mode: s["mode"] === "signup" ? ("signup" as const) : ("login" as const), type: s["type"]==="client"||s["type"]==="atelier" ? s["type"] : undefined, retour: typeof s["retour"]==="string" && /^\/a\/[a-z0-9-]+(\?(invite=[0-9a-f-]{36}|origine=brodia(&modele=[0-9a-f-]{36})?))?$/i.test(s["retour"]) ? s["retour"] : undefined }),
  head: () => ({ meta: [{ title: "Connexion · BrodIA" }] }),
  component: Auth,
});

export async function continuerAvecGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${BRODIA_ORIGIN}/bienvenue`, queryParams: { prompt: "select_account" } },
  });
  if (error) toast.error("Connexion Google indisponible pour le moment. Utilisez votre e-mail.");
}

function Auth() {
  const { mode, retour, type: typeChoisi, src } = Route.useSearch();
  const terrain=src==="terrain"&&typeChoisi==="atelier";
  useEffect(()=>{if(terrain)try{sessionStorage.setItem(CLE_SOURCE,"terrain");}catch{/* stockage indisponible */}},[terrain]);
  const inscription = mode === "signup";
  const nav = useNavigate();
  const [scan, setScan] = useState(false);
  const [busy, setBusy] = useState(false);
  const googleActif = useGoogleActif();
  const [f, setF] = useState({ full_name: "", atelier: "", email: "", password: "" });
  const type:"client"|"atelier"=retour?"client":typeChoisi??"client";
  const [region,setRegion]=useState(""),[ville,setVille]=useState(""),[logo,setLogo]=useState<File|null>(null),[apercu,setApercu]=useState<string|null>(null);
  useEffect(()=>()=>{if(apercu)URL.revokeObjectURL(apercu);},[apercu]);
  const [pays, setPays] = useState("NE");
  const [numero, setNumero] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (inscription) {
        if(type==="atelier"&&f.atelier.trim().length<2)throw Error("Indiquez le nom de votre atelier.");
        if(!region||ville.trim().length<2)throw Error("Choisissez votre région et votre ville.");
        const phone = whatsappComplet(pays, numero);
        if (!phone) throw new Error("Numéro WhatsApp invalide.");
        const r = await fetch("/api/inscription", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, phone, country: pays }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? "Inscription impossible pour le moment.");
      }
      const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim().toLowerCase(), password: f.password });
      if (error) throw new Error("E-mail ou mot de passe incorrect.");
      if(inscription){try{await profilSaaS({data:{action:"configurer",type,region,ville}});}catch{if(retour){window.location.assign(retour);return;}window.location.assign("/bienvenue");return;}}
      if(inscription&&type==="atelier"){
        // L'atelier est créé ici même : pas d'écran « créer votre atelier » ensuite.
        const phone=whatsappComplet(pays,numero)!;
        try{const r=await creerAtelierInscription({nom:f.atelier,region,ville,whatsapp:phone,logo});if(!r.logoOk)toast.message("Atelier créé. Le logo n'a pas pu être ajouté : réessayez depuis les réglages.");}
        catch{toast.error("Compte créé, mais l'atelier n'a pas pu l'être. Terminez depuis votre espace.");}
        toast.success("Bienvenue sur BrodIA, votre atelier est prêt !");
        window.location.assign("/atelier?tab=accueil");return;
      }
      toast.success(inscription ? "Bienvenue sur BrodIA !" : "Content de vous revoir !");
      if(retour){window.location.assign(retour);return;}
      const espace=await monEspace().then(x=>JSON.parse(x) as MonEspace).catch(()=>null);
      await nav({ to: espace?.espace==="visiteur"?"/bienvenue":espace?.espace==="atelier"?"/atelier":"/catalogue" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    } finally { setBusy(false); }
  }

  async function google() { setBusy(true); await continuerAvecGoogle(); setBusy(false); }

  if (inscription && !typeChoisi && !retour) {
    return (
      <div className="relative min-h-screen overflow-hidden px-4 py-6">
        <div aria-hidden className="animate-brume pointer-events-none absolute left-1/2 top-1/3 h-[40rem] w-[40rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.65_0.2_42/0.3),transparent_65%)] blur-3xl" />
        <div className="relative mx-auto flex max-w-6xl items-center justify-between"><Link to="/"><Logo /></Link><Link to="/" aria-label="Fermer" className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-white/5"><X className="h-5 w-5" /></Link></div>
        <div className="relative grid min-h-[calc(100vh-6rem)] place-items-center py-8"><ChoixProfil enPage /></div>
      </div>
    );
  }

  return (
    <AuthCadre aside={<AsideMarque />}>
      <Link to="/" className="lg:hidden"><Logo /></Link>

      <div className="mt-8 animate-float-in lg:mt-0">
        {terrain && inscription && <div className="mb-4 flex items-center gap-3 rounded-2xl border border-primary/35 bg-primary/10 p-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Scissors className="h-5 w-5"/></span><div><p className="text-sm font-bold">Invitation de l’équipe BrodIA</p><p className="text-xs text-muted-foreground">Un seul formulaire, 1 minute. 3 crédits offerts pour démarrer.</p></div></div>}
        {inscription && !retour && !terrain && <Link to="/auth" search={{ mode: "signup" }} className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">{type === "atelier" ? <Scissors className="h-3.5 w-3.5" /> : <ShoppingBag className="h-3.5 w-3.5" />}{type === "atelier" ? "Compte atelier" : "Compte client"}<span className="text-muted-foreground">· changer</span></Link>}
        <h1 className="font-display text-[2rem] font-bold leading-tight">{retour ? (inscription ? "Créez votre compte" : "Connectez-vous") : inscription ? (type === "atelier" ? "Créez votre atelier" : "Créez votre compte") : "Bon retour parmi nous"}</h1>
        <p className="mt-2 text-muted-foreground">{inscription ? (type === "atelier" ? "Un seul formulaire : votre compte et votre atelier sont créés ensemble." : "Gratuit. Choisissez votre tenue et suivez sa confection.") : "Retrouvez votre espace et vos commandes."}</p>
      </div>

      <div className="mt-6 grid grid-cols-2 rounded-2xl bg-secondary p-1" role="tablist">
        {(["login", "signup"] as const).map((m) => (
          <Link key={m} to="/auth" search={{ mode: m, retour, type: typeChoisi, src }} replace role="tab" aria-selected={mode === m}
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

        {inscription && type === "atelier" && !terrain && !retour && (<>
          <button type="button" onClick={() => setScan(true)} className="flex w-full items-center gap-3 rounded-2xl border border-primary/45 bg-primary/10 p-3.5 text-left transition hover:bg-primary/15">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><ScanLine className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold">Scanner le QR de l'équipe BrodIA</span><span className="block text-xs text-muted-foreground">Un agent BrodIA est avec vous ? Scannez son code pour être enrôlé directement.</span></span>
          </button>
          <Separateur />
        </>)}
        {scan && <ScannerQR titre="Scannez le QR de l'équipe BrodIA" texte="Visez le code affiché sur le téléphone de l'agent." onFermer={() => setScan(false)} onLu={(v) => {
          setScan(false);
          if (!estLienEnrolement(v)) { toast.error("Ce QR code n'est pas celui de l'équipe BrodIA."); return; }
          try { sessionStorage.setItem(CLE_SOURCE, "terrain"); } catch { /* stockage indisponible */ }
          toast.success("QR reconnu : enrôlement par l'équipe BrodIA");
          void nav({ to: "/auth", search: { mode: "signup", type: "atelier", src: "terrain" }, replace: true });
        }} />}
        <form onSubmit={submit} className="space-y-4">
          {inscription && (<>
            {type === "atelier" && (<>
              <Champ label="Nom de l'atelier" icon={<Store />} value={f.atelier} onChange={set("atelier")} required minLength={2} maxLength={100} placeholder="Couture Al Amine" />
              <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-white/15 bg-white/[.02] p-3 transition hover:border-primary/50">
                {apercu ? <img src={apercu} alt="" className="h-14 w-14 rounded-xl bg-white object-contain" /> : <span className="grid h-14 w-14 place-items-center rounded-xl bg-primary/12 text-primary"><ImagePlus className="h-6 w-6" /></span>}
                <span className="min-w-0 flex-1"><b className="block text-sm">{logo ? "Logo choisi" : "Logo de l'atelier"}</b><span className="text-xs text-muted-foreground">Facultatif. Vous pourrez le changer plus tard.</span></span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const x = e.target.files?.[0] ?? null; setLogo(x); setApercu(x ? URL.createObjectURL(x) : null); }} />
              </label>
            </>)}
            <Champ label={type === "atelier" ? "Votre nom (responsable)" : "Nom complet"} icon={<User />} value={f.full_name} onChange={set("full_name")} required minLength={3} autoComplete="name" placeholder="Aïcha Moussa" />
            <ChampWhatsApp pays={pays} setPays={setPays} numero={numero} setNumero={setNumero} />
            <RegionVille region={region} ville={ville} setRegion={setRegion} setVille={setVille}/>
          </>)}
          <Champ label="Adresse e-mail" icon={<Mail />} type="email" value={f.email} onChange={set("email")} required autoComplete="email" placeholder="vous@exemple.com" />
          <ChampMotDePasse label="Mot de passe" icon={<Lock />} value={f.password} onChange={set("password")} required minLength={6}
            autoComplete={inscription ? "new-password" : "current-password"} placeholder={inscription ? "6 caractères minimum" : "Votre mot de passe"} />
          <BoutonPrincipal busy={busy}>{busy ? "Un instant…" : inscription ? (type === "atelier" ? "Créer mon atelier" : "Créer mon compte") : "Se connecter"}</BoutonPrincipal>
        </form>
      </div>

      {!inscription && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Mot de passe oublié ? <OubliWhatsApp />
        </p>
      )}
      {inscription && !retour && <Link to="/" className="mx-auto mt-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />Retour à l'accueil</Link>}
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
