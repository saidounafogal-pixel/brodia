// Correction par symétrie radiale (rosaces, mandalas, médaillons).
// Une broderie en rosace répète le même motif n fois autour d'un centre. On repère chaque rosace,
// on mesure, couronne par couronne, l'ordre de symétrie (8 pétales, 16 perles…), puis chaque pixel
// prend la valeur majoritaire de ses n copies tournées : les trous, les bavures et le flou d'une copie
// sont corrigés par les autres. Une partie non symétrique (lettres, monogramme) n'est pas touchée.

export type Rosace = { cx: number; cy: number; r: number; couronnes: { r0: number; r1: number; n: number; accord: number }[] };

/** Rosaces trouvées et carte corrigée (-1 = tissu, sinon index du fil). */
export function symetriser(carte: Int16Array, W: number, H: number, mm: number, nFils: number): { carte: Int16Array; rosaces: Rosace[] } {
  const out = carte.slice();
  const rosaces: Rosace[] = [];
  for (const b of blocs(carte, W, H, mm)) {
    const ros = analyserRosace(carte, W, H, mm, b);
    if (!ros) continue;
    rosaces.push(ros);
    const votes = new Int32Array(nFils + 1);
    for (const c of ros.couronnes) {
      const x0 = Math.max(0, Math.floor(ros.cx - c.r1)), x1 = Math.min(W - 1, Math.ceil(ros.cx + c.r1));
      const y0 = Math.max(0, Math.floor(ros.cy - c.r1)), y1 = Math.min(H - 1, Math.ceil(ros.cy + c.r1));
      const cosT = Array.from({ length: c.n }, (_, k) => Math.cos((2 * Math.PI * k) / c.n));
      const sinT = Array.from({ length: c.n }, (_, k) => Math.sin((2 * Math.PI * k) / c.n));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x - ros.cx, dy = y - ros.cy, d = Math.hypot(dx, dy);
        if (d < c.r0 || d >= c.r1) continue;
        votes.fill(0);
        let tot = 0;
        for (let k = 0; k < c.n; k++) {
          const xx = Math.round(ros.cx + dx * cosT[k]! - dy * sinT[k]!), yy = Math.round(ros.cy + dx * sinT[k]! + dy * cosT[k]!);
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          votes[carte[yy * W + xx]! + 1]!++; tot++;
        }
        let best = carte[y * W + x]! + 1, bv = votes[best]!;
        for (let v = 0; v < votes.length; v++) if (votes[v]! > bv) { bv = votes[v]!; best = v; }
        if (bv * 2 > tot) out[y * W + x] = best - 1;
      }
    }
  }
  return { carte: out, rosaces };
}

type Bloc = { x0: number; y0: number; x1: number; y1: number };

/** Blocs de broderie séparés (fil regroupé sur une grille de 1 mm, rapproché de 2 mm). */
function blocsBruts(carte: Int16Array, W: number, H: number, mm: number): Bloc[] {
  const c = Math.max(1, Math.round(1 / mm)), gw = Math.ceil(W / c), gh = Math.ceil(H / c);
  const g = new Uint8Array(gw * gh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (carte[y * W + x]! >= 0) g[Math.floor(y / c) * gw + Math.floor(x / c)] = 1;
  const R = 1, gd = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (g[j * gw + i]) for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    const ii = i + di, jj = j + dj;
    if (ii >= 0 && jj >= 0 && ii < gw && jj < gh) gd[jj * gw + ii] = 1;
  }
  const vu = new Uint8Array(gw * gh), res: Bloc[] = [];
  for (let s = 0; s < gd.length; s++) {
    if (!gd[s] || vu[s]) continue;
    let x0 = gw, y0 = gh, x1 = 0, y1 = 0;
    const pile = [s]; vu[s] = 1;
    while (pile.length) {
      const k = pile.pop()!, i = k % gw, j = (k - i) / gw;
      x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const ii = i + di, jj = j + dj, kk = jj * gw + ii;
        if (ii >= 0 && jj >= 0 && ii < gw && jj < gh && gd[kk] && !vu[kk]) { vu[kk] = 1; pile.push(kk); }
      }
    }
    res.push({ x0: Math.max(0, (x0 + R) * c), y0: Math.max(0, (y0 + R) * c), x1: Math.min(W - 1, (x1 - R + 1) * c), y1: Math.min(H - 1, (y1 - R + 1) * c) });
  }
  return res;
}

/** Blocs assez grands et à peu près ronds ou carrés : candidats rosaces. */
function blocs(carte: Int16Array, W: number, H: number, mm: number): Bloc[] {
  return blocsBruts(carte, W, H, mm).filter((b) => {
    const bw = (b.x1 - b.x0) * mm, bh = (b.y1 - b.y0) * mm;
    return Math.min(bw, bh) >= 12 && Math.max(bw, bh) / Math.min(bw, bh) <= 1.35;
  });
}

