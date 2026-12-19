import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Download, type LucideIcon } from "lucide-react";

export const fcfa = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} FCFA`;
export const nb = (n: number) => Math.round(n).toLocaleString("fr-FR");
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
export const dateCourte = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) : "—");
export const dateHeure = (d: string | null | undefined) => (d ? new Date(d).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—");
export const ilYa = (d: string | null | undefined) => {
  if (!d) return "jamais";
  const j = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  return j <= 0 ? "aujourd'hui" : j === 1 ? "hier" : `il y a ${j} j`;
};

/** Couleurs des graphiques, accordées au thème indigo et or. */
export const COULEURS = ["#ff7a2e", "#8b7cf6", "#38bdf8", "#f472b6", "#34d399", "#fb923c", "#a3a3a3"];

export function Carte({ titre, action, children, className = "" }: { titre?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card-atelier p-4 sm:p-5 ${className}`}>
      {(titre || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {titre && <h3 className="font-display text-base font-semibold sm:text-lg">{titre}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Evolution({ v, prec, inverse }: { v: number; prec: number; inverse?: boolean }) {
  if (!prec && !v) return null;
  const d = prec ? Math.round(((v - prec) / prec) * 100) : 100;
  const bon = inverse ? d <= 0 : d >= 0;
  const I = d >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${bon ? "text-emerald-400" : "text-rose-400"}`}>
      <I className="h-3.5 w-3.5" />{d > 0 ? "+" : ""}{d} %
    </span>
  );
}

export function Kpi({ icon: I, label, valeur, sous, v, prec, accent, inverse }: { icon: LucideIcon; label: string; valeur: string; sous?: ReactNode; v?: number; prec?: number; accent?: boolean; inverse?: boolean }) {
  return (
    <div className={`card-atelier p-4 ${accent ? "ring-1 ring-primary/40" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 text-primary"><I className="h-[18px] w-[18px]" /></span>
        {v !== undefined && prec !== undefined && <Evolution v={v} prec={prec} {...(inverse ? { inverse } : {})} />}
      </div>
      <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-2xl font-bold leading-tight">{valeur}</p>
      {sous && <p className="mt-1 text-xs text-muted-foreground">{sous}</p>}
    </div>
  );
}

export function Ligne({ k, v }: { k: ReactNode; v: ReactNode }) {
  return <div className="flex items-center justify-between gap-3 border-b border-white/5 py-2 text-sm last:border-0"><span className="text-muted-foreground">{k}</span><span className="text-right font-semibold">{v}</span></div>;
}

export function Barre({ label, valeur, max, droite }: { label: ReactNode; valeur: number; max: number; droite?: ReactNode }) {
  return (
    <div className="py-1.5">
      <div className="flex justify-between gap-2 text-sm"><span className="truncate">{label}</span><span className="shrink-0 font-semibold">{droite ?? nb(valeur)}</span></div>
      <div className="mt-1 h-1.5 rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-primary to-[oklch(0.82_0.15_58)]" style={{ width: `${max ? Math.max(2, (valeur / max) * 100) : 0}%` }} /></div>
    </div>
  );
}

export function Pastille({ ton, children }: { ton: "ok" | "attente" | "ko" | "neutre" | "or"; children: ReactNode }) {
  const c = { ok: "bg-emerald-500/15 text-emerald-300", attente: "bg-amber-500/15 text-amber-300", ko: "bg-rose-500/15 text-rose-300", neutre: "bg-white/8 text-muted-foreground", or: "bg-primary/15 text-primary" }[ton];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${c}`}>{children}</span>;
}

export function Vide({ texte }: { texte: string }) {
  return <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-muted-foreground">{texte}</p>;
}

export function Chargement({ h = "h-64" }: { h?: string }) {
  return <div className={`skeleton-or rounded-3xl ${h}`} />;
}

/** Export CSV (ouvre dans Excel / Google Sheets). */
export function exportCsv(nom: string, lignes: Record<string, unknown>[]) {
  if (!lignes.length) return;
  const cols = Object.keys(lignes[0]!);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = "﻿" + [cols.join(";"), ...lignes.map((l) => cols.map((c) => esc(l[c])).join(";"))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `${nom}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

export function BoutonCsv({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="chip text-xs"><Download className="h-3.5 w-3.5" />Exporter</button>;
}

export function Filtres<T extends string>({ valeur, options, onChange }: { valeur: T; options: readonly { k: T; label: string }[]; onChange: (k: T) => void }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
      {options.map((o) => (
        <button key={o.k} onClick={() => onChange(o.k)} className={`chip whitespace-nowrap text-xs ${valeur === o.k ? "!border-primary !bg-primary !text-primary-foreground" : ""}`}>{o.label}</button>
      ))}
    </div>
  );
}

export const tooltipStyle = {
  contentStyle: { background: "oklch(0.18 0.012 45)", border: "1px solid oklch(1 0 0 / 0.1)", borderRadius: 12, fontSize: 12, color: "#f5efe3" },
  labelStyle: { color: "#c9c3d9" },
  cursor: { fill: "oklch(1 0 0 / 0.04)" },
};
