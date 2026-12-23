/** Retouche simple d'un fichier numérisé, pensée pour un tailleur débutant :
 *  toucher un élément pour le sélectionner, le supprimer, alléger le nombre de points, changer la taille.
 *  Aucun appel à l'IA, aucun crédit : le moteur refait les points à partir du dessin validé. */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Feather, Ruler, Trash2, Undo2, X, Check } from "lucide-react";
import type { Plan } from "@/lib/broderie/plan";
import { buildDesign } from "@/lib/broderie/plan";
import { stats as statsPattern } from "@/lib/broderie/design";
import { dessinAtelier } from "@/lib/broderie/atelier";
import { appliquerRetouches, cadrePlan, pieceAuPoint, pieceDe } from "@/lib/broderie/retouche";
import { enregistrerRetouche } from "@/lib/broderie/numeriser";

export type RetoucheFaite = Awaited<ReturnType<typeof enregistrerRetouche>>;

export function Retouche({ designId, plan, largeurMm, titre, tissu, onFin, onAnnuler }: {
  designId: string; plan: Plan; largeurMm: number; titre: string; tissu: string;
  onFin: (r: RetoucheFaite) => void; onAnnuler: () => void;
}) {
  const [supprimees, setSupprimees] = useState<Set<string>>(new Set());
  const [historique, setHistorique] = useState<Set<string>[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [densite, setDensite] = useState(plan.densite ?? 1);
  const [largeur, setLargeur] = useState(Math.round(largeurMm / 5) / 2); // cm, pas de 0,5
  const [apercu, setApercu] = useState<{ points: number; hauteur: number; largeur: number } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const [, , X1, Y1] = useMemo(() => cadrePlan(plan), [plan]);
  const W = Math.ceil(X1 + 2), H = Math.ceil(Y1 + 2);
  const base = useMemo(() => { const { densite: _d, ...p } = plan; return p as Plan; }, [plan]);

  const retouche = useMemo(() => { try { return appliquerRetouches(base, { supprimees, densite }); } catch { return null; } }, [base, supprimees, densite]);
  const nbPieces = useMemo(() => new Set(base.elements.map(pieceDe)).size, [base]);

  // dessin : plan retouché, sélection surlignée en orange
  useEffect(() => {
    const c = cv.current; if (!c || !retouche) return;
    const e = Math.min(3, 900 / Math.max(W, H));
    const fond = dessinAtelier(retouche, W, H, false, e);
    c.width = fond.width; c.height = fond.height;
    const g = c.getContext("2d")!;
    g.drawImage(fond, 0, 0);
    if (sel.size) {
      const choisis: Plan = { ...base, elements: base.elements.filter((x, i) => sel.has(pieceDe(x, i)) && !supprimees.has(pieceDe(x, i))).map((x) => ({ ...x, color: "#ff6a00" })) };
      g.globalAlpha = 0.85; g.drawImage(dessinAtelier(choisis, W, H, true, e), 0, 0); g.globalAlpha = 1;
    }
  }, [retouche, sel, W, H, base, supprimees]);

  // nombre de points et taille, recalculés après chaque réglage
  useEffect(() => {
    if (!retouche) return;
    const t = window.setTimeout(() => {
      try { const s = statsPattern(buildDesign(retouche, largeur * 10, titre, tissu).build()); setApercu({ points: s.points, hauteur: s.hauteur_mm, largeur: s.largeur_mm }); } catch { setApercu(null); }
    }, 350);
    return () => window.clearTimeout(t);
  }, [retouche, largeur, titre, tissu]);

  const toucher = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const p: [number, number] = [((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H];
    const id = pieceAuPoint(base, p, (14 / r.width) * W, supprimees);
    if (!id) { setSel(new Set()); return; }
    setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  const supprimer = () => {
    if (!sel.size) return;
    const n = new Set([...supprimees, ...sel]);
    if (base.elements.every((x, i) => n.has(pieceDe(x, i)))) { toast.error("Il faut garder au moins un élément."); return; }
    setHistorique((h) => [...h, supprimees]); setSupprimees(n); setSel(new Set());
  };
  const annulerSuppression = () => { const h = historique.at(-1); if (!h) return; setSupprimees(h); setHistorique((x) => x.slice(0, -1)); };

  const enregistrer = async () => {
    if (!retouche) return;
    setEnCours(true);
    try { const r = await enregistrerRetouche(designId, retouche, largeur * 10, titre, tissu); toast.success("Retouches enregistrées : nouveaux fichiers prêts."); onFin(r); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Enregistrement impossible."); }
    finally { setEnCours(false); }
  };

  const modifie = supprimees.size > 0 || densite !== (plan.densite ?? 1) || Math.abs(largeur * 10 - largeurMm) > 1;
  return (
    <div className="space-y-4 animate-float-in">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Retouche</p>
          <h1 className="font-display text-[1.7rem] font-bold leading-tight">{titre}</h1>
        </div>
        <button onClick={onAnnuler} aria-label="Fermer la retouche" className="rounded-full bg-white/5 p-2"><X className="h-5 w-5" /></button>
      </div>

      <div className="card-atelier p-3">
        <p className="px-1 text-sm">Touchez un élément pour le sélectionner (en orange), puis supprimez-le. {nbPieces > 1 ? `${nbPieces} éléments au total.` : ""}</p>
        <canvas ref={cv} onPointerDown={toucher} className="mt-2 max-h-[55vh] w-full touch-manipulation rounded-xl object-contain" style={{ aspectRatio: `${W} / ${H}` }} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button disabled={!sel.size} onClick={supprimer} className="btn-ligne flex items-center justify-center gap-2 py-3 text-sm disabled:opacity-40"><Trash2 className="h-4 w-4" />Supprimer{sel.size > 1 ? ` (${sel.size})` : ""}</button>
          <button disabled={!historique.length} onClick={annulerSuppression} className="btn-ligne flex items-center justify-center gap-2 py-3 text-sm disabled:opacity-40"><Undo2 className="h-4 w-4" />Annuler</button>
        </div>
      </div>

      <div className="card-atelier space-y-4 p-4">
        <label className="block">
          <span className="flex items-center justify-between text-sm font-semibold"><span className="flex items-center gap-2"><Feather className="h-4 w-4 text-primary" />Alléger</span><span className="tabular-nums">{densite >= 0.995 ? "aucun" : `−${Math.round((1 - densite) * 100)} %`}</span></span>
          <input type="range" min={0.5} max={1} step={0.05} value={densite} onChange={(e) => setDensite(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" style={{ direction: "rtl" }} />
          <span className="text-xs text-muted-foreground">Moins de points : broderie plus rapide et plus souple, un peu moins couvrante. Le dessin ne change pas.</span>
        </label>
        <label className="block">
          <span className="flex items-center justify-between text-sm font-semibold"><span className="flex items-center gap-2"><Ruler className="h-4 w-4 text-primary" />Largeur</span><span className="tabular-nums">{largeur} cm</span></span>
          <input type="range" min={4} max={35} step={0.5} value={largeur} onChange={(e) => setLargeur(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" />
        </label>
        {apercu && (
          <p className="rounded-xl bg-white/5 p-3 text-sm tabular-nums">
            <b>{apercu.points.toLocaleString("fr-FR")}</b> points · {(apercu.largeur / 10).toFixed(1)} × {(apercu.hauteur / 10).toFixed(1)} cm
          </p>
        )}
      </div>

      <button disabled={!modifie || !retouche || enCours} onClick={enregistrer} className="btn-or flex w-full items-center justify-center gap-2 py-4 text-lg disabled:opacity-50">
        <Check className="h-5 w-5" />{enCours ? "Création des nouveaux fichiers…" : "Enregistrer les retouches"}
      </button>
      <p className="text-center text-xs text-muted-foreground">Gratuit : aucun crédit n'est utilisé. Les fichiers DST et EXP sont remplacés.</p>
    </div>
  );
}
