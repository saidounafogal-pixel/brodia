import { useEffect, useState, type ReactNode, type InputHTMLAttributes } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { PAYS_AFRIQUE, PAYS_PAR_ISO, drapeau, numeroInternational } from "@/lib/pays";
import { LogoComplet } from "@/components/Logo";


/** Fond commun des écrans de connexion : tambour à broder doré, piqûres animées. */
export function AuthCadre({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[30rem] w-[30rem] rounded-full border-[14px] border-[oklch(0.79_0.135_78/0.10)]" />
      <div aria-hidden className="pointer-events-none absolute -right-28 -top-28 h-[24rem] w-[24rem] rounded-full border-2 border-dashed border-[oklch(0.79_0.135_78/0.22)]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-40 h-[26rem] w-[26rem] rounded-full bg-[radial-gradient(circle,oklch(0.79_0.135_78/0.12),transparent_70%)]" />
      <div className="relative mx-auto grid min-h-screen max-w-6xl lg:grid-cols-2 lg:gap-16 lg:px-10">
        <aside className="hidden flex-col justify-center lg:flex">{aside}</aside>
        <main className="flex flex-col px-5 pb-10 pt-7 sm:mx-auto sm:w-full sm:max-w-md lg:justify-center lg:px-0">{children}</main>
      </div>
    </div>
  );
}

export function AsideMarque() {
  return (
    <div className="animate-float-in">
      <LogoComplet className="w-64" />
      <h2 className="mt-10 font-display text-5xl font-bold leading-[1.05]">
        De la photo<br />à la <span className="gold-text">machine</span>,<br />en une minute.
      </h2>
      <div className="stitch-line stitch-run mt-8 w-48 rounded-full" />
      <ul className="mt-8 space-y-4 text-lg text-muted-foreground">
        {[
          "Numérisation fidèle de vos photos, au point près",
          "Fichiers DST, PES, JEF, EXP pour toutes les machines",
          "Catalogue de modèles prêts à broder",
          "Paiement Mobile Money, 3 crédits offerts",
        ].map((t) => (
          <li key={t} className="flex items-start gap-3"><span className="mt-2.5 h-1.5 w-4 shrink-0 rounded-full bg-primary" />{t}</li>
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

/** Numéro WhatsApp : les 54 pays d'Afrique, drapeau et indicatif, recherche par nom. */
export function ChampWhatsApp({ pays, setPays, numero, setNumero }: { pays: string; setPays: (v: string) => void; numero: string; setNumero: (v: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState("");
  const p = PAYS_PAR_ISO[pays] ?? PAYS_AFRIQUE[0]!;
  const sansAccent = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const liste = PAYS_AFRIQUE.filter((x) => !q || sansAccent(x.nom).includes(sansAccent(q)) || x.indicatif.startsWith(q.replace(/\D/g, "") || "-"));
  return (
    <div className="block">
      <span className="mb-1.5 block text-sm font-semibold text-foreground/85">Numéro WhatsApp</span>
      <span className="relative flex gap-2">
        <button type="button" onClick={() => setOuvert(!ouvert)} aria-label={`Pays : ${p.nom}`} aria-expanded={ouvert}
          className="field flex w-[7.8rem] shrink-0 items-center gap-2 pr-2">
          <img src={drapeau(p.iso)} alt="" className="h-4 w-6 shrink-0 rounded-[3px] object-cover ring-1 ring-white/15" />
          <span className="font-semibold">+{p.indicatif}</span>
          <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground" />
        </button>
        <input className="field" inputMode="tel" autoComplete="tel-national" placeholder="90 12 34 56" value={numero} onChange={(e) => setNumero(e.target.value)} required />
        {ouvert && (
          <div className="absolute left-0 top-full z-40 mt-2 w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-card shadow-2xl">
            <div className="border-b border-white/8 p-2">
              <input autoFocus className="field py-2.5" placeholder="Rechercher un pays ou un indicatif" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ul className="max-h-72 overflow-y-auto py-1">
              {liste.map((x) => (
                <li key={x.iso}>
                  <button type="button" onClick={() => { setPays(x.iso); setOuvert(false); setQ(""); }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-white/5 ${x.iso === pays ? "bg-primary/10 text-primary" : ""}`}>
                    <img src={drapeau(x.iso)} alt="" loading="lazy" className="h-4 w-6 shrink-0 rounded-[3px] object-cover ring-1 ring-white/15" />
                    <span className="flex-1">{x.nom}</span>
                    <span className="text-muted-foreground">+{x.indicatif}</span>
                  </button>
                </li>
              ))}
              {!liste.length && <li className="px-3 py-4 text-center text-sm text-muted-foreground">Aucun pays trouvé</li>}
            </ul>
          </div>
        )}
      </span>
      <span className="mt-1.5 block text-xs text-muted-foreground">Pour vous envoyer vos fichiers et vous aider en cas de besoin.</span>
    </div>
  );
}

/** Numéro complet au format international, ou null s'il n'est pas plausible. */
export function whatsappComplet(pays: string, numero: string) {
  return numeroInternational(pays, numero);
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
