import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Camera, Sparkles, Download, ShieldCheck } from "lucide-react";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/")({ component: Accueil });

const ETAPES = [
  { icon: Camera, titre: "Une photo", texte: "Capture Pinterest, photo d'un boubou ou d'une chemise : recadrez sur la broderie." },
  { icon: Sparkles, titre: "L'IA numérise", texte: "Elle relève chaque forme et chaque fil, puis vérifie et corrige son propre travail." },
  { icon: Download, titre: "Le fichier machine", texte: "Téléchargez le .DST, mettez-le sur la clé USB : la brodeuse fait le reste." },
];

function Accueil() {
  const session = useSession();
  const nav = useNavigate();
  useEffect(() => { if (session) void nav({ to: "/numeriser" }); }, [session]);
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-xl items-center justify-between px-5 pt-6">
        <Logo />
        <Link to="/auth" search={{ mode: "login" }} className="text-sm font-semibold text-muted-foreground">Connexion</Link>
      </header>
      <section className="mx-auto max-w-xl px-5 pt-10 animate-float-in">
        <p className="mb-3 inline-block rounded-full bg-primary/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary">Pour les couturiers et brodeurs</p>
        <h1 className="font-display text-[2.4rem] font-bold leading-[1.05]">
          Une broderie vous plaît ?<br /><span className="gold-text">Brodez-la ce soir.</span>
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
          Envoyez la photo, BrodIA la transforme en fichier prêt pour votre machine à broder. Plus besoin d'attendre un numériseur.
        </p>
        <Link to="/auth" search={{ mode: "signup" }} className="mt-7 flex w-full items-center justify-center rounded-2xl bg-primary py-4 text-lg font-bold text-primary-foreground shadow-lg shadow-primary/20">
          Essayer gratuitement
        </Link>
        <p className="mt-3 text-center text-sm text-muted-foreground">3 numérisations offertes à l'inscription</p>
        <div className="stitch-line stitch-run mt-10 rounded-full" />
      </section>
      <section className="mx-auto max-w-xl space-y-3 px-5 py-10">
        {ETAPES.map(({ icon: Icon, titre, texte }, i) => (
          <div key={titre} className="flex gap-4 rounded-2xl border border-border bg-card p-4 animate-float-in" style={{ animationDelay: `${0.1 + i * 0.08}s` }}>
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><Icon className="h-5 w-5" /></div>
            <div>
              <h3 className="font-display text-lg font-semibold">{i + 1}. {titre}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{texte}</p>
            </div>
          </div>
        ))}
        <div className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p>Formats <b>DST</b> (Tajima et la plupart des brodeuses chinoises) et <b>EXP</b> (Melco). Aperçu point par point avant de broder.</p>
        </div>
      </section>
    </div>
  );
}
