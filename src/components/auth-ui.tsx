import { useEffect, useState, type ReactNode, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { TelNiger, telNiger } from "@/components/tel-niger";
import { LogoComplet } from "@/components/Logo";


/** Fond commun des écrans de connexion : brume néon orangée sur noir. */
export function AuthCadre({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div aria-hidden className="animate-brume pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,oklch(0.66_0.21_42/0.42),transparent_65%)] blur-3xl" />
      <div aria-hidden className="animate-brume pointer-events-none absolute -bottom-48 -left-40 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,oklch(0.55_0.2_35/0.22),transparent_68%)] blur-3xl [animation-delay:-7s]" />
      <div className="relative mx-auto grid min-h-screen max-w-6xl grid-cols-1 lg:grid-cols-2 lg:gap-16 lg:px-10">
        <aside className="hidden flex-col justify-center lg:flex">{aside}</aside>
        <main className="flex min-w-0 flex-col px-5 pb-10 pt-7 sm:mx-auto sm:w-full sm:max-w-md lg:justify-center lg:px-0">{children}</main>
      </div>
    </div>
  );
}

export function AsideMarque() {
  return (
    <div className="animate-float-in">
      <LogoComplet className="w-56" />
      <h2 className="mt-10 font-display text-5xl font-bold leading-[1.04]">
        La couture africaine,<br /><span className="neon-text">à portée de main.</span>
      </h2>
      <ul className="mt-10 space-y-4 text-lg text-muted-foreground">
        {[
          "Des modèles brodés à faire coudre près de chez vous",
          "Mesures, commandes et messages réunis",
          "Suivi de la confection en trois étapes",
          "Une application professionnelle pour chaque atelier",
        ].map((t) => (
          <li key={t} className="flex items-start gap-3"><span className="mt-2.5 h-1.5 w-4 shrink-0 rounded-full bg-primary shadow-[0_0_12px_var(--neon-glow)]" />{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function Champ({ label, icon, droite, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; icon?: ReactNode; droite?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-foreground/85">{label}</span>
      <span className="relative block">
        {icon && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground [&>svg]:h-[18px] [&>svg]:w-[18px]">{icon}</span>}
        <input {...p} className={`field ${icon ? "pl-11" : ""} ${droite ? "pr-12" : ""}`} />
        {droite && <span className="absolute right-2 top-1/2 -translate-y-1/2">{droite}</span>}
      </span>
    </label>
  );
}

export function ChampMotDePasse(p: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; icon?: ReactNode }) {
  const [voir, setVoir] = useState(false);
  return (
    <Champ {...p} type={voir ? "text" : "password"}
      droite={<button type="button" onClick={() => setVoir(!voir)} aria-label={voir ? "Masquer" : "Afficher"} className="rounded-lg p-2 text-muted-foreground hover:text-foreground">{voir ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button>} />
  );
}

/** Numéro WhatsApp : Niger uniquement pour l'instant (+227 fixe). */
export function ChampWhatsApp({ numero, setNumero }: { pays?: string; setPays?: (v: string) => void; numero: string; setNumero: (v: string) => void }) {
  return <TelNiger label="Numéro WhatsApp" valeur={numero} onChange={setNumero} required aide="Pour suivre vos commandes et vous aider en cas de besoin." />;
}

/** Numéro complet au format international, ou null s'il n'est pas plausible. */
export function whatsappComplet(_pays: string, numero: string) {
  return telNiger(numero);
}

export function BoutonGoogle({ onClick, busy, label = "Continuer avec Google" }: { onClick: () => void; busy?: boolean; label?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={busy}
      className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white py-3.5 text-[15px] font-bold text-[#1f1f1f] shadow-[0_6px_24px_-8px_rgba(0,0,0,0.5)] transition hover:bg-white/90 active:scale-[0.99] disabled:opacity-60">
      <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {label}
    </button>
  );
}

export function Separateur({ texte = "ou avec votre e-mail" }: { texte?: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      <span className="h-px flex-1 bg-border" />{texte}<span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function BoutonPrincipal({ busy, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <button disabled={busy} className="btn-or mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-lg font-bold disabled:opacity-60">
      {busy && <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

/** Le bouton Google n'apparaît que si Google est activé dans Supabase (évite une page d'erreur). */
export function useGoogleActif() {
  const [actif, setActif] = useState(false);
  useEffect(() => {
    const url = import.meta.env["VITE_SUPABASE_URL"], key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => r.json()).then((j) => setActif(!!j?.external?.google)).catch(() => setActif(false));
  }, []);
  return actif;
}
