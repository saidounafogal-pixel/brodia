import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

export function PageTitle({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 animate-float-in">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1 font-display text-[2rem] font-bold leading-[1.05]">{title}</h1>
        {sub && <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

/** Pièce d'or = 1 crédit. */
export function Piece({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10" fill="url(#po)" stroke="#8a5a14" strokeWidth="1" />
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="#8a5a14" strokeWidth="1" strokeDasharray="1.6 1.4" />
      <path d="M8.5 15.5 L15.5 8.5" stroke="#5c3a0a" strokeWidth="1.6" strokeLinecap="round" />
      <defs><linearGradient id="po" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f7dd94" /><stop offset="1" stopColor="#c98f2c" /></linearGradient></defs>
    </svg>
  );
}

export function Prix({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold ${className}`}>
      <Piece /> {n} crédit{n > 1 ? "s" : ""}
    </span>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-white/[0.03] px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-lg font-semibold">{value}</p>
    </div>
  );
}

export function Fils({ fils, ordre }: { fils: string[]; ordre?: string[] }) {
  return (
    <div className="card-atelier p-4">
      <p className="text-sm font-bold">{fils.length} fil{fils.length > 1 ? "s" : ""} à préparer</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {fils.map((c, i) => (
          <span key={c} className="flex items-center gap-2 rounded-full bg-white/[0.05] py-1 pl-1 pr-3 text-xs font-semibold">
            <i className="h-6 w-6 rounded-full border border-white/25 shadow-inner" style={{ background: c }} />Aiguille {i + 1}
          </span>
        ))}
      </div>
      {ordre && ordre.length > 1 && (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Ordre de passage : {ordre.map((c) => fils.indexOf(c) + 1).join(" → ")}</p>
      )}
    </div>
  );
}

export function Vide({ icon, titre, texte, action }: { icon: ReactNode; titre: string; texte: string; action?: { to: string; label: string } }) {
  return (
    <div className="card-atelier seam px-6 py-10 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-primary">{icon}</div>
      <p className="mt-4 font-display text-xl font-semibold">{titre}</p>
      <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">{texte}</p>
      {action && <Link to={action.to} className="btn-or mt-5 px-5 py-3">{action.label}</Link>}
    </div>
  );
}

export const nomFichier = (t: string) =>
  (t || "broderie").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "broderie";

export const CATEGORIES: { code: string; label: string }[] = [
  { code: "tous", label: "Tout" }, { code: "plastron", label: "Plastrons" }, { code: "motif", label: "Motifs" },
  { code: "col", label: "Cols" }, { code: "bordure", label: "Bordures" }, { code: "manche", label: "Manches" }, { code: "ensemble", label: "Ensembles" },
];
