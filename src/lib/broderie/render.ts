/** Rendu (navigateur) : simulation de la broderie point par point, quadrillage et superposition pour l'IA. */
import { type Pattern, STITCH, COLOR_CHANGE } from "./design";
import { type Plan, planBounds, lisser } from "./plan";
import { circle, ellipse, arcPts, type Pt } from "./geom";

function hexRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
const rgb = (c: number[]) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join(",")})`;

/** Dessine la simulation : chaque point = un brin de fil avec ombre et reflet. */
export function renderPattern(p: Pattern, ppm = 5, margin = 6): HTMLCanvasElement {
  const st = p.stitches.filter((s) => s[2] === STITCH);
  const xs = st.map((s) => s[0]), ys = st.map((s) => s[1]);
  const minx = Math.min(...xs), miny = Math.min(...ys), maxx = Math.max(...xs), maxy = Math.max(...ys);
  const sc = ppm / 10, off = margin * ppm;
  const cv = document.createElement("canvas");
  cv.width = Math.ceil((maxx - minx) * sc + 2 * off);
  cv.height = Math.ceil((maxy - miny) * sc + 2 * off);
  const g = cv.getContext("2d")!;
  g.fillStyle = p.fabric; g.fillRect(0, 0, cv.width, cv.height);
  g.lineCap = "round";
  const tw = Math.max(1, 0.42 * ppm);
  let ci = 0, prev: [number, number] | null = null;
  const segs: [number, number, number, number, number][] = [];
  for (const [x, y, c] of p.stitches) {
    if (c === COLOR_CHANGE) { ci++; prev = null; continue; }
    if (c !== STITCH) { prev = null; continue; }
    const X = (x - minx) * sc + off, Y = (y - miny) * sc + off;
    if (prev) segs.push([prev[0], prev[1], X, Y, ci]);
    prev = [X, Y];
  }
  // 3 passes par bloc de couleur : ombre, fil, reflet
  let i = 0;
  while (i < segs.length) {
    const c = segs[i]![4];
    let j = i;
    while (j < segs.length && segs[j]![4] === c) j++;
    const col = hexRgb(p.threads[c] ?? "#000000");
    const passes: [string, number, boolean][] = [
      [rgb(col.map((v) => v * 0.62)), tw + 2, false],
      [rgb(col), tw, false],
      [rgb(col.map((v) => v * 1.12 + 12)), Math.max(1, tw / 3), true],
    ];
    for (const [style, w, half] of passes) {
      g.strokeStyle = style; g.lineWidth = w; g.beginPath();
      for (let k = i; k < j; k++) {
        const [x0, y0, x1, y1] = segs[k]!;
        g.moveTo(x0, y0);
        g.lineTo(half ? x0 * 0.6 + x1 * 0.4 : x1, half ? y0 * 0.6 + y1 * 0.4 : y1);
      }
      g.stroke();
    }
    i = j;
  }
  return cv;
}

export async function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Image réduite (≤ maxSide) dans un canvas. */
export function toCanvas(img: CanvasImageSource & { width: number; height: number }, maxSide = 1000): HTMLCanvasElement {
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
  cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}

/** Copie + quadrillage gradué en pixels (aide l'IA à mesurer). */
export function gridded(src: HTMLCanvasElement): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = src.width; cv.height = src.height;
  const g = cv.getContext("2d")!;
  g.drawImage(src, 0, 0);
  const step = Math.max(src.width, src.height) <= 600 ? 25 : 50;
  g.font = "11px sans-serif";
  for (let x = 0; x < cv.width; x += step) {
    const major = x % (step * 4) === 0;
    g.strokeStyle = major ? "rgba(255,0,255,0.45)" : "rgba(255,0,255,0.18)";
    g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, cv.height); g.stroke();
    if (major) { g.fillStyle = "#ff0000"; g.fillText(String(x), x + 2, 11); }
  }
  for (let y = 0; y < cv.height; y += step) {
    const major = y % (step * 4) === 0;
    g.strokeStyle = major ? "rgba(255,0,255,0.45)" : "rgba(255,0,255,0.18)";
    g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(cv.width, y + 0.5); g.stroke();
    if (major) { g.fillStyle = "#ff0000"; g.fillText(String(y), 2, y + 12); }
  }
  return cv;
}

/** Zoom sur une zone de la photo, quadrillage gradué en coordonnées de la photo entière
 *  (l'IA mesure les détails fins comme lors d'une numérisation manuelle). */
export function zoomGradue(src: HTMLCanvasElement, x0: number, y0: number, x1: number, y1: number, cible = 1100): HTMLCanvasElement {
  const w = x1 - x0, h = y1 - y0;
  const s = cible / Math.max(w, h);
  const cv = document.createElement("canvas");
  cv.width = Math.round(w * s); cv.height = Math.round(h * s);
  const g = cv.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, x0, y0, w, h, 0, 0, cv.width, cv.height);
  const step = Math.max(w, h) > 400 ? 20 : 10;
  g.font = "bold 12px sans-serif";
  for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) {
    const X = (x - x0) * s + 0.5, major = x % (step * 5) === 0;
    g.strokeStyle = major ? "rgba(255,0,255,0.5)" : "rgba(0,200,255,0.28)";
    g.beginPath(); g.moveTo(X, 0); g.lineTo(X, cv.height); g.stroke();
    if (major) { g.fillStyle = "#ff0000"; g.fillText(String(x), X + 2, 12); }
  }
  for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) {
    const Y = (y - y0) * s + 0.5, major = y % (step * 5) === 0;
    g.strokeStyle = major ? "rgba(255,0,255,0.5)" : "rgba(0,200,255,0.28)";
    g.beginPath(); g.moveTo(0, Y); g.lineTo(cv.width, Y); g.stroke();
    if (major) { g.fillStyle = "#ff0000"; g.fillText(String(y), 2, Y + 13); }
  }
  return cv;
}

/** Le plan de l'IA dessiné par-dessus la photo (magenta = surfaces, vert = traits). */
export function overlay(src: HTMLCanvasElement, plan: Plan): HTMLCanvasElement {
  const cv = gridded(src);
  const g = cv.getContext("2d")!;
  g.lineWidth = 2;
  const draw = (pts: Pt[], close: boolean, color: string) => {
    if (pts.length < 2) return;
    g.strokeStyle = color; g.beginPath(); g.moveTo(pts[0]![0], pts[0]![1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    if (close) g.closePath();
    g.stroke();
  };
  for (const el of plan.elements) {
    if (el.type === "circle") draw(circle(el.cx, el.cy, el.r, 90), true, "#ff00ff");
    else if (el.type === "ellipse") draw(ellipse(el.cx, el.cy, el.rx, el.ry, el.angle ?? 0), true, "#ff00ff");
    else if (el.type === "polygon") draw(el.smooth ? lisser(el.points, true) : el.points, true, "#ff00ff");
    else if (el.type === "arc") draw(arcPts(el.cx, el.cy, el.r, el.start, el.end, 2), false, "#00d000");
    else if (el.type === "text") {
      const [x0, y0, x1, y1] = el.box;
      g.strokeStyle = "#00b4ff"; g.setLineDash([6, 4]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
      g.fillStyle = "#00b4ff"; g.font = "bold 13px sans-serif"; g.fillText(`texte « ${el.text} » (${el.font ?? "romaine"})`, x0, Math.max(12, y0 - 4));
    } else draw(el.type === "polyline" && el.smooth ? lisser(el.points, false) : el.points, false, "#00d000");
  }
  return cv;
}

export function jpegBase64(cv: HTMLCanvasElement, q = 0.85): string {
  return cv.toDataURL("image/jpeg", q).split(",")[1]!;
}

export { planBounds };
