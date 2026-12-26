import { describe, expect, it } from "vitest";
import { calquerUniversel, contours } from "./calque-universel";

function image(w: number, h: number, peindre: (x: number, y: number) => [number, number, number] | null) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = peindre(x, y) ?? [16, 16, 16]; const k = (y * w + x) * 4; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = 255; }
  return px;
}

describe("calque universel", () => {
  it("contour d'un carré troué : extérieur et trou", () => {
    const w = 10, h = 10, m = new Uint8Array(w * h);
    for (let y = 2; y < 8; y++) for (let x = 2; x < 8; x++) m[y * w + x] = 1;
    m[5 * w + 5] = 0;
    const r = contours(m, w, h, 0.7);
    expect(r).toHaveLength(1);
    expect(r[0]!.ext).toHaveLength(4);
    expect(r[0]!.trous).toHaveLength(1);
  });
  it("grand disque = remplissage, trait fin = satin, deux fils distincts", () => {
    const px = image(200, 120, (x, y) => {
      if (Math.hypot(x - 60, y - 60) < 35) return [220, 150, 70];
      if (x > 130 && x < 190 && Math.abs(y - 60) <= 2) return [235, 235, 230];
      return null;
    });
    const r = calquerUniversel(px, 200, 120, { mmParPx: 0.4 })!;
    expect(r.palette).toHaveLength(2);
    expect(r.elements.tatami).toBeGreaterThanOrEqual(1);
    expect(r.elements.satin + r.elements.droit).toBeGreaterThanOrEqual(1);
  });
  it("le liseré du bord de la photo n'est pas de la broderie", () => {
    const px = image(120, 120, (x, y) => (x === 0 || y === 0 || x === 119 || y === 119 ? [120, 120, 120] : Math.hypot(x - 60, y - 60) < 20 ? [220, 150, 70] : null));
    const r = calquerUniversel(px, 120, 120, { mmParPx: 0.4 })!;
    expect(r.palette).toHaveLength(1);
  });
  it("fleur à 8 pétales : un satin par pétale", () => {
    const px = image(140, 140, (x, y) => {
      const dx = x - 70, dy = y - 70, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const rb = 16 + 9 * Math.abs(Math.cos(4 * a));
      return r < 3 ? null : r < rb ? [225, 155, 75] : null;
    });
    const r = calquerUniversel(px, 140, 140, { mmParPx: 0.2 })!;
    const petales = r.plan.elements.filter((e) => (e as { atelier?: { groupe?: string } }).atelier?.groupe === "petale").length;
    expect(petales).toBe(8);
  });
});
