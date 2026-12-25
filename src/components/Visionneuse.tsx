import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Crosshair, Expand, Flag, Frame, Grid3x3, Maximize, Moon, Pause, Play,
  RotateCw, Route as RouteIcon, ScanSearch, Scissors, SkipBack, SkipForward, Spline, Sun, ZoomIn, ZoomOut,
} from "lucide-react";
import { STITCH, JUMP, TRIM, COLOR_CHANGE, type Pattern } from "@/lib/broderie/design";
import { diagnostiquer, type Diagnostic } from "@/lib/broderie/analyse";
import { FicheProduction } from "./FicheProduction";

/** Visionneuse de broderie façon logiciel pro (Ink/Stitch, Wilcom TrueView) :
 *  simulation point par point à la vitesse de la machine, pas à pas, saut de couleur en couleur,
 *  début et fin, coupes, sauts, piqûres d'aiguille, cadres de broderie et caractéristiques complètes. */

type Seg = { x0: number; y0: number; x1: number; y1: number; ci: number; saut: boolean; idx: number };
type Bloc = { ci: number; debut: number; fin: number; points: number };

const SPM = 800; // points par minute d'une machine courante
const VITESSES = [
  { v: 1, label: "Réelle" }, { v: 10, label: "×10" }, { v: 50, label: "×50" }, { v: 200, label: "×200" }, { v: 1000, label: "×1000" },
] as const;
const CADRES = [
  { k: "aucun", label: "Aucun", w: 0, h: 0 }, { k: "10x10", label: "10 × 10", w: 100, h: 100 }, { k: "13x18", label: "13 × 18", w: 130, h: 180 },
  { k: "14x20", label: "14 × 20", w: 140, h: 200 }, { k: "20x20", label: "20 × 20", w: 200, h: 200 }, { k: "20x30", label: "20 × 30", w: 200, h: 300 },
  { k: "30x30", label: "30 × 30", w: 300, h: 300 }, { k: "36x20", label: "36 × 20", w: 360, h: 200 }, { k: "40x30", label: "40 × 30", w: 400, h: 300 },
] as const;
const FONDS = { sombre: "#0f1424", tissu: "#f3f2ee" } as const;

function analyser(p: Pattern) {
  const segs: Seg[] = [], blocs: Bloc[] = [], coupes: { x: number; y: number; idx: number }[] = [], changements: { x: number; y: number; idx: number }[] = [];
  let ci = 0, prev: [number, number] | null = null, enSaut = false, debut: [number, number] | null = null, fin: [number, number] | null = null;
  let bloc: Bloc = { ci: 0, debut: 0, fin: 0, points: 0 };
  p.stitches.forEach(([x, y, c], idx) => {
    if (c === COLOR_CHANGE) {
      if (bloc.points) { bloc.fin = idx; blocs.push(bloc); }
      ci++; bloc = { ci, debut: idx + 1, fin: idx + 1, points: 0 };
      changements.push({ x, y, idx }); enSaut = true; if (prev) prev = [x, y]; return;
    }
    if (c === TRIM) { coupes.push({ x: prev?.[0] ?? x, y: prev?.[1] ?? y, idx }); enSaut = true; if (!prev) prev = [x, y]; return; }
    if (c === JUMP) { enSaut = true; if (!prev) prev = [x, y]; return; }
    if (c !== STITCH) return;
    if (prev) segs.push({ x0: prev[0], y0: prev[1], x1: x, y1: y, ci, saut: enSaut, idx });
    bloc.points++;
    if (!debut) debut = [x, y];
    fin = [x, y];
    prev = [x, y]; enSaut = false;
  });
  if (bloc.points) { bloc.fin = p.stitches.length; blocs.push(bloc); }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of segs) { x0 = Math.min(x0, s.x0, s.x1); y0 = Math.min(y0, s.y0, s.y1); x1 = Math.max(x1, s.x0, s.x1); y1 = Math.max(y1, s.y0, s.y1); }
  return { segs, blocs, coupes, changements, debut, fin, bornes: { x0, y0, x1, y1 } };
}

