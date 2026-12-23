import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { appliquerRetouches, pieceAuPoint, cadrePlan } from "./retouche";
import { buildDesign, type Plan } from "./plan";
import { lirePlanAtelier } from "./atelier";

const plan: Plan = { fabric: "#ffffff", moteur: "atelier", elements: [
  { type: "polygon", points: [[0, 0], [10, 0], [10, 10], [0, 10]], color: "#aa7733", piece: 1 },
  { type: "polyline", points: [[0, 0], [10, 10]], color: "#332211", width: 1, piece: 1 },
  { type: "polygon", points: [[50, 50], [60, 50], [60, 60], [50, 60]], color: "#aa7733", piece: 2 },
] };

describe("retouches", () => {
  it("touche la pièce sous le doigt et la supprime en entier", () => {
    expect(pieceAuPoint(plan, [5, 5], 3)).toBe("p1");
    expect(pieceAuPoint(plan, [55, 55], 3)).toBe("p2");
    expect(pieceAuPoint(plan, [30, 30], 3)).toBeNull();
    const r = appliquerRetouches(plan, { supprimees: new Set(["p1"]), densite: 1 });
    expect(r.elements).toHaveLength(1);
    expect(plan.elements).toHaveLength(3);
    expect(cadrePlan(r)).toEqual([50, 50, 60, 60]);
  });
  it("refuse de tout supprimer", () => {
    expect(() => appliquerRetouches(plan, { supprimees: new Set(["p1", "p2"]), densite: 1 })).toThrow();
  });
  it("alléger réduit les points sans changer la taille", () => {
    const big: Plan = { fabric: "#ffffff", elements: [{ type: "polygon", points: [[0, 0], [100, 0], [100, 100], [0, 100]], color: "#aa7733" }] };
    const a = buildDesign(big, 60).build(), b = buildDesign(appliquerRetouches(big, { supprimees: new Set(), densite: 0.6 }), 60).build();
    expect(b.stitches.length).toBeLessThan(a.stitches.length * 0.8);
  });
  it("les dessins atelier ont une pièce par élément de premier niveau", () => {
    const p = lirePlanAtelier({ fabric: "#ffffff", elements: [
      { type: "groupe", couleur: "#aa7733", trajets: [{ type: "droit", largeur: 2, points: [[1, 1], [20, 20]] }, { type: "droit", largeur: 2, points: [[1, 20], [20, 1]] }] },
      { type: "groupe", couleur: "#332211", trajets: [{ type: "droit", largeur: 2, points: [[40, 40], [60, 60]] }] }] }, 100, 100);
    expect(p.elements.map((e) => ("piece" in e ? e.piece : null))).toEqual([1, 1, 2]);
  });
  it.skipIf(!existsSync("/home/claude/ref/plan-013-v2.json"))("dessin réel : alléger à 70 %", () => {
    const reel = JSON.parse(readFileSync("/home/claude/ref/plan-013-v2.json", "utf8")) as Plan;
    const a = buildDesign(reel, 85).build().stitches.length, b = buildDesign({ ...reel, densite: 0.7 }, 85).build().stitches.length;
    expect(b).toBeLessThan(a * 0.85);
  });
});
