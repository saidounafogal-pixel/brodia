import {creerAtelierInscription} from "@/lib/atelier/inscription-atelier";
import {ChoixCompte,RegionVille,type TypeCompte} from "@/components/atelier/inscription-choix";
import {profilSaaS} from "@/lib/atelier/saas";
import {monEspace,type MonEspace} from "@/lib/atelier/espace";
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

export function profilComplet(p: { full_name: string | null; phone: string | null } | null) {
  return !!(p?.full_name && p.full_name.trim().length >= 3 && p?.phone);
}

function Bienvenue() {
  const nav = useNavigate();
  const [pret, setPret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uid, setUid] = useState("");
  const [f, setF] = useState({ full_name: "", atelier: "" });
  const [type,setType]=useState<TypeCompte>("client"),[region,setRegion]=useState(""),[ville,setVille]=useState("");
  const [pays, setPays] = useState("NE");
  const [numero, setNumero] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return void nav({ to: "/auth", search: { mode: "login" } });
      setUid(u.user.id);
      const { data: p } = await supabase.from("profiles").select("full_name,phone,atelier,country").eq("id", u.user.id).maybeSingle();
      const e=await monEspace().then(x=>JSON.parse(x) as MonEspace).catch(()=>null);
      if (profilComplet(p)&&(e?.type_compte||e?.atelier||e?.espace==="admin")) return void nav({ to: "/catalogue", replace: true });
      const m = u.user.user_metadata ?? {};
      if(e?.type_compte)setType(e.type_compte);
      if(e?.region)setRegion(e.region);
      setF({ full_name: p?.full_name ?? String(m["full_name"] ?? m["name"] ?? ""), atelier: p?.atelier ?? "" });
      if (p?.country) setPays(p.country);
      setPret(true);
    })();
  }, [nav]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if(!region||ville.trim().length<2)return void toast.error("Région et ville obligatoires.");
    if(type==="atelier"&&f.atelier.trim().length<2)return void toast.error("Indiquez le nom de votre atelier.");
    const phone = whatsappComplet(pays, numero);
    if (!phone) return void toast.error("Numéro WhatsApp invalide.");
    setBusy(true);
    const full_name = f.full_name.trim().replace(/\s+/g, " ").slice(0, 80);
    if (full_name.length < 3) { setBusy(false); return void toast.error("Indiquez votre nom complet."); }
    const [first_name = "", ...reste] = full_name.split(" ");
    const last_name = reste.join(" ");
    const { error } = await supabase.from("profiles").update({
      first_name, last_name, full_name, phone, country: pays,
      atelier: f.atelier.trim().slice(0, 80) || null, updated_at: new Date().toISOString(),
    }).eq("id", uid);
    if(!error){try{await profilSaaS({data:{action:"configurer",type,region,ville}});}catch{setBusy(false);return void toast.error("Profil non enregistré. Réessayez.");}}
    if(!error&&type==="atelier"){try{await creerAtelierInscription({nom:f.atelier,region,ville,whatsapp:phone});}catch{/* l'espace atelier proposera de terminer */}setBusy(false);toast.success("Bienvenue sur BrodIA, votre atelier est prêt !");window.location.assign("/atelier?tab=accueil");return;}
    setBusy(false);
    if (error) return void toast.error("Enregistrement impossible. Réessayez.");
    toast.success("Bienvenue sur BrodIA !");
    await nav({ to: type==="atelier"?"/atelier":"/catalogue", replace: true });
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
          <ChoixCompte value={type} onChange={setType}/><RegionVille region={region} ville={ville} setRegion={setRegion} setVille={setVille}/>
          <Champ label="Nom complet" icon={<User />} value={f.full_name} onChange={set("full_name")} required minLength={3} autoComplete="name" />
          <ChampWhatsApp pays={pays} setPays={setPays} numero={numero} setNumero={setNumero} />
          {type==="atelier"&&<Champ label="Nom de l'atelier" icon={<Store />} value={f.atelier} onChange={set("atelier")} required minLength={2} placeholder="Couture Al Amine" />}
          <BoutonPrincipal busy={busy}>{busy ? "Un instant…" : "Commencer"}</BoutonPrincipal>
        </form>
      </>)}
    </AuthCadre>
  );
}
