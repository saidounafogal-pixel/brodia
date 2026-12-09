import { useEffect, useMemo, useRef, useState } from "react";
import { Grid3x3, Maximize, Moon, Pause, Play, RotateCw, Route as RouteIcon, ScanSearch, Sun, ZoomIn, ZoomOut } from "lucide-react";
import { STITCH, JUMP, TRIM, COLOR_CHANGE, type Pattern } from "@/lib/broderie/design";
import { diagnostiquer, type Diagnostic } from "@/lib/broderie/analyse";
import { FicheProduction } from "./FicheProduction";

/** Segment : x0, y0, x1, y1 (0,1 mm), couleur, type (0 = point, 1 = déplacement / saut) */
type Seg = [number, number, number, number, number, number];

function segments(p: Pattern) {
  const out: Seg[] = [];
  let ci = 0, prev: [number, number] | null = null, enSaut = false;
  for (const [x, y, c] of p.stitches) {
    if (c === COLOR_CHANGE) { ci++; enSaut = true; if (prev) prev = [x, y]; continue; }
    if (c === JUMP || c === TRIM) { enSaut = true; if (!prev) prev = [x, y]; continue; }
    if (c !== STITCH) continue;
    if (prev) out.push([prev[0], prev[1], x, y, ci, enSaut ? 1 : 0]);
    prev = [x, y]; enSaut = false;
  }
  return out;
}

const FONDS = [
  { k: "sombre", label: "Sombre", couleur: "#0f1424", icon: Moon },
  { k: "tissu", label: "Tissu clair", couleur: "#f3f2ee", icon: Sun },
] as const;