/** nombre de segments dont la piqûre d'arrivée est avant le curseur */
function compte(segs: Seg[], k: number) {
  let a = 0, b = segs.length;
  while (a < b) { const m = (a + b) >> 1; if (segs[m]!.idx < k) a = m + 1; else b = m; }
  return a;
}

const CMD: Record<number, string> = { [STITCH]: "Point", [JUMP]: "Saut (déplacement)", [TRIM]: "Coupe du fil", [COLOR_CHANGE]: "Changement de fil" };

export function Visionneuse({ pattern, onCouleur, hauteur = "h-[62vh]", tissu, titre }: { pattern: Pattern; onCouleur?: (index: number, hex: string) => void; hauteur?: string; tissu?: string; titre?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const boite = useRef<HTMLDivElement>(null);
  const racine = useRef<HTMLDivElement>(null);
  const A = useMemo(() => analyser(pattern), [pattern]);
  const diag = useMemo(() => diagnostiquer(pattern), [pattern]);
  const N = pattern.stitches.length;
  const [fond, setFond] = useState<keyof typeof FONDS>(() => {
    const ls = (pattern.threads ?? []).map((h) => { const v = parseInt(String(h).replace("#", ""), 16); return Number.isFinite(v) ? 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) : 128; });
    return ls.length && ls.reduce((a, b) => a + b, 0) / ls.length < 90 ? "tissu" : "sombre";
  });
  const [grille, setGrille] = useState(false);
  const [voirSauts, setVoirSauts] = useState(false);
  const [voirCoupes, setVoirCoupes] = useState(false);
  const [voirPiqures, setVoirPiqures] = useState(false);
  const [voirReperes, setVoirReperes] = useState(true);
  const [rendu, setRendu] = useState<"reel" | "fil">("reel");
  const [cadre, setCadre] = useState<(typeof CADRES)[number]["k"]>("aucun");
  const [rot, setRot] = useState(0);
  const [k, setK] = useState(N); // curseur : nombre de commandes exécutées
  const [lecture, setLecture] = useState(false);
  const [vitesse, setVitesse] = useState<number>(50);
  const [vue, setVue] = useState({ zoom: 1, dx: 0, dy: 0 });
  const [solo, setSolo] = useState<number | null>(null);
  const [plein, setPlein] = useState(false);

  useEffect(() => { setK(pattern.stitches.length); setLecture(false); }, [pattern]);

  // lecture : vitesse réelle = 800 points/min, multipliée par le facteur choisi
  useEffect(() => {
    if (!lecture) return;
    let raf = 0, t0 = performance.now(), reste = 0;
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - t0) / 1000); t0 = t;
      reste += (SPM / 60) * vitesse * dt;
      const pas = Math.floor(reste); reste -= pas;
      if (pas) setK((x) => { const n = Math.min(N, x + pas); if (n >= N) setLecture(false); return n; });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lecture, vitesse, N]);

  // dessin
  useEffect(() => {
    const c = cv.current, b = boite.current;
    if (!c || !b || !A.segs.length) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = b.clientWidth, H = b.clientHeight;
    if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; c.style.width = `${W}px`; c.style.height = `${H}px`; }
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = FONDS[fond]; g.fillRect(0, 0, W, H);
    const { x0, y0, x1, y1 } = A.bornes;
    const cad = CADRES.find((x) => x.k === cadre)!;
    const bw = Math.max(x1 - x0, cad.w * 10), bh = Math.max(y1 - y0, cad.h * 10), tourne = rot % 180 !== 0;
    const ew = tourne ? bh : bw, eh = tourne ? bw : bh;
    const sc = Math.min((W - 40) / ew, (H - 40) / eh) * vue.zoom;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    g.save();
    g.translate(W / 2 + vue.dx, H / 2 + vue.dy);
    g.rotate((rot * Math.PI) / 180);
    g.scale(sc, sc);
    g.translate(-cx, -cy);
    const clair = fond === "sombre";
    if (grille) {
      g.strokeStyle = clair ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.10)"; g.lineWidth = 1 / sc; g.beginPath();
      for (let x = Math.floor((cx - bw) / 100) * 100; x <= cx + bw; x += 100) { g.moveTo(x, cy - bh); g.lineTo(x, cy + bh); }
      for (let y = Math.floor((cy - bh) / 100) * 100; y <= cy + bh; y += 100) { g.moveTo(cx - bw, y); g.lineTo(cx + bw, y); }
      g.stroke();
    }
    if (cad.w) {
      const ok = x1 - x0 <= cad.w * 10 && y1 - y0 <= cad.h * 10;
      g.strokeStyle = ok ? "rgba(52,211,153,0.9)" : "rgba(251,113,133,0.95)"; g.lineWidth = 2.5 / sc; g.setLineDash([10 / sc, 6 / sc]);
      const r = 40;
      g.beginPath(); g.roundRect(cx - cad.w * 5, cy - cad.h * 5, cad.w * 10, cad.h * 10, r); g.stroke(); g.setLineDash([]);
    }
    const n = compte(A.segs, k);
    const ep = rendu === "reel" ? Math.max(3.2, 1.1 / sc) : 1.2 / sc;
    g.lineCap = "round"; g.lineJoin = "round";
    const passes: [number, number][] = rendu === "reel" ? [[0.6, ep + 1.2 / sc], [1, ep]] : [[1, ep]];
    for (const [ombre, w] of passes) {
      let i = 0;
      while (i < n) {
        const ci = A.segs[i]!.ci;
        let j = i;
        while (j < n && A.segs[j]!.ci === ci) j++;
        const hex = pattern.threads[ci] ?? "#888888";
        g.strokeStyle = ombre < 1 ? assombrir(hex, ombre) : hex;
        g.globalAlpha = solo !== null && solo !== ci ? 0.1 : 1;
        g.lineWidth = w; g.beginPath();
        for (let q = i; q < j; q++) { const s = A.segs[q]!; if (s.saut) continue; g.moveTo(s.x0, s.y0); g.lineTo(s.x1, s.y1); }
        g.stroke();
        i = j;
      }
    }
    g.globalAlpha = 1;
    if (voirPiqures && sc > 0.6) {
      g.fillStyle = clair ? "rgba(255,255,255,0.75)" : "rgba(0,0,0,0.7)";
      const rr = Math.max(0.6, 1.6 / sc);
      for (let q = 0; q < n; q++) { const s = A.segs[q]!; g.fillRect(s.x1 - rr, s.y1 - rr, rr * 2, rr * 2); }
    }
    if (voirSauts) {
      g.strokeStyle = "rgba(255,80,80,0.8)"; g.lineWidth = 1.2 / sc; g.setLineDash([4 / sc, 3 / sc]); g.beginPath();
      for (let q = 0; q < n; q++) { const s = A.segs[q]!; if (s.saut) { g.moveTo(s.x0, s.y0); g.lineTo(s.x1, s.y1); } }
      g.stroke(); g.setLineDash([]);
    }
    if (voirCoupes) {
      g.font = `${14 / sc}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      for (const t of A.coupes) if (t.idx < k) { g.fillStyle = "#fb7185"; g.beginPath(); g.arc(t.x, t.y, 5 / sc, 0, Math.PI * 2); g.fill(); }
    }
    if (voirReperes && A.debut && A.fin) {
      repere(g, A.debut[0], A.debut[1], "#22c55e", "Début", sc);
      if (k >= N) repere(g, A.fin[0], A.fin[1], "#ef4444", "Fin", sc);
    }
    if (k < N && n > 0) {
      const s = A.segs[n - 1]!;
      g.strokeStyle = "#ff7a2e"; g.lineWidth = 2 / sc; g.beginPath(); g.arc(s.x1, s.y1, 9 / sc, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#ff7a2e"; g.beginPath(); g.arc(s.x1, s.y1, 3.5 / sc, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }, [A, fond, grille, voirSauts, voirCoupes, voirPiqures, voirReperes, rendu, cadre, rot, k, N, vue, pattern.threads, solo, plein]);

  useEffect(() => {
    const b = boite.current; if (!b) return;
    const ro = new ResizeObserver(() => setVue((v) => ({ ...v }))); ro.observe(b);
    return () => ro.disconnect();
  }, []);

  // plein écran
  useEffect(() => {
    const f = () => setPlein(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const basculerPlein = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void racine.current?.requestFullscreen?.().catch(() => setPlein((p) => !p)); };

  // gestes : glisser, pincer, molette
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const onDown = (e: React.PointerEvent) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const onMove = (e: React.PointerEvent) => {
    const p = pointeurs.current, old = p.get(e.pointerId); if (!old) return;
    p.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p.size === 2) {
      const [a, b] = [...p.values()]; const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinch.current) setVue((v) => ({ ...v, zoom: clamp(v.zoom * (d / pinch.current!), 0.5, 40) }));
      pinch.current = d;
    } else setVue((v) => ({ ...v, dx: v.dx + e.clientX - old.x, dy: v.dy + e.clientY - old.y }));
  };
  const onUp = (e: React.PointerEvent) => { pointeurs.current.delete(e.pointerId); pinch.current = null; };
  const zoomer = (f: number) => setVue((v) => ({ zoom: clamp(v.zoom * f, 0.5, 40), dx: v.dx * f, dy: v.dy * f }));

  // navigation
  const aller = (x: number) => { setLecture(false); setK(clamp(Math.round(x), 0, N)); };
  const blocCourant = A.blocs.findIndex((b) => k >= b.debut && k <= b.fin) ;
  const blocIdx = blocCourant >= 0 ? blocCourant : k >= N ? A.blocs.length - 1 : 0;
  const blocPrec = () => { const b = A.blocs[blocIdx]; aller(b && k > b.debut + 1 ? b.debut : (A.blocs[blocIdx - 1]?.debut ?? 0)); };
  const blocSuiv = () => aller(A.blocs[blocIdx + 1]?.debut ?? N);
  const maintien = useRef<number | null>(null);
  const pas = (d: number) => {
    aller(k + d);
    let vitesseRep = 1;
    const rep = () => { setK((x) => clamp(x + d * vitesseRep, 0, N)); vitesseRep = Math.min(50, vitesseRep + 1); maintien.current = window.setTimeout(rep, 60); };
    maintien.current = window.setTimeout(rep, 350);
  };
  const stop = () => { if (maintien.current) window.clearTimeout(maintien.current); maintien.current = null; };
  useEffect(() => stop, []);
  const lancer = () => { if (k >= N) setK(0); setLecture(!lecture); };

  // état au curseur
  const courant = k > 0 ? pattern.stitches[Math.min(k, N) - 1] : undefined;
  const precedentPt = k > 1 ? pattern.stitches[Math.min(k, N) - 2] : undefined;
  const longueur = courant && precedentPt && courant[2] === STITCH ? Math.hypot(courant[0] - precedentPt[0], courant[1] - precedentPt[1]) / 10 : 0;
  const ptsFaits = useMemo(() => { let s = 0; for (const b of A.blocs) { if (k >= b.fin) s += b.points; else if (k > b.debut) s += Math.round(b.points * ((k - b.debut) / Math.max(1, b.fin - b.debut))); } return s; }, [A.blocs, k]);
  const minutes = (diag.dureeMin * k) / Math.max(1, N);
  const blocAct = A.blocs[blocIdx];

  return (
    <div ref={racine} className={`space-y-3 ${plein ? "fixed inset-0 z-[100] overflow-auto bg-background p-3" : ""}`}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tuile label="Points" valeur={diag.points.toLocaleString("fr-FR")} />
        <Tuile label="Taille" valeur={`${(diag.largeurMm / 10).toFixed(1)} × ${(diag.hauteurMm / 10).toFixed(1)} cm`} />
        <Tuile label="Durée machine" valeur={`≈ ${diag.dureeMin} min`} />
        <Tuile label="Sécurité machine" valeur={`${diag.note} / 100`} ton={diag.note >= 85 ? "ok" : diag.note >= 65 ? "attention" : "probleme"} />
      </div>

      <div ref={boite} className={`relative touch-none overflow-hidden rounded-3xl border border-white/10 ${plein ? "h-[68vh]" : hauteur}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onWheel={(e) => zoomer(e.deltaY < 0 ? 1.15 : 1 / 1.15)}>
        <canvas ref={cv} className="block" />
        <div className="pointer-events-none absolute left-3 top-3 max-w-[70%] space-y-1 rounded-2xl bg-black/60 px-3 py-2 text-[11px] leading-tight text-white backdrop-blur">
          <p className="font-semibold">{ptsFaits.toLocaleString("fr-FR")} / {diag.points.toLocaleString("fr-FR")} points</p>
          {blocAct && (
            <p className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full ring-1 ring-white/40" style={{ background: pattern.threads[blocAct.ci] }} />
              Fil {blocIdx + 1} / {A.blocs.length}
            </p>
          )}
          {k < N && courant && <p className="text-white/80">{CMD[courant[2]] ?? "Fin"}{longueur ? ` · ${longueur.toFixed(1)} mm` : ""}</p>}
          {k < N && <p className="text-white/70">≈ {Math.floor(minutes)} min {String(Math.round((minutes % 1) * 60)).padStart(2, "0")} s sur {diag.dureeMin} min</p>}
        </div>
        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <BoutonRond onClick={() => zoomer(1.4)} label="Zoomer"><ZoomIn className="h-4 w-4" /></BoutonRond>
          <BoutonRond onClick={() => zoomer(1 / 1.4)} label="Dézoomer"><ZoomOut className="h-4 w-4" /></BoutonRond>
          <BoutonRond onClick={() => setVue({ zoom: 1, dx: 0, dy: 0 })} label="Recentrer"><Maximize className="h-4 w-4" /></BoutonRond>
          <BoutonRond onClick={basculerPlein} label="Plein écran"><Expand className="h-4 w-4" /></BoutonRond>
        </div>
      </div>

      {/* commandes de simulation */}
      <div className="card-atelier space-y-3 p-3">
        <Frise blocs={A.blocs} threads={pattern.threads} N={N} k={k} onAller={aller} />
        <input type="range" min={0} max={N} value={k} onChange={(e) => aller(Number(e.target.value))} className="w-full accent-[var(--gold)]" aria-label="Avancement de la broderie" />
        <div className="flex items-center justify-between gap-1">
          <BoutonNav onClick={() => aller(0)} label="Début"><ChevronFirst className="h-5 w-5" /></BoutonNav>
          <BoutonNav onClick={blocPrec} label="Fil précédent"><SkipBack className="h-5 w-5" /></BoutonNav>
          <BoutonNav onPointerDown={() => pas(-1)} onPointerUp={stop} onPointerLeave={stop} label="Point précédent"><ChevronLeft className="h-5 w-5" /></BoutonNav>
          <button onClick={lancer} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_-8px_var(--gold)]" aria-label={lecture ? "Pause" : "Lecture"}>
            {lecture ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          <BoutonNav onPointerDown={() => pas(1)} onPointerUp={stop} onPointerLeave={stop} label="Point suivant"><ChevronRight className="h-5 w-5" /></BoutonNav>
          <BoutonNav onClick={blocSuiv} label="Fil suivant"><SkipForward className="h-5 w-5" /></BoutonNav>
          <BoutonNav onClick={() => aller(N)} label="Fin"><ChevronLast className="h-5 w-5" /></BoutonNav>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-xs text-muted-foreground">Vitesse</span>
          {VITESSES.map((x) => (
            <button key={x.v} onClick={() => setVitesse(x.v)} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${vitesse === x.v ? "bg-primary text-primary-foreground" : "bg-white/5 text-muted-foreground"}`}>{x.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
          <Outil actif={fond === "tissu"} onClick={() => setFond(fond === "sombre" ? "tissu" : "sombre")} icon={fond === "sombre" ? Moon : Sun} label="Fond" />
          <Outil actif={rendu === "fil"} onClick={() => setRendu(rendu === "reel" ? "fil" : "reel")} icon={Spline} label={rendu === "reel" ? "Réaliste" : "Fil fin"} />
          <Outil actif={voirReperes} onClick={() => setVoirReperes(!voirReperes)} icon={Flag} label="Début/fin" />
          <Outil actif={voirPiqures} onClick={() => setVoirPiqures(!voirPiqures)} icon={Crosshair} label="Piqûres" />
          <Outil actif={voirSauts} onClick={() => setVoirSauts(!voirSauts)} icon={RouteIcon} label="Sauts" />
          <Outil actif={voirCoupes} onClick={() => setVoirCoupes(!voirCoupes)} icon={Scissors} label="Coupes" />
          <Outil actif={grille} onClick={() => setGrille(!grille)} icon={Grid3x3} label="Grille 1 cm" />
          <Outil onClick={() => setRot((rot + 90) % 360)} icon={RotateCw} label="Tourner" />
        </div>
        <div className="flex items-center gap-2">
          <Frame className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Cadre</span>
          <select value={cadre} onChange={(e) => setCadre(e.target.value as typeof cadre)} className="flex-1 rounded-lg border border-white/10 bg-transparent px-2 py-1.5 text-xs" aria-label="Cadre de broderie">
            {CADRES.map((c) => <option key={c.k} value={c.k} className="bg-card">{c.k === "aucun" ? "Aucun cadre" : `${c.label} cm`}</option>)}
          </select>
          {cadre !== "aucun" && (() => { const c = CADRES.find((x) => x.k === cadre)!; const ok = diag.largeurMm <= c.w && diag.hauteurMm <= c.h; return <span className={`text-xs font-semibold ${ok ? "text-emerald-300" : "text-rose-300"}`}>{ok ? "Rentre" : "Trop grand"}</span>; })()}
          <button onClick={() => { aller(N); setSolo(null); setVue({ zoom: 1, dx: 0, dy: 0 }); setRot(0); }} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted-foreground hover:bg-white/5"><ScanSearch className="h-4 w-4" />Réinitialiser</button>
        </div>
      </div>

      <Fiche diag={diag} blocs={A.blocs} threads={pattern.threads} solo={solo} setSolo={setSolo} onCouleur={onCouleur} onAller={aller} />
      <FicheProduction pattern={pattern} diag={diag} tissu={tissu} titre={titre} />
    </div>
  );
}

/** frise des couleurs : chaque fil occupe la place de ses points, on touche pour y aller */
function Frise({ blocs, threads, N, k, onAller }: { blocs: Bloc[]; threads: string[]; N: number; k: number; onAller: (x: number) => void }) {
  return (
    <div className="relative h-4 w-full overflow-hidden rounded-full bg-white/5">
      {blocs.map((b, i) => (
        <button key={i} onClick={() => onAller(b.debut)} title={`Fil ${i + 1}`} aria-label={`Aller au fil ${i + 1}`}
          className="absolute top-0 h-full border-r border-black/40" style={{ left: `${(b.debut / N) * 100}%`, width: `${((b.fin - b.debut) / N) * 100}%`, background: threads[b.ci] }} />
      ))}
      <span className="pointer-events-none absolute top-0 h-full w-0.5 bg-white shadow" style={{ left: `${(k / N) * 100}%` }} />
    </div>
  );
}

function Fiche({ diag, blocs, threads, solo, setSolo, onCouleur, onAller }: { diag: Diagnostic; blocs: Bloc[]; threads: string[]; solo: number | null; setSolo: (n: number | null) => void; onCouleur?: ((i: number, hex: string) => void) | undefined; onAller: (x: number) => void }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="card-atelier p-4">
        <p className="font-display text-base font-semibold">Ordre des fils</p>
        <p className="mb-2 text-xs text-muted-foreground">Touchez un fil pour le voir seul, ou ▶ pour simuler à partir de ce fil.{onCouleur ? " Touchez la pastille pour changer sa couleur." : ""}</p>
        <ol className="space-y-1.5">
          {diag.couleurs.map((c, n) => (
            <li key={c.index} className={`flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm transition ${solo === c.index ? "bg-white/8" : ""}`}>
              <span className="w-5 text-right text-xs font-bold text-muted-foreground">{n + 1}</span>
              <label className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded-full ring-2 ring-white/15" style={{ background: threads[c.index] }}>
                {onCouleur && <input type="color" value={threads[c.index]} onChange={(e) => onCouleur(c.index, e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />}
              </label>
              <button onClick={() => setSolo(solo === c.index ? null : c.index)} className="flex flex-1 items-center justify-between text-left">
                <span className="font-mono text-xs uppercase text-muted-foreground">{threads[c.index]}</span>
                <span className="font-semibold">{c.points.toLocaleString("fr-FR")} pts <span className="text-xs font-normal text-muted-foreground">· {c.longueurFilM} m</span></span>
              </button>
              {blocs[n] && <button onClick={() => onAller(blocs[n]!.debut)} aria-label={`Simuler à partir du fil ${n + 1}`} className="grid h-7 w-7 place-items-center rounded-full bg-white/5 text-primary"><Play className="h-3.5 w-3.5" /></button>}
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
            ["Couleurs", diag.couleurs.length], ["Changements de fil", diag.changementsCouleur], ["Coupes de fil", diag.coupes], ["Sauts", diag.sauts],
            ["Fil du dessus", `≈ ${diag.filM} m`], ["Point le plus long", `${diag.pointMaxMm} mm`], ["Point moyen", `${diag.pointMoyenMm} mm`],
            ["Densité", `${diag.densite} pts/cm²`], ["Surface brodée", `≈ ${diag.surfaceCm2} cm²`], ["Vitesse de calcul", `${SPM} pts/min`],
          ] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-white/5 py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{typeof v === "number" ? v.toLocaleString("fr-FR") : v}</dd></div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function repere(g: CanvasRenderingContext2D, x: number, y: number, couleur: string, texte: string, sc: number) {
  g.fillStyle = couleur; g.strokeStyle = "#fff"; g.lineWidth = 2 / sc;
  g.beginPath(); g.arc(x, y, 8 / sc, 0, Math.PI * 2); g.fill(); g.stroke();
  g.font = `bold ${12 / sc}px sans-serif`; g.textAlign = "left"; g.textBaseline = "middle";
  const w = g.measureText(texte).width;
  g.fillStyle = "rgba(0,0,0,0.65)"; g.fillRect(x + 11 / sc, y - 9 / sc, w + 10 / sc, 18 / sc);
  g.fillStyle = "#fff"; g.fillText(texte, x + 16 / sc, y);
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
function BoutonNav({ label, children, ...p }: { label: string; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} aria-label={label} title={label} className="grid h-10 w-10 place-items-center rounded-full bg-white/5 text-foreground transition active:scale-95 select-none">{children}</button>;
}
function BoutonRond({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return <button onClick={onClick} onPointerDown={(e) => e.stopPropagation()} aria-label={label} className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white backdrop-blur">{children}</button>;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function assombrir(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${((n >> 16) & 255) * f | 0},${((n >> 8) & 255) * f | 0},${(n & 255) * f | 0})`;
}
