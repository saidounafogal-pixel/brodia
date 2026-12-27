import { describe, it, expect } from "vitest";
import { diagnostiquerDessin } from "./diagnostic-zones";

describe("diagnostic zone par zone", () => {
  it("signale la zone où il manque du fil et celle où le dessin déborde", () => {
    const w = 90, h = 90, px = new Uint8ClampedArray(w * h * 4), d = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 20; px[i * 4 + 3] = 255; }
    const fil = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * w + x) * 4; px[k] = px[k + 1] = px[k + 2] = 230; } };
    fil(5, 5, 25, 25); fil(35, 35, 55, 55);
    for (let y = 35; y < 55; y++) for (let x = 35; x < 55; x++) d[y * w + x] = 1; // centre dessiné
    for (let y = 65; y < 85; y++) for (let x = 65; x < 85; x++) d[y * w + x] = 1; // en trop en bas à droite
    const r = diagnostiquerDessin(px, w, h, d);
    expect(r.consignes.some((c) => c.startsWith("en haut à gauche : il manque"))).toBe(true);
    expect(r.consignes.some((c) => c.startsWith("en bas à droite"))).toBe(true);
    expect(r.f1).toBeLessThan(0.7);
  });
});