export function Visionneuse({ pattern, onCouleur, hauteur = "h-[62vh]", tissu, titre }: { pattern: Pattern; onCouleur?: (index: number, hex: string) => void; hauteur?: string; tissu?: string; titre?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const boite = useRef<HTMLDivElement>(null);
  const segs = useMemo(() => segments(pattern), [pattern]);
  const diag = useMemo(() => diagnostiquer(pattern), [pattern]);
  // fond de départ : clair si les fils sont surtout foncés (fil noir invisible sur fond sombre), sombre sinon
  const [fond, setFond] = useState<(typeof FONDS)[number]["k"]>(() => {
    const ls = (pattern.threads ?? []).map((h) => { const v = parseInt(String(h).replace("#", ""), 16); return Number.isFinite(v) ? 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) : 128; });
    return ls.length && ls.reduce((a, b) => a + b, 0) / ls.length < 90 ? "tissu" : "sombre";
  });
  const [grille, setGrille] = useState(false);
  const [voirSauts, setVoirSauts] = useState(false);
  const [rot, setRot] = useState(0);
  const [prog, setProg] = useState(1); // 0..1
  const [lecture, setLecture] = useState(false);
  const [vitesse, setVitesse] = useState(3);
  const [vue, setVue] = useState({ zoom: 1, dx: 0, dy: 0 });
  const [solo, setSolo] = useState<number | null>(null);

  // bornes du dessin
  const bornes = useMemo(() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of segs) { x0 = Math.min(x0, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); x1 = Math.max(x1, s[0], s[2]); y1 = Math.max(y1, s[1], s[3]); }
    return { x0, y0, x1, y1 };
  }, [segs]);

  // lecture animée
  useEffect(() => {
    if (!lecture) return;
    let raf = 0;
    const tick = () => {
      setProg((p) => {
        const n = Math.min(1, p + (vitesse * vitesse * 4) / Math.max(1, segs.length));
        if (n >= 1) setLecture(false);
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lecture, vitesse, segs.length]);

  // dessin
  useEffect(() => {
    const c = cv.current, b = boite.current;
    if (!c || !b || !segs.length) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = b.clientWidth, H = b.clientHeight;
    c.width = W * dpr; c.height = H * dpr; c.style.width = `${W}px`; c.style.height = `${H}px`;
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = FONDS.find((f) => f.k === fond)!.couleur; g.fillRect(0, 0, W, H);
    const { x0, y0, x1, y1 } = bornes;
    const bw = x1 - x0, bh = y1 - y0, tourne = rot % 180 !== 0;
    const ew = tourne ? bh : bw, eh = tourne ? bw : bh;
    const sc = Math.min((W - 32) / ew, (H - 32) / eh) * vue.zoom;
    g.save();
    g.translate(W / 2 + vue.dx, H / 2 + vue.dy);
    g.rotate((rot * Math.PI) / 180);
    g.scale(sc, sc);
    g.translate(-(x0 + bw / 2), -(y0 + bh / 2));
    // grille de 1 cm
    if (grille) {
      g.strokeStyle = fond === "sombre" ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.10)";
      g.lineWidth = 1 / sc;
      g.beginPath();
      for (let x = Math.floor(x0 / 100) * 100; x <= x1 + 100; x += 100) { g.moveTo(x, y0 - 100); g.lineTo(x, y1 + 100); }
      for (let y = Math.floor(y0 / 100) * 100; y <= y1 + 100; y += 100) { g.moveTo(x0 - 100, y); g.lineTo(x1 + 100, y); }
      g.stroke();
    }
    const n = Math.floor(prog * segs.length);
    const ep = Math.max(3.2, 1.1 / sc); // épaisseur d'un fil ≈ 0,32 mm
    g.lineCap = "round";
    // points, regroupés par couleur
    const passes: [number, number][] = [[0.6, ep + 1.2 / sc], [1, ep]];
    for (const [ombre, w] of passes) {
      let i = 0;
      while (i < n) {
        const ci = segs[i]![4];
        let j = i;
        while (j < n && segs[j]![4] === ci) j++;
        const hex = pattern.threads[ci] ?? "#888888";
        const attenue = solo !== null && solo !== ci;
        g.strokeStyle = ombre < 1 ? assombrir(hex, ombre) : hex;
        g.globalAlpha = attenue ? 0.12 : 1;
        g.lineWidth = w;
        g.beginPath();
        for (let k = i; k < j; k++) { const s = segs[k]!; if (s[5]) continue; g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }
        g.stroke();
        i = j;
      }
    }
    g.globalAlpha = 1;
    // déplacements et sauts (fils à couper)
    if (voirSauts) {
      g.strokeStyle = "rgba(255,80,80,0.75)"; g.lineWidth = 1 / sc; g.setLineDash([4 / sc, 3 / sc]);
      g.beginPath();
      for (let k = 0; k < n; k++) { const s = segs[k]!; if (s[5]) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); } }
      g.stroke(); g.setLineDash([]);
    }
    // aiguille
    if (prog < 1 && n > 0) {
      const s = segs[n - 1]!;
      g.fillStyle = "#e8b14c"; g.beginPath(); g.arc(s[2], s[3], 6 / sc, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }, [segs, bornes, fond, grille, voirSauts, rot, prog, vue, pattern.threads, solo]);

  // redimensionnement
  useEffect(() => {
    const b = boite.current;
    if (!b) return;
    const ro = new ResizeObserver(() => setVue((v) => ({ ...v })));
    ro.observe(b);
    return () => ro.disconnect();
  }, []);

  // déplacement à la souris / au doigt, zoom molette et pincement
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const onDown = (e: React.PointerEvent) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const onMove = (e: React.PointerEvent) => {
    const p = pointeurs.current;
    const old = p.get(e.pointerId);
    if (!old) return;
    p.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p.size === 2) {
      const [a, b] = [...p.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinch.current) setVue((v) => ({ ...v, zoom: clamp(v.zoom * (d / pinch.current!), 0.5, 30) }));
      pinch.current = d;
    } else setVue((v) => ({ ...v, dx: v.dx + e.clientX - old.x, dy: v.dy + e.clientY - old.y }));
  };
  const onUp = (e: React.PointerEvent) => { pointeurs.current.delete(e.pointerId); pinch.current = null; };
  const zoomer = (f: number) => setVue((v) => ({ zoom: clamp(v.zoom * f, 0.5, 30), dx: v.dx * f, dy: v.dy * f }));

  const lancer = () => { if (prog >= 1) setProg(0); setLecture(!lecture); };
  const pointsAffiches = Math.floor(prog * diag.points);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tuile label="Points" valeur={diag.points.toLocaleString("fr-FR")} />
        <Tuile label="Taille" valeur={`${(diag.largeurMm / 10).toFixed(1)} × ${(diag.hauteurMm / 10).toFixed(1)} cm`} />
        <Tuile label="Durée machine" valeur={`≈ ${diag.dureeMin} min`} />
        <Tuile label="Sécurité machine" valeur={`${diag.note} / 100`} ton={diag.note >= 85 ? "ok" : diag.note >= 65 ? "attention" : "probleme"} />
      </div>

      <div ref={boite} className={`relative touch-none overflow-hidden rounded-3xl border border-white/10 ${hauteur}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onWheel={(e) => zoomer(e.deltaY < 0 ? 1.15 : 1 / 1.15)}>
        <canvas ref={cv} className="block" />
        <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
          {prog < 1 ? `${pointsAffiches.toLocaleString("fr-FR")} / ${diag.points.toLocaleString("fr-FR")} points` : `${diag.couleurs.length} bloc(s) de couleur`}
        </div>
        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <BoutonRond onClick={() => zoomer(1.4)} label="Zoomer"><ZoomIn className="h-4 w-4" /></BoutonRond>
          <BoutonRond onClick={() => zoomer(1 / 1.4)} label="Dézoomer"><ZoomOut className="h-4 w-4" /></BoutonRond>
          <BoutonRond onClick={() => setVue({ zoom: 1, dx: 0, dy: 0 })} label="Recentrer"><Maximize className="h-4 w-4" /></BoutonRond>
        </div>
      </div>

      {/* barre de lecture */}
      <div className="card-atelier space-y-3 p-3">
        <div className="flex items-center gap-3">
          <button onClick={lancer} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_-8px_var(--gold)]" aria-label={lecture ? "Pause" : "Lecture"}>
            {lecture ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          <input type="range" min={0} max={1000} value={Math.round(prog * 1000)} onChange={(e) => { setLecture(false); setProg(Number(e.target.value) / 1000); }} className="flex-1 accent-[var(--gold)]" aria-label="Avancement" />
          <select value={vitesse} onChange={(e) => setVitesse(Number(e.target.value))} className="rounded-lg border border-white/10 bg-transparent px-2 py-1 text-xs" aria-label="Vitesse">
            {[1, 2, 3, 5, 8].map((v) => <option key={v} value={v} className="bg-card">×{v}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          <Outil actif={fond === "tissu"} onClick={() => setFond(fond === "sombre" ? "tissu" : "sombre")} icon={fond === "sombre" ? Moon : Sun} label="Fond" />
          <Outil actif={grille} onClick={() => setGrille(!grille)} icon={Grid3x3} label="Grille 1 cm" />
          <Outil actif={voirSauts} onClick={() => setVoirSauts(!voirSauts)} icon={RouteIcon} label="Sauts" />
          <Outil onClick={() => setRot((rot + 90) % 360)} icon={RotateCw} label="Tourner" />
          <Outil onClick={() => { setProg(1); setLecture(false); setSolo(null); setVue({ zoom: 1, dx: 0, dy: 0 }); }} icon={ScanSearch} label="Réinitialiser" />
        </div>
      </div>

      <Fiche diag={diag} threads={pattern.threads} solo={solo} setSolo={setSolo} onCouleur={onCouleur} />
      <FicheProduction pattern={pattern} diag={diag} tissu={tissu} titre={titre} />
    </div>
  );
}

function Fiche({ diag, threads, solo, setSolo, onCouleur }: { diag: Diagnostic; threads: string[]; solo: number | null; setSolo: (n: number | null) => void; onCouleur?: ((i: number, hex: string) => void) | undefined }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="card-atelier p-4">
        <p className="font-display text-base font-semibold">Ordre des fils</p>
        <p className="mb-2 text-xs text-muted-foreground">Touchez un fil pour le voir seul.{onCouleur ? " Touchez la pastille pour changer sa couleur." : ""}</p>
        <ol className="space-y-1.5">
          {diag.couleurs.map((c, n) => (
            <li key={c.index} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm transition ${solo === c.index ? "bg-white/8" : ""}`}>
              <span className="w-5 text-right text-xs font-bold text-muted-foreground">{n + 1}</span>
              <label className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded-full ring-2 ring-white/15" style={{ background: threads[c.index] }}>
                {onCouleur && <input type="color" value={threads[c.index]} onChange={(e) => onCouleur(c.index, e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />}
              </label>
              <button onClick={() => setSolo(solo === c.index ? null : c.index)} className="flex flex-1 items-center justify-between text-left">
                <span className="font-mono text-xs uppercase text-muted-foreground">{threads[c.index]}</span>
                <span className="font-semibold">{c.points.toLocaleString("fr-FR")} pts <span className="text-xs font-normal text-muted-foreground">· {c.longueurFilM} m</span></span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="card-atelier p-4">
        <p className="mb-2 font-display text-base font-semibold">Contrôle qualité</p>
        <div className="space-y-2">
          {diag.alertes.map((a) => (
            <div key={a.titre} className={`rounded-xl border p-2.5 text-sm ${a.niveau === "ok" ? "border-emerald-500/30 bg-emerald-500/10" : a.niveau === "attention" ? "border-amber-500/30 bg-amber-500/10" : "border-rose-500/30 bg-rose-500/10"}`}>
              <p className={`font-semibold ${a.niveau === "ok" ? "text-emerald-300" : a.niveau === "attention" ? "text-amber-300" : "text-rose-300"}`}>{a.titre}</p>
              <p className="text-xs text-foreground/80">{a.detail}</p>
            </div>
          ))}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 text-sm">
          {([
            ["Changements de fil", diag.changementsCouleur], ["Coupes de fil", diag.coupes], ["Sauts", diag.sauts],
            ["Fil du dessus", `≈ ${diag.filM} m`], ["Point le plus long", `${diag.pointMaxMm} mm`], ["Point moyen", `${diag.pointMoyenMm} mm`],
            ["Densité", `${diag.densite} pts/cm²`], ["Surface brodée", `≈ ${diag.surfaceCm2} cm²`],
          ] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-white/5 py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{typeof v === "number" ? v.toLocaleString("fr-FR") : v}</dd></div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function Tuile({ label, valeur, ton }: { label: string; valeur: string; ton?: "ok" | "attention" | "probleme" }) {
  const c = ton === "ok" ? "text-emerald-300" : ton === "attention" ? "text-amber-300" : ton === "probleme" ? "text-rose-300" : "";
  return <div className="card-atelier px-3 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p><p className={`font-display text-lg font-bold leading-tight ${c}`}>{valeur}</p></div>;
}
function Outil({ actif, onClick, icon: I, label }: { actif?: boolean; onClick: () => void; icon: typeof Play; label: string }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition ${actif ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-white/5"}`}>
      <I className="h-5 w-5" />{label}
    </button>
  );
}
function BoutonRond({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return <button onClick={onClick} onPointerDown={(e) => e.stopPropagation()} aria-label={label} className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white backdrop-blur">{children}</button>;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function assombrir(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${((n >> 16) & 255) * f | 0},${((n >> 8) & 255) * f | 0},${(n & 255) * f | 0})`;
}
