import { describe, expect, it } from "vitest";
import { buildDesign, fusionnerFils, type Plan } from "./plan";
import { COLOR_CHANGE } from "./design";

describe("fils et ordre de passage", () => {
  it("fusionne les bruns presque identiques et garde l'or distinct", () => {
    const f = fusionnerFils(["#80532f", "#80532f", "#825531", "#74502f", "#765038", "#d4a875", "#bf9568", "#bc9167"]);
    expect(new Set(["#80532f", "#825531", "#74502f", "#765038"].map(f)).size).toBe(1);
    expect(f("#d4a875")).toBe("#d4a875");
    expect(f("#bc9167")).toBe(f("#bf9568"));
  });
  it("regroupe les couleurs alternées qui ne se chevauchent pas", () => {
    const els: Plan["elements"] = [];
    for (let i = 0; i < 10; i++) {
      const y = i * 20;
      els.push({ type: "polyline", points: [[0, y], [40, y]], color: i % 2 ? "#202020" : "#d4a875", width: 2, atelier: { mode: "satin", groupe: String(i) } });
    }
    const p = buildDesign({ fabric: "#ffffff", moteur: "atelier", elements: els }, 60).build();
    const changements = p.stitches.filter((s) => s[2] === COLOR_CHANGE).length;
    expect(changements).toBe(1);
  });
});
