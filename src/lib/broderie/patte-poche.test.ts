import { describe, expect, it } from "vitest";
import { separerPattePoche } from "./numeriser";

describe("separerPattePoche", () => {
  it("sépare la patte et la poche d'une planche (cas réel HD-16)", () => {
    const m = [{ emplacement: "devant", box_2d: [118, 168, 771, 234] }, { emplacement: "devant", box_2d: [346, 478, 738, 778] }];
    separerPattePoche(m);
    expect(m.map((x) => x.emplacement)).toEqual(["devant", "poche_poitrine"]);
  });
  it("ne touche pas un plastron qui couvre la patte", () => {
    const m = [{ emplacement: "devant", box_2d: [100, 450, 800, 520] }, { emplacement: "devant", box_2d: [150, 300, 450, 700] }];
    separerPattePoche(m);
    expect(m.map((x) => x.emplacement)).toEqual(["devant", "devant"]);
  });
  it("ne touche pas des motifs sans bande verticale", () => {
    const m = [{ emplacement: "devant", box_2d: [100, 100, 300, 300] }, { emplacement: "devant", box_2d: [100, 500, 300, 700] }];
    separerPattePoche(m);
    expect(m.map((x) => x.emplacement)).toEqual(["devant", "devant"]);
  });
});

import { assortirFils, ecartBobine } from "./numeriser";
import type { Plan } from "./plan";
describe("assortirFils (cas réel HD-16 : patte vue grise et foncée, poche vue blanche et claire)", () => {
  it("le gris va au blanc, l'or foncé à l'or, pas de mélange or/blanc", () => {
    expect(ecartBobine("#9d9c96", "#f1f0e9")).toBeLessThan(ecartBobine("#9d9c96", "#e69a3e"));
    const plan = { elements: [{ type: "circle", color: "#9d9c96" }, { type: "circle", color: "#d58b35" }, { type: "circle", color: "#a9652b" }] } as unknown as Plan;
    const r = assortirFils(plan, ["#e69a3e", "#f1f0e9"]).elements.map((e) => e.color);
    expect(r).toEqual(["#f1f0e9", "#e69a3e", "#e69a3e"]);
  });
  it("une vraie couleur différente reste à part", () => {
    const plan = { elements: [{ type: "circle", color: "#b01822" }] } as unknown as Plan;
    expect(assortirFils(plan, ["#e69a3e", "#f1f0e9"]).elements[0]!.color).toBe("#b01822");
  });
});
