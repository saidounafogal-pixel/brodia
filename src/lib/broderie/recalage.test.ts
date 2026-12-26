import { describe, expect, it } from "vitest";
import { recalerPlan } from "./recalage";
import type { Plan } from "./plan";

/** Photo : 4 pétales dorés larges (7 px) ; dessin IA : les mêmes pétales trop fins (3 px) et trop courts. */
function cas() {
  const w = 120, h = 120, px = new Uint8Array(w * h * 4);
  const axes: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4; let dore = false;
    for (const [ax, ay] of axes) { const dx = x + 0.5 - 60, dy = y + 0.5 - 60, along = dx * ax + dy * ay, lat = Math.abs(-dx * ay + dy * ax); if (along > 6 && along < 30 && lat < 3.5) dore = true; }
    px[k] = dore ? 225 : 15; px[k + 1] = dore ? 150 : 15; px[k + 2] = dore ? 70 : 15; px[k + 3] = 255;
  }
  const plan = { moteur: "atelier", fabric: "#0f0f0f", elements: axes.map(([ax, ay]) => ({ type: "polyline", color: "#e0954a", width: 3, points: [[60 + ax * 8, 60 + ay * 8], [60 + ax * 24, 60 + ay * 24]], atelier: { mode: "satin", groupe: "p", largeurs: [3, 3, 3] } })) } as unknown as Plan;
  return { px, w, h, plan };
}

describe("recalage", () => {
  it("épaissit et allonge toutes les copies de la même façon, sans ajouter de forme", () => {
    const { px, w, h, plan } = cas();
    const r = recalerPlan(plan, px, w, h)!;
    expect(r.plan.elements).toHaveLength(4);
    const larg = r.plan.elements.map((e) => Math.max(...((e as { atelier: { largeurs: number[] } }).atelier.largeurs)));
    for (const l of larg) { expect(l).toBeGreaterThan(5); expect(l).toBeCloseTo(larg[0]!, 5); }
    const longueur = (e: unknown) => { const p = (e as { points: number[][] }).points; return Math.hypot(p[1]![0]! - p[0]![0]!, p[1]![1]! - p[0]![1]!); };
    expect(longueur(r.plan.elements[0])).toBeGreaterThanOrEqual(16);
  });
});
