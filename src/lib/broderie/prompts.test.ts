import { describe, expect, it } from "vitest";
import { extractJson, reparerCrochets } from "./prompts";

describe("extractJson tolérant", () => {
  it("répare une accolade en trop (cas réel BRD-013)", () => {
    const t = '{"motifs":[{"groupes":[{"trajets":[{"type":"satin","geometrie":{"type":"compose","segments":[{"de":[4,7],"a":[0,13]}]}},"largeur":2.2}]}]}],"elements":[]}';
    const j = extractJson(t) as { motifs: unknown[]; elements: unknown[] };
    expect(j.motifs).toHaveLength(1);
    expect(j.elements).toEqual([]);
  });
  it("ajoute les fermetures manquantes", () => {
    expect(JSON.parse(reparerCrochets('{"a":[1,2,{"b":"x}]"}'))).toEqual({ a: [1, 2, { b: "x}]" }] });
  });
  it("laisse un JSON valide intact", () => {
    const t = '{"a":"[{\\"}","b":[1]}';
    expect(reparerCrochets(t)).toBe(t);
  });
});

describe("paire de fermetures en trop", () => {
  it("retire « ]} » doublé (cas réel BRD-011)", () => {
    const t = '{"elements":[{"type":"groupe","trajets":[{"geometrie":{"segments":[1]},"largeur":1}]}]},{"type":"pose"}]}';
    const j = extractJson(t) as { elements: unknown[] };
    expect(j.elements.length).toBeGreaterThanOrEqual(1);
  });
});
