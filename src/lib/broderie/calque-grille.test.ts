import { describe, expect, it } from "vitest";
import { calquerGrille, grilleFiable } from "./calque-grille";

/** Image synthétique : losange en briques dorées de 5 px (joints sombres) sur fond noir. */
function losangeEnBriques(w = 160, h = 160, pas = 5) {
  const px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = 18; px[i * 4 + 1] = 18; px[i * 4 + 2] = 18; px[i * 4 + 3] = 255; }
  const c = 16, attendues = new Set<string>();
  for (let cy = 0; cy < h / pas; cy++) for (let cx = 0; cx < w / pas; cx++) {
    const d = Math.abs(cx - c) + Math.abs(cy - c);
    if (!(d <= 12 && d >= 6) && !(d <= 2)) continue;
    attendues.add(`${cx},${cy}`);
    for (let y = cy * pas + 1; y < cy * pas + pas; y++) for (let x = cx * pas + 1; x < cx * pas + pas; x++) {
      const k = (y * w + x) * 4; px[k] = 226; px[k + 1] = 160; px[k + 2] = 90 + ((x + y) % 7);
    }
  }
  return { px, w, h, attendues };
}

describe("calquerGrille", () => {
  it("relève chaque brique d'un motif en point de croix", () => {
    const { px, w, h, attendues } = losangeEnBriques();
    const r = calquerGrille(px, w, h);
    expect(grilleFiable(r)).toBe(true);
    expect(r!.pas[0]).toBeCloseTo(5, 0);
    expect(r!.pas[1]).toBeCloseTo(5, 0);
    expect(Math.abs(r!.cases - attendues.size)).toBeLessThanOrEqual(attendues.size * 0.05);
    expect(new Set(r!.plan.elements.map((e) => e.color)).size).toBe(1);
  });
  it("refuse une image sans grille (aplat lisse)", () => {
    const w = 120, h = 120, px = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4, dedans = Math.hypot(x - 60, y - 60) < 40;
      px[k] = dedans ? 220 : 15; px[k + 1] = dedans ? 160 : 15; px[k + 2] = dedans ? 80 : 15; px[k + 3] = 255;
    }
    expect(grilleFiable(calquerGrille(px, w, h))).toBe(false);
  });
});
