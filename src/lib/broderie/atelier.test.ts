import { describe, expect, it } from "vitest";
import { lirePlanAtelier } from "./atelier";

const trait = (points: number[][]) => ({ type: "droit", largeur: 2, points });
const plan = (trajets: unknown[]) => ({ fabric: "#ffffff", elements: [{ type: "groupe", couleur: "#aa7733", trajets }] });

describe("lecture du plan atelier", () => {
  it("ramène dans la photo un trajet qui déborde légèrement", () => {
    const p = lirePlanAtelier(plan([trait([[-5, 10], [50, 105]])]), 100, 100);
    const e = p.elements[0]! as { points: number[][] };
    expect(e.points[0]).toEqual([0, 10]);
    expect(e.points[1]).toEqual([50, 100]);
    expect(p.ecartes).toBeUndefined();
  });
  it("écarte un trajet isolé franchement hors cadre sans rejeter le plan", () => {
    const bons = Array.from({ length: 12 }, (_, i) => trait([[i * 5, 10], [i * 5 + 3, 40]]));
    const p = lirePlanAtelier(plan([...bons, trait([[10, 10], [400, 10]])]), 100, 100);
    expect(p.elements).toHaveLength(12);
    expect(p.ecartes).toBe(1);
  });
  it("rejette le plan si trop de trajets sont hors cadre", () => {
    const hors = Array.from({ length: 5 }, () => trait([[10, 10], [400, 10]]));
    expect(() => lirePlanAtelier(plan([trait([[1, 1], [9, 9]]), ...hors]), 100, 100)).toThrow("Trajet hors de la photo.");
  });
});

import { developperGeometrie } from "./geometrie-adaptative";
describe("raccords des trajets composés", () => {
  it("soude un petit écart de calcul entre deux segments", () => {
    const p = developperGeometrie({ type: "compose", segments: [
      { type: "segment", de: [0, 0], a: [10, 0] },
      { type: "segment", de: [10.5, 0], a: [10.5, 10] }] }, 0.2);
    expect(p.at(-1)).toEqual([10.5, 10]);
  });
  it("refuse un vrai trou", () => {
    expect(() => developperGeometrie({ type: "compose", segments: [
      { type: "segment", de: [0, 0], a: [10, 0] },
      { type: "segment", de: [30, 0], a: [30, 10] }] }, 0.2)).toThrow(/discontinu/);
  });
});

import { couleurHex } from "./atelier";
describe("couleurs tolérantes", () => {
  it("accepte une couleur sans dièse ou abrégée", () => {
    expect(couleurHex("edddcf")).toBe("#edddcf");
    expect(couleurHex("#EDC")).toBe("#eeddcc");
    expect(couleurHex("rouge")).toBeNull();
  });
});

describe("extrémités oubliées", () => {
  it("complète un segment sans « a » par le début du suivant ou du premier (contour fermé)", () => {
    const p = developperGeometrie({ type: "compose", ferme: true, segments: [
      { type: "segment", de: [0, 0], a: [10, 0] },
      { type: "segment", de: [10, 0], a: [10, 10] },
      { type: "segment", de: [10, 10] }] }, 0.2);
    expect(p.at(-1)).toEqual([0, 0]);
  });
});
