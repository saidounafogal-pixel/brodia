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
