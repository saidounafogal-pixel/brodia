import { describe, it, expect } from "vitest";
import { numeriserPerles } from "./perles-grille";
import { mesurerDST, prixNumerisation, TARIF_DEFAUT } from "../tarif-numerisation";
import { writeDST } from "./formats";
import { buildDesign } from "./plan";

/** Image synthétique : perles blanches sur fond noir, cases 3,1 × 3,7 px, rayures verticales + un treillis. */
function image(w = 180, h = 240) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = 18; px[i * 4 + 1] = 18; px[i * 4 + 2] = 18; px[i * 4 + 3] = 255; }
  const AX = 3.1, BY = 3.7;
  for (let j = 4; j < 60; j++) for (let i = 4; i < 54; i++) {
    const rayure = j < 30 && i % 2 === 0, treillis = j >= 30 && ((i + j) % 4 === 0 || (i - j) % 4 === 0);
    if (!rayure && !treillis) continue;
    const cx = 2 + i * AX, cy = 2 + j * BY;
    for (let y = Math.floor(cy - 1.3); y <= Math.ceil(cy + 1.3); y++) for (let x = Math.floor(cx - 1.1); x <= Math.ceil(cx + 1.1); x++) {
      if (x < 0 || y < 0 || x >= w || y >= h || ((x - cx) / 1.2) ** 2 + ((y - cy) / 1.4) ** 2 > 1) continue;
      const k = (y * w + x) * 4; px[k] = 240; px[k + 1] = 236; px[k + 2] = 228;
    }
  }
  return { px, w, h };
}

describe("reconstruction des perles sur grille", () => {
  it("retrouve le pas de la grille et des lignes droites", () => {
    const { px, w, h } = image();
    const r = numeriserPerles(px, w, h);
    expect(r).not.toBeNull();
    expect(r!.info.pas[0]).toBeCloseTo(3.1, 1);
    expect(r!.info.pas[1]).toBeCloseTo(3.7, 1);
    expect(r!.info.perles).toBeGreaterThan(600);
    // les rayures deviennent des lignes verticales longues, pas des perles isolées
    expect(r!.info.lignes).toBeLessThan(r!.info.perles / 4);
    const p = buildDesign(r!.plan, 80, "test").build();
    expect(p.stitches.length).toBeGreaterThan(1000);
  });
  it("refuse une image sans grille", () => {
    const w = 120, h = 120, px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { const fil = Math.hypot((i % w) - 60, ((i / w) | 0) - 60) < 30; px[i * 4] = fil ? 230 : 20; px[i * 4 + 1] = fil ? 180 : 20; px[i * 4 + 2] = fil ? 60 : 20; px[i * 4 + 3] = 255; }
    const r = numeriserPerles(px, w, h);
    expect(r === null || r.info.perles < 150).toBe(true);
  });
});

describe("prix selon la complexité", () => {
  it("relit le DST et augmente avec les points", () => {
    const { px, w, h } = image();
    const r = numeriserPerles(px, w, h)!;
    const dst = writeDST(buildDesign(r.plan, 80, "t").build());
    const m = mesurerDST(dst);
    expect(m.points).toBeGreaterThan(1000);
    expect(m.couleurs).toBe(1);
    const petit = prixNumerisation([{ ...m, points: 5000, coupes: 10 }], 0, TARIF_DEFAUT).prix;
    const grand = prixNumerisation([{ ...m, points: 80000, coupes: 300, couleurs: 2 }], 0.05, TARIF_DEFAUT).prix;
    expect(petit).toBe(2);
    expect(grand).toBe(9);
  });
});
