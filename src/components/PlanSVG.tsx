import { useMemo } from "react";
import { circle, ellipse, arcPts, type Pt } from "@/lib/broderie/geom";
import { planBounds, type Plan } from "@/lib/broderie/plan";

/** Dessine un plan de broderie en SVG, avec effet « fil qui se coud » puis remplissage. */
export function PlanSVG({ plan, className = "", animate = true, delay = 0 }: { plan: Plan; className?: string; animate?: boolean; delay?: number }) {
  const { vb, items } = useMemo(() => {
    const [x0, y0, x1, y1] = planBounds(plan);
    const m = Math.max(x1 - x0, y1 - y0) * 0.06;
    const d = (pts: Pt[], close: boolean) => "M" + pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("L") + (close ? "Z" : "");
    const len = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) : 0), 0);
    const items = plan.elements.filter((el) => el.type !== "text").map((el) => {
      let pts: Pt[]; let fill = false; let w = 1.2;
      if (el.type === "circle") { pts = circle(el.cx, el.cy, el.r, 96); fill = (el.style ?? "fill") === "fill"; }
      else if (el.type === "ellipse") { pts = ellipse(el.cx, el.cy, el.rx, el.ry, el.angle ?? 0); fill = (el.style ?? "fill") === "fill"; }
      else if (el.type === "polygon") { pts = el.points; fill = (el.style ?? "fill") === "fill"; }
      else if (el.type === "arc") { pts = arcPts(el.cx, el.cy, el.r, el.start, el.end, 1); w = el.width ?? 1.2; }
      else if (el.type === "polyline" || el.type === "cross") { pts = el.points; w = el.type === "polyline" ? el.width ?? 1.2 : 1.6; }
      else { pts = []; }
      const closed = fill;
      return { d: d(pts, closed), fill, color: el.color, w, len: Math.ceil(len(closed ? [...pts, pts[0]!] : pts)) + 2, dash: el.type === "cross" };
    });
    return { vb: `${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`, items };
  }, [plan]);
  const n = items.length;
  return (
    <svg viewBox={vb} className={className} role="img" aria-label="Motif brodé">
      <defs>
        <filter id="fil" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" result="n" />
          <feColorMatrix in="n" type="saturate" values="0" result="g" />
          <feComponentTransfer in="g" result="g2"><feFuncA type="linear" slope="0.22" /></feComponentTransfer>
          <feComposite in="g2" in2="SourceGraphic" operator="in" result="t" />
          <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="t" /></feMerge>
        </filter>
      </defs>
      {items.map((it, i) => {
        const t = delay + (i / Math.max(1, n)) * 1.6;
        return (
          <g key={i}>
            {it.fill && <path d={it.d} fill={it.color} filter="url(#fil)" className={animate ? "remplissage" : ""} style={animate ? { animationDelay: `${t + 0.9}s` } : undefined} />}
            <path d={it.d} fill="none" stroke={it.fill ? "#e9c579" : it.color} strokeWidth={it.fill ? 0.7 : it.w} strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray={it.dash ? "1.2 1" : undefined}
              className={animate && !it.dash ? "trace-couture" : ""}
              style={animate && !it.dash ? ({ ["--len" as string]: it.len, animationDelay: `${t}s` } as React.CSSProperties) : undefined} />
          </g>
        );
      })}
    </svg>
  );
}

/** Motif décoratif de l'accueil (ne fait pas partie du catalogue). */
export const MOTIF_ACCUEIL: Plan = (() => {
  const cx = 100, cy = 100, els: Plan["elements"] = [];
  const rot = (p: Pt, a: number): Pt => { const t = (a * Math.PI) / 180; const x = p[0] - cx, y = p[1] - cy; return [cx + x * Math.cos(t) - y * Math.sin(t), cy + x * Math.sin(t) + y * Math.cos(t)]; };
  els.push({ type: "circle", cx, cy, r: 62, color: "#1f2a5c", style: "fill" });
  els.push({ type: "arc", cx, cy, r: 72, start: 0, end: 359, color: "#d6a13a", width: 1.4 });
  for (let k = 0; k < 8; k++) {
    const a = k * 45;
    els.push({ type: "polygon", points: [rot([cx - 9, cy - 40], a), rot([cx, cy - 86], a), rot([cx + 9, cy - 40], a), rot([cx, cy - 30], a)], color: k % 2 ? "#ecc77a" : "#d6a13a", style: "fill" });
  }
  els.push({ type: "circle", cx, cy, r: 26, color: "#7a1f2b", style: "fill" });
  els.push({ type: "polygon", points: [[cx, cy - 18], [cx + 18, cy], [cx, cy + 18], [cx - 18, cy]], color: "#d6a13a", style: "fill" });
  els.push({ type: "polygon", points: [[cx, cy - 7], [cx + 7, cy], [cx, cy + 7], [cx - 7, cy]], color: "#1f2a5c", style: "fill" });
  for (let k = 0; k < 8; k++) els.push({ type: "circle", ...(([x, y]) => ({ cx: x, cy: y }))(rot([cx, cy - 52], 22.5 + k * 45)), r: 3.2, color: "#ecc77a", style: "fill" });
  return { fabric: "#141a33", elements: els };
})();