function analyserRosace(carte: Int16Array, W: number, H: number, mm: number, b: Bloc): Rosace | null {
  const R = Math.min(b.x1 - b.x0, b.y1 - b.y0) / 2;
  let cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const at = (x: number, y: number) => { const xx = Math.round(x), yy = Math.round(y); return xx < 0 || yy < 0 || xx >= W || yy >= H ? -1 : carte[yy * W + xx]!; };
  // échantillon de points de fil du bloc
  const pts: [number, number][] = [];
  const pas = Math.max(1, Math.round(Math.sqrt(((b.x1 - b.x0) * (b.y1 - b.y0)) / 20000)));
  for (let y = b.y0; y <= b.y1; y += pas) for (let x = b.x0; x <= b.x1; x += pas) pts.push([x, y]);
  // accord d'une rotation d'angle t autour de (x, y) sur les pixels où il y a du fil (d'un côté ou de l'autre)
  const accord = (sel: [number, number][], x: number, y: number, t: number) => {
    const ct = Math.cos(t), st = Math.sin(t);
    let ok = 0, n = 0;
    for (const [px, py] of sel) {
      const a = at(px, py), dx = px - x, dy = py - y, bb = at(x + dx * ct - dy * st, y + dx * st + dy * ct);
      if (a < 0 && bb < 0) continue;
      n++; if (a === bb) ok++;
    }
    return n ? ok / n : 0;
  };
  // centre affiné : meilleure symétrie d'un demi-tour
  const fouille = (pasPx: number, portee: number) => {
    let best = -1, bx = cx, by = cy;
    for (let dy = -portee; dy <= portee; dy++) for (let dx = -portee; dx <= portee; dx++) {
      const x = cx + dx * pasPx, y = cy + dy * pasPx;
      const s = accord(pts, x, y, Math.PI);
      if (s > best) { best = s; bx = x; by = y; }
    }
    cx = bx; cy = by;
  };
  fouille(Math.max(1, R * 0.02), 4);
  fouille(Math.max(1, R * 0.005), 3);
  // couronnes
  const largeur = Math.max(1.5 / mm, R / 14);
  const couronnes: Rosace["couronnes"] = [];
  for (let r0 = 0; r0 < R * 1.08; r0 += largeur) {
    const r1 = r0 + largeur;
    const sel = pts.filter(([x, y]) => { const d = Math.hypot(x - cx, y - cy); return d >= r0 && d < r1; });
    if (sel.length < 60 || r1 * mm < 3) continue;
    let best: { n: number; c: number; a: number } | null = null;
    for (let n = 3; n <= 72; n++) {
      const a = accord(sel, cx, cy, (2 * Math.PI) / n);
      if (a < 0.42) continue;
      const c = a - accord(sel, cx, cy, Math.PI / n);
      // l'ordre doit aussi tenir sur 2 et 3 crans (vraie répétition, pas un simple voisinage)
      if (c < 0.15 || (n > 3 && accord(sel, cx, cy, (4 * Math.PI) / n) < a - 0.15)) continue;
      if (!best || c > best.c + 0.02) best = { n, c, a };
    }
    if (best) couronnes.push({ r0, r1, n: best.n, accord: best.a });
  }
  return couronnes.length ? { cx, cy, r: R, couronnes } : null;
}

/** Motifs répétés (4 nœuds identiques, 2 étoiles…) : chaque copie est recalée sur les autres et chaque pixel
 *  prend la valeur majoritaire des copies. Le flou, les reflets ou un pli sur une copie sont corrigés par les
 *  autres, et toutes les copies brodées sont identiques. Rien n'est inventé : c'est la photo elle-même. */
