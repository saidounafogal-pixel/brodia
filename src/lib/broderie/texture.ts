// Reconnaissance des zones perlées : sur la photo, des perles ou des petits points serrés font alterner
// très vite fil et tissu. On mesure cette alternance (énergie fine de la carte de pureté).

/** Flou par moyenne glissante (carré de rayon r), via image intégrale. */
export function flou(v: Float32Array, W: number, H: number, r: number): Float32Array {
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += v[y * W + x]!; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1]! + s; } }
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    o[y * W + x] = (I[y1 * (W + 1) + x1]! - I[y0 * (W + 1) + x1]! - I[y1 * (W + 1) + x0]! + I[y0 * (W + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
  }
  return o;
}

/** Énergie de texture par pixel (0 = surface lisse : satin, remplissage ; élevée = perles, points serrés). */
export function energieTexture(purete: Float32Array, W: number, H: number, mm: number): Float32Array {
  const b = flou(purete, W, H, Math.max(1, Math.round(0.6 / mm)));
  const hp = new Float32Array(W * H);
  for (let i = 0; i < hp.length; i++) hp[i] = Math.abs(purete[i]! - b[i]!);
  return flou(hp, W, H, Math.max(2, Math.round(1.2 / mm)));
}
