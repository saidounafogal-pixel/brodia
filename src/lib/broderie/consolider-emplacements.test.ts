import { describe, it, expect } from "vitest";
import { consoliderCadres } from "./consolider-emplacements";

/** Photo synthétique : une encolure (deux bandes reliées à un panneau) et un motif isolé à côté. */
function photo(W = 400, H = 500) {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { px[i * 4] = 20; px[i * 4 + 1] = 20; px[i * 4 + 2] = 20; px[i * 4 + 3] = 255; }
  const fil = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if ((x + y) % 3) { const k = (y * W + x) * 4; px[k] = 235; px[k + 1] = 230; px[k + 2] = 220; } };
  fil(200, 20, 240, 380); fil(320, 20, 360, 380); fil(200, 340, 360, 470); // encolure en U
  fil(40, 250, 110, 400); // motif isolé
  return { px, W, H };
}
const b = (x0: number, y0: number, x1: number, y1: number, W = 400, H = 500): [number, number, number, number] => [(y0 / H) * 1000, (x0 / W) * 1000, (y1 / H) * 1000, (x1 / W) * 1000];

describe("vérification mesurée du repérage", () => {
  it("fusionne les morceaux d'une même encolure et garde le motif isolé à part", () => {
    const { px, W, H } = photo();
    const r = consoliderCadres(px, W, H, [
      { nom: "devant", box: b(195, 330, 365, 475) }, { nom: "devant_gauche", box: b(195, 15, 245, 340) },
      { nom: "devant_droit", box: b(315, 15, 365, 340) }, { nom: "autre", box: b(35, 245, 115, 405) },
    ]);
    expect(r).toHaveLength(2);
    const devant = r.find((c) => c.nom === "devant")!;
    expect(devant.box[0]).toBeLessThan(50); // le haut des bandes est compris
    expect(r.find((c) => c.nom === "autre")).toBeTruthy();
  });
  it("agrandit un cadre tronqué jusqu'au bout du fil", () => {
    const { px, W, H } = photo();
    const r = consoliderCadres(px, W, H, [{ nom: "devant", box: b(195, 300, 365, 475) }]);
    expect(r[0]!.box[0]).toBeLessThan(50);
  });
  it("ne fusionne jamais une poche avec le devant", () => {
    const { px, W, H } = photo();
    const r = consoliderCadres(px, W, H, [{ nom: "devant", box: b(195, 15, 245, 340) }, { nom: "poche_poitrine", box: b(315, 15, 365, 340) }]);
    expect(r.map((c) => c.nom).sort()).toEqual(["devant", "poche_poitrine"]);
  });
});