export function repetitions(carte: Int16Array, W: number, H: number, mm: number): { carte: Int16Array; groupes: number } {
  const bs = blocsTous(carte, W, H, mm).filter((b) => (b.x1 - b.x0) * mm >= 6 && (b.y1 - b.y0) * mm >= 6);
  if ((globalThis as { __DBG?: boolean }).__DBG) console.error("blocs", JSON.stringify(bs));
  const out = carte.slice();
  const pris = new Set<number>();
  let groupes = 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : carte[y * W + x]!);
  // masque élargi (~0,8 mm) pour comparer deux copies avec une tolérance : un trait fin décalé de 1 px compte quand même
  const r = Math.max(1, Math.round(0.8 / mm));
  const h = new Uint8Array(W * H), large = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (carte[y * W + x]! >= 0) last = x; if (x - last <= r) h[y * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (carte[y * W + x]! >= 0) last = x; if (last - x <= r) h[y * W + x] = 1; } }
  for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (h[y * W + x]) last = y; if (y - last <= r) large[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y--) { if (h[y * W + x]) last = y; if (last - y <= r) large[y * W + x] = 1; } }
  const fil = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && carte[y * W + x]! >= 0;
  const proche = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && large[y * W + x] === 1;
  for (let i = 0; i < bs.length; i++) {
    if (pris.has(i)) continue;
    const a = bs[i]!, aw = a.x1 - a.x0, ah = a.y1 - a.y0;
    const copies: { b: Bloc; ox: number; oy: number; kx: number; ky: number }[] = [{ b: a, ox: 0, oy: 0, kx: 1, ky: 1 }];
    for (let j = i + 1; j < bs.length; j++) {
      if (pris.has(j)) continue;
      const b = bs[j]!, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
      if (Math.abs(bw - aw) > 0.18 * aw || Math.abs(bh - ah) > 0.18 * ah) continue;
      const kx = bw / aw, ky = bh / ah; // copie un peu plus grande ou plus petite (drapé, perspective) : remise à l'échelle
      // recalage : on cherche le petit décalage qui superpose le mieux les deux copies
      let best = -1, box = 0, boy = 0;
      const pas = Math.max(1, Math.round(Math.min(aw, ah) / 60));
      const portee = Math.max(4, Math.round(Math.min(aw, ah) * 0.06));
      for (let oy = -portee; oy <= portee; oy += 2) for (let ox = -portee; ox <= portee; ox += 2) {
        // part des points de fil de chaque copie qui tombent près d'un fil de l'autre copie
        let pa = 0, na = 0, pb = 0, nb = 0;
        for (let y = 0; y <= ah; y += pas) for (let x = 0; x <= aw; x += pas) {
          const X = Math.round(b.x0 + x * kx) + ox, Y = Math.round(b.y0 + y * ky) + oy;
          if (fil(a.x0 + x, a.y0 + y)) { na++; if (proche(X, Y)) pa++; }
          if (fil(X, Y)) { nb++; if (proche(a.x0 + x, a.y0 + y)) pb++; }
        }
        const s = na && nb ? Math.min(pa / na, pb / nb) : 0;
        if (s > best) { best = s; box = ox; boy = oy; }
      }
      if ((globalThis as { __DBG?: boolean }).__DBG) console.error("match", i, j, aw, ah, bw, bh, best.toFixed(2));
      if (best >= 0.75) { copies.push({ b, ox: box, oy: boy, kx, ky }); pris.add(j); }
    }
    if (copies.length < 2) continue;
    groupes++;
    pris.add(i);
    // la copie la plus propre (le moins de morceaux de fil séparés) sert de modèle ; les autres copies
    // reprennent exactement sa forme, remise à leur taille et à leur place
    const morceaux = (c: (typeof copies)[number]) => {
      const { x0, y0, x1, y1 } = c.b, vu = new Uint8Array((x1 - x0 + 1) * (y1 - y0 + 1));
      let n = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const k = (y - y0) * (x1 - x0 + 1) + (x - x0);
        if (vu[k] || !fil(x, y)) continue;
        n++;
        const pile = [[x, y]]; vu[k] = 1;
        while (pile.length) {
          const [px, py] = pile.pop()!;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const X = px! + dx!, Y = py! + dy!;
            if (X < x0 || Y < y0 || X > x1 || Y > y1 || !fil(X, Y)) continue;
            const kk = (Y - y0) * (x1 - x0 + 1) + (X - x0);
            if (!vu[kk]) { vu[kk] = 1; pile.push([X, Y]); }
          }
        }
      }
      return n;
    };
    // copie la moins déformée (drapé, perspective) : la plus symétrique en miroir ; à égalité, la plus propre
    const miroir = (c: (typeof copies)[number]) => {
      const { x0, y0, x1, y1 } = c.b;
      let ok = 0, n = 0;
      const pas2 = Math.max(1, Math.round((x1 - x0) / 80));
      for (let y = y0; y <= y1; y += pas2) for (let x = x0; x <= x1; x += pas2) {
        if (!fil(x, y)) continue;
        n++;
        if (proche(x0 + x1 - x, y)) ok++;
        if (proche(x, y0 + y1 - y)) ok++;
      }
      return n ? ok / (2 * n) - morceaux(c) * 0.002 : 0;
    };
    const modele = copies.reduce((p, q) => (miroir(q) > miroir(p) ? q : p));
    for (const c of copies) {
      if (c === modele) continue;
      const { x0, y0, x1, y1 } = c.b;
      for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
        // position dans le repère de référence, puis dans la copie modèle
        const rx = (X - c.ox - c.b.x0) / c.kx, ry = (Y - c.oy - c.b.y0) / c.ky;
        const mx = Math.round(modele.b.x0 + rx * modele.kx) + modele.ox, my = Math.round(modele.b.y0 + ry * modele.ky) + modele.oy;
        out[Y * W + X] = at(mx, my);
      }
    }
  }
  return { carte: out, groupes };
}

/** Tous les blocs de broderie séparés (sans filtre de forme). */
function blocsTous(carte: Int16Array, W: number, H: number, mm: number): Bloc[] {
  return blocsBruts(carte, W, H, mm);
}
