import { TISSUS } from "@/lib/broderie/tissus";

/** Choix du tissu : adapte automatiquement densité, sous-couche et compensation. */
export function ChoixTissu({ valeur, onChange }: { valeur: string; onChange: (code: string) => void }) {
  return (
    <div>
      <span className="text-sm font-semibold">Tissu à broder</span>
      <p className="text-xs text-muted-foreground">Les réglages du fichier s'adaptent au tissu pour une broderie qui tient au lavage.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {TISSUS.map((t) => (
          <button key={t.code} type="button" onClick={() => { onChange(t.code); try { localStorage.setItem("brodia-tissu", t.code); } catch { /* */ } }}
            className={`rounded-2xl border px-3 py-2.5 text-left transition ${valeur === t.code ? "border-primary bg-primary/12" : "border-white/10 bg-white/[0.03]"}`}>
            <span className={`block text-sm font-bold ${valeur === t.code ? "text-primary" : ""}`}>{t.nom}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{t.exemples}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function tissuMemorise() {
  try { return localStorage.getItem("brodia-tissu") ?? "coton"; } catch { return "coton"; }
}
