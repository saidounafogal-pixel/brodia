/** Assemblage : éléments -> ordre de couture (regroupement des couleurs) -> points machine (0,1 mm). */
import { tissuPar, TISSU_DEFAUT, type Tissu } from "./tissus";
import { type Pt, type Poly, inPoly, resample, pathLen, dist, simplify } from "./geom";
import { tatami, satin, running, crossChain, perles, perlesGrille } from "./stitches";
import { satinAtelier, echantillonnerAtelier } from "./atelier";

export const STITCH = 0, JUMP = 1, TRIM = 2, COLOR_CHANGE = 3, END = 4;
export type Cmd = typeof STITCH | typeof JUMP | typeof TRIM | typeof COLOR_CHANGE | typeof END;
export type Stitch = [number, number, Cmd]; // x, y en 0,1 mm
export type Pattern = { stitches: Stitch[]; threads: string[]; name: string; fabric: string };

type Op = { color: string; label: string; groupe?: string; blocks: Pt[][]; poly?: Poly; ulCount: number; trait?: { path: Pt[]; r: number };
  /** même trait brodé dans l'autre sens (point d'entrée à l'autre bout) : choisi s'il rapproche l'aiguille, comme le « Closest Join » de Wilcom */
  inverse?: Pt[][] };

export class Design {
  ops: Op[] = [];
  ordreAtelier = false;
  /** Alléger : 1 = densité normale, < 1 = passages plus espacés (le plancher de densité s'écarte aussi) */
  allege = 1;
  /** formes sans recouvrement : aucun ordre imposé entre couleurs, une seule passe par fil */
  sansChevauchement = false;
  constructor(public name: string, public fabric: string, public tissu: Tissu = tissuPar(TISSU_DEFAUT)) {}

  private add(op: Op) {
    op.blocks = op.blocks.filter((b) => b.length > 1);
    if (op.blocks.length) this.ops.push(op);
  }

  fill(color: string, poly: Poly, angle = 45, outline?: string, label = "remplissage", outlineWidth = 0) {
    const t = this.tissu;
    const { ul, blocks } = tatami(poly, angle, t.espacement, t.longueur, true, t.compensation, t.sousCouche, t.doubleSousCouche);
    this.add({ color, label, blocks: [...ul, ...blocks], poly, ulCount: ul.length });
    if (!outline) return;
    const rings = [poly.outer, ...poly.holes].map((r) => [...r, r[0]!]);
    // liseré : satin si une épaisseur est donnée (bordure brodée en relief), sinon point triple
    const b = outlineWidth > 0.8 ? rings.map((r) => satin(r, Math.min(7, outlineWidth), this.tissu.densiteSatin, true, this.tissu.compensation)) : rings.map((r) => running(r, 1.6, true));
    this.add({ color: outline, label: label + "-contour", blocks: b, ulCount: 0 });
  }

  line(color: string, path: Pt[], width = 1.2, label = "ligne") {
    if (path.length < 2) return;
    const b = width <= 0.8 ? running(path, 2.0, true) : satin(path, Math.min(7, width), this.tissu.densiteSatin, true, this.tissu.compensation);
    this.add({ color, label, blocks: [b], ulCount: 0, trait: { path, r: Math.max(0.5, Math.min(7, width) / 2) } });
  }

  /** Colonne directe : sous-couche à l’aller, satin au retour. */
  ligneAtelier(color: string, path: Pt[], profil: number[], mode: "satin" | "droit", groupe: string) {
    const densite = Math.max(0.23 / this.allege, this.tissu.densiteSatin / 2);
    const faire = (p: Pt[], pr: number[]) => mode === "satin" ? satinAtelier(p, pr, densite) : echantillonnerAtelier(p, 2.1);
    const bloc = faire(path, profil), inv = faire([...path].reverse(), [...profil].reverse());
    const w = Math.max(...profil);
    this.add({color, label: "atelier", groupe, blocks: [bloc], ulCount: 0, trait: {path, r: Math.max(0.5, Math.min(4,w)/2)}, ...(inv.length > 1 ? { inverse: [inv] } : {})});
  }

  /** Rangée de perles le long d'un tracé (contour ou rang intérieur d'une zone perlée). */
  perles(color: string, path: Pt[], taille = 1.1, ferme = false) {
    if (path.length < 2) return;
    const t = Math.max(0.8, Math.min(1.8, taille));
    this.add({ color, label: "perles", blocks: [perles(path, t, t * 1.0, ferme)], ulCount: 0, trait: { path, r: t / 2 + 0.3 } });
  }

  /** Rang de perles sur grille (centres exacts) : chaque perle est une petite colonne satin ;
   *  une perle déjà brodée par une ligne croisée est traversée d'un simple point. */
  perlesGrille(color: string, centres: Pt[], deja: boolean[], taille: number, caseMm: number) {
    if (!centres.length) return;
    const t = Math.max(0.6, Math.min(1.8, taille));
    this.add({ color, label: "perles-grille", blocks: [perlesGrille(centres, deja, t, caseMm)], ulCount: 0, trait: { path: centres.length > 1 ? centres : [centres[0]!, centres[0]!], r: t / 2 } });
  }

  cross(color: string, path: Pt[], cell = 3.2, label = "croix") {
    if (path.length < 2) return;
    this.add({ color, label, blocks: [crossChain(path, cell)], ulCount: 0 });
  }

  /** Regroupe les couleurs sans casser la superposition : un élément ne peut passer avant
   *  un élément d'une autre couleur qu'il chevauche (grille d'occupation de 1 mm). */
  order() {
    // Atelier compris : le graphe de chevauchement ci-dessous garantit qu'un élément ne passe jamais avant
    // un élément d'une autre couleur qu'il recouvre. On regroupe donc les fils sans casser les superpositions.
    const cells = this.ops.map((op) => {
      const s = new Set<string>();
      for (const b of op.blocks) for (const p of resample(b, 0.8)) s.add(`${Math.floor(p[0])},${Math.floor(p[1])}`);
      return s;
    });
    const n = this.ops.length;
    const preds: Set<number>[] = this.ops.map(() => new Set());
    for (let j = 0; j < n; j++)
      for (let i = 0; i < j; i++) {
        if (this.ops[i]!.color === this.ops[j]!.color) continue;
        if (this.sansChevauchement) continue;
        // Deux traits fins qui se croisent (échelons, maillons) : l'ordre ne se voit qu'au croisement, il ne justifie pas un changement de fil.
        if (!this.ops[i]!.poly && !this.ops[j]!.poly) continue;
        const [a, b] = cells[i]!.size < cells[j]!.size ? [cells[i]!, cells[j]!] : [cells[j]!, cells[i]!];
        // Un simple contact (bouts de maillons qui se touchent) ne fixe pas l'ordre : seul un vrai recouvrement compte.
        const seuil = Math.max(3, Math.ceil(a.size * 0.12));
        let communs = 0;
        // Un remplissage ne recouvre jamais un contour fin d'une autre couleur : le remplissage passe dessous.
        const dessous = this.ops[j]!.poly && !this.ops[i]!.poly ? [j, i] : [i, j];
        for (const c of a) if (b.has(c) && ++communs >= seuil) { preds[dessous[1]!]!.add(dessous[0]!); break; }
      }
    const done = new Set<number>();
    const seq: number[] = [];
    let cur: string | null = null;
    let fin: Pt | null = null;
    let traces: { path: Pt[]; r: number }[] = [];
    while (seq.length < n) {
      const avail: number[] = [];
      for (let k = 0; k < n; k++) if (!done.has(k) && [...preds[k]!].every((p) => done.has(p))) avail.push(k);
      // sécurité : en cas de contraintes circulaires, on débloque l'élément le moins contraint
      if (!avail.length) {
        let m = -1, mv = Infinity;
        for (let k = 0; k < n; k++) if (!done.has(k)) { const v = [...preds[k]!].filter((p) => !done.has(p)).length; if (v < mv) { mv = v; m = k; } }
        preds[m]!.clear(); avail.push(m);
      }
      // même fil : on prend l'objet dont le départ est le plus proche de l'endroit où l'aiguille s'est arrêtée (moins de sauts et de coupes)
      const memes = avail.filter((a) => this.ops[a]!.color === cur);
      let k: number | undefined;
      if (memes.length && fin) {
        let bd = Infinity;
        let inv = false;
        // Coût d'un raccord : sa longueur, presque nulle s'il repasse sur un trait de ce fil déjà brodé
        // (invisible, sans coupe). Au-delà de 3 mm à découvert, le raccord coûte une coupe.
        const recents = traces.slice(-40);
        const cache = (a: Pt, b: Pt) => recents.length > 0 && resample([a, b], 0.5).every((p) => recents.some((t) => procheTrait(p, t)));
        const cout = (p: Pt) => { const d = dist(fin!, p); return d <= 3 ? d : d < 25 && cache(fin!, p) ? d * 0.1 : d + 20; };
        const options: [number, boolean, number][] = [];
        for (const a of memes) {
          const o = this.ops[a]!, b0 = o.blocks[0], i0 = o.inverse?.[0];
          if (b0 && b0[0]) options.push([a, false, dist(fin, b0[0])]);
          if (i0 && i0[0]) options.push([a, true, dist(fin, i0[0])]);
        }
        options.sort((x, y) => x[2] - y[2]);
        for (const [a, iv] of options.slice(0, 12)) {
          const o = this.ops[a]!, p0 = (iv ? o.inverse![0]! : o.blocks[0]!)[0]!;
          const c = cout(p0);
          if (c < bd) { bd = c; k = a; inv = iv; }
        }
        if (k !== undefined && inv) { const o = this.ops[k]!; [o.blocks, o.inverse] = [o.inverse!, o.blocks]; }
      } else k = memes[0];
      // repères de découpage (morceaux d'un grand motif) : brodés en tout premier pour caler le cadre
      if (k === undefined) k = avail.find((a) => this.ops[a]!.color === "#e5484d");
      if (k === undefined) {
        // Changement de fil : on choisit le fil qu'on peut broder le plus complètement d'une traite
        // (simulation : tous ses éléments dont les dessous sont déjà faits, en cascade). Moins de retours au même fil.
        const reste = new Map<string, number>();
        for (let x = 0; x < n; x++) if (!done.has(x)) reste.set(this.ops[x]!.color, (reste.get(this.ops[x]!.color) ?? 0) + 1);
        let bestC: string | null = null, bestScore = -1;
        for (const c of new Set(avail.map((a) => this.ops[a]!.color))) {
          const fait = new Set(done);
          let nb = 0, progres = true;
          while (progres) {
            progres = false;
            for (let x = 0; x < n; x++)
              if (!fait.has(x) && this.ops[x]!.color === c && [...preds[x]!].every((q) => fait.has(q))) { fait.add(x); nb++; progres = true; }
          }
          const score = nb / reste.get(c)! + nb / (n * 10);
          if (score > bestScore) { bestScore = score; bestC = c; }
        }
        k = avail.find((a) => this.ops[a]!.color === bestC)!;
      }
      if (this.ops[k]!.color !== cur) traces = [];
      seq.push(k); done.add(k); cur = this.ops[k]!.color;
      { const tr = this.ops[k]!.trait; if (tr) traces.push(tr); }
      const bl = this.ops[k]!.blocks; const lb = bl[bl.length - 1]; fin = lb && lb.length ? lb[lb.length - 1]! : fin;
    }
    this.ops = seq.map((k) => this.ops[k]!);
  }

  build(): Pattern {
    this.order();
    const st: Stitch[] = [];
    const threads: string[] = [];
    let last: Pt | null = null, prev: Pt | null = null, cur: string | null = null;
    const S = (p: Pt, c: Cmd = STITCH) => st.push([p[0] * 10, p[1] * 10, c]);
    const lock = (p: Pt, q: Pt) => {
      const L = dist(p, q) || 1;
      // point d'arrêt : aller-retour de 0,8 mm sans repiquer plusieurs fois le même trou
      const u: Pt = [((q[0] - p[0]) / L) * 0.8, ((q[1] - p[1]) / L) * 0.8];
      for (const f of [1, 0.4, 1, 0]) Sc([p[0] + u[0] * f, p[1] + u[1] * f]);
    };
    let piqures: Piqures = new Map();
    // point compté : arrêts et déplacements passent aussi par le compteur de piqûres (jamais plus de 5 au même endroit)
    const Sc = (p: Pt) => { if (autour(piqures, p) > MAX_PIQURES) return; const k = caseDe(p); piqures.set(k, (piqures.get(k) ?? 0) + 1); S(p); };
    let nVoyages = 0;
    let traits: { path: Pt[]; r: number }[] = []; // traits déjà brodés de la couleur en cours (on peut voyager le long)
    let couverts: Poly[] = []; // zones remplies de la couleur en cours (on peut voyager dessus sans que ça se voie)
    // Wilcom : un déplacement peut aussi passer sous ce qui sera brodé PLUS TARD par-dessus (remplissage ou satin
    // d'un fil quelconque) ; il est alors recouvert et invisible, sans coupe ni point d'arrêt.
    const caches = this.ops.map((o) => {
      const plein = o.poly && o.blocks.length > o.ulCount ? o.poly : null;
      const tr = o.trait && o.trait.r >= 0.5 ? o.trait : null;
      if (!plein && !tr) return null;
      const pts = plein ? plein.outer : tr!.path, m = plein ? 0 : tr!.r;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
      return { plein, tr, b: [x0 - m, y0 - m, x1 + m, y1 + m] as const };
    });
    const sousFutur = (oi: number, a: Pt, b: Pt) => {
      const bx0 = Math.min(a[0], b[0]), bx1 = Math.max(a[0], b[0]), by0 = Math.min(a[1], b[1]), by1 = Math.max(a[1], b[1]);
      const cand: NonNullable<(typeof caches)[number]>[] = [];
      for (let j = oi + 1; j < caches.length; j++) { const c = caches[j]; if (c && c.b[0] <= bx1 && c.b[2] >= bx0 && c.b[1] <= by1 && c.b[3] >= by0) cand.push(c); }
      if (!cand.length) return false;
      return resample([a, b], 0.5).every((p) => cand.some((c) => (c.plein ? inPoly(p, c.plein) : procheTrait(p, c.tr!))));
    };
    for (const [oi, op] of this.ops.entries()) {
      if (op.color !== cur) {
        piqures = new Map(); couverts = []; traits = [];
        if (cur !== null && last && prev) { lock(last, prev); st.push([last[0] * 10, last[1] * 10, TRIM]); st.push([last[0] * 10, last[1] * 10, COLOR_CHANGE]); last = null; }
        threads.push(op.color); cur = op.color;
      }
      // remplissage : blocs enchaînés au plus proche (sens inversible) pour limiter les déplacements
      if (op.poly && op.blocks.length > 2) {
        const tri = (bs: Pt[][], from: Pt | null) => {
          const reste = bs.slice(), out: Pt[][] = [];
          let pos = from;
          while (reste.length) {
            let bi = 0, inv = false, bd = Infinity;
            reste.forEach((b, i) => {
              if (!pos) { bd = 0; return; }
              const d0 = dist(pos, b[0]!), d1 = dist(pos, b[b.length - 1]!);
              if (d0 < bd) { bd = d0; bi = i; inv = false; }
              if (d1 < bd) { bd = d1; bi = i; inv = true; }
            });
            const b = reste.splice(bi, 1)[0]!;
            const bb = inv ? b.slice().reverse() : b;
            out.push(bb); pos = bb[bb.length - 1]!;
          }
          return out;
        };
        const ul = tri(op.blocks.slice(0, op.ulCount), last);
        const fl = tri(op.blocks.slice(op.ulCount), ul.length ? ul[ul.length - 1]!.at(-1)! : last);
        op.blocks = [...ul, ...fl];
      }
      op.blocks.forEach((b0, bi) => {
        // point de croix : jamais redécoupé (sinon chaque branche repasse par le centre de la croix)
        const croix = op.label.startsWith("croix");
        const r = !croix && pathLen(b0) ? resample(b0, 4.5) : b0;
        const b = croix ? r : nettoyerBloc(r, piqures);
        if (b.length < 2) return;
        const p0 = b[0]!;
        let tie = true;
        if (last) {
          const d = dist(last, p0);
          // déplacement caché : à l'intérieur de la zone en cours (couvert par les rangs suivants ou noyé dans la nappe), ou par-dessus une zone de même fil déjà brodée
          const sousRemplissage = op.poly && bi > 0 && resample([last, p0], 0.5).every((p) => inPoly(p, op.poly!));
          const surBrode = !sousRemplissage && d < 25 && (couverts.length > 0 || traits.length > 0) &&
            resample([last, p0], 0.5).every((p) => couverts.some((q) => inPoly(p, q)) || traits.some((t) => procheTrait(p, t)));
          const futur = !sousRemplissage && !surBrode && d > 3 && d < 15 && sousFutur(oi, last, p0);
          const hidden = d > 0.2 && d < 25 && (sousRemplissage || surBrode || futur);
          const chemin = !hidden && d > 2 && op.poly && bi > 0 && d < 80 ? cheminDans(op.poly, last, p0) : null;
          // Wilcom : un raccord de moins de 3 mm reste généralement invisible ; on garde 2 mm, prudent pour les fils contrastés.
          if (d <= 3) tie = false;
          else if (chemin) { for (const p of echantillonner(chemin, 3, (nVoyages++ * 0.37) % 1)) Sc(p); tie = false; }
          else if (hidden) { for (const p of resample([last, p0], 3).slice(1, -1)) Sc(p); tie = false; }
          else { lock(last, prev ?? last); st.push([last[0] * 10, last[1] * 10, TRIM]); S(p0, JUMP); }
        } else S(p0, JUMP);
        S(p0);
        if (tie) lock(p0, b[1] ?? p0);
        for (let i = 1; i < b.length; i++) S(b[i]!);
        last = b[b.length - 1]!; prev = b[b.length - 2] ?? last;
      });
      if (op.poly && op.blocks.length > op.ulCount) couverts.push(op.poly);
      if (op.trait) traits.push(op.trait);
    }
    if (last && prev) { lock(last, prev); st.push([last[0] * 10, last[1] * 10, TRIM]); }
    if (this.ordreAtelier && (!st.some(s => s[2] === STITCH) || st.length > 90000)) throw Error("Motif vide ou trop dense : réduisez la zone à numériser.");
    const pattern = normalize({ stitches: st, threads, name: this.name, fabric: this.fabric });
    const fini = this.ordreAtelier ? sécuriserAtelier(pattern) : pattern;
    return { ...fini, stitches: desempiler(fini.stitches) };
  }
}

/** Jamais plus de 6 piqûres dans un même carré de 0,4 mm pour un fil : au-delà, nœud sous le tissu
 *  et aiguille cassée (pointes de satin, petits éléments). La piqûre en trop est sautée : le point voisin
 *  s'allonge à peine. Même grille que le contrôle machine de la visionneuse. */
export function desempiler(st: Stitch[]): Stitch[] {
  let cases = new Map<number, number>();
  const out: Stitch[] = [];
  st.forEach((s, i) => {
    const [x, y, c] = s;
    if (c === COLOR_CHANGE) cases = new Map();
    if (c === STITCH) {
      const k = (Math.floor(x / 4) * 73856093) ^ (Math.floor(y / 4) * 19349663);
      const n = cases.get(k) ?? 0;
      const suivant = st[i + 1];
      // on garde toujours la dernière piqûre avant une coupe ou un saut (le point d'arrêt doit finir sur place)
      if (n >= 6 && suivant && suivant[2] === STITCH) return;
      cases.set(k, n + 1);
    }
    out.push(s);
  });
  return out;
}

/** Dernier contrôle sur les coordonnées réelles (0,1 mm), après arrondi machine.
 *  Le nettoyage flottant d'un bloc ne voit pas les collisions après arrondi,
 *  ni les points d'arrêt rajoutés par l'assembleur. Préserve les trajets et
 *  ne déplace une piqûre que dans un voisinage de 0,28 mm.
 *  Ne s'applique pas au moteur historique.
 */
export function sécuriserAtelier(pattern: Pattern): Pattern {
  const st = pattern.stitches, out: Stitch[] = [];
  const cartes = new Map<string, Map<string, number>>();
  let ci = 0, x = 0, y = 0, prev: Pt | null = null;
  const offsets: Pt[] = [];
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) offsets.push([dx, dy]);
  offsets.sort((a,b) => Math.hypot(...a)-Math.hypot(...b));
  const cell = (p: Pt) => `${Math.floor(p[0]/4)},${Math.floor(p[1]/4)}`;
  const jump = (tx:number,ty:number) => {
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(tx-x),Math.abs(ty-y))/115));
    const ox=x,oy=y;
    for(let k=1;k<=n;k++){x=Math.round(ox+(tx-ox)*k/n);y=Math.round(oy+(ty-oy)*k/n);out.push([x,y,JUMP]);}
  };
  // Le filtre peut retirer une partie d'un ancien nœud. Refaire, si nécessaire,
  // un vrai aller-retour court avant la coupe, dans le fil déjà brodé.
  const reparerArret = () => {
    const derniers: Pt[] = [];
    for(let j=out.length-1;j>=0 && derniers.length<4;j--){
      const q=out[j]!;if(q[2]!==STITCH)break;derniers.push([q[0],q[1]]);
    }
    if(!derniers.length)return;
    const etendue=Math.max(...derniers.map(q=>Math.hypot(q[0]-x,q[1]-y)));
    if(derniers.length>=3 && etendue<=20)return;
    const fil=pattern.threads[ci]??String(ci);
    const occ=cartes.get(fil)!;
    const origine:Pt=[x,y], q=derniers[1]??[x-8,y];
    const angle=Math.atan2(q[1]-y,q[0]-x);
    // Essaie d'abord l'axe du dernier segment déjà brodé ; déviation modeste.
    for(const delta of [0,Math.PI/12,-Math.PI/12,Math.PI/6,-Math.PI/6,Math.PI/3,-Math.PI/3,Math.PI]){
      const t=angle+delta,ux=Math.cos(t),uy=Math.sin(t),nx=-uy,ny=ux;
      const ajout:Pt[]=[], tmp=new Map<string,number>();
      let pos=origine;
      for(const [u,v] of [[8,0],[1,1],[8,-1],[0,-1]] as Pt[]){
        const cible:Pt=[Math.round(origine[0]+u*ux+v*nx),Math.round(origine[1]+u*uy+v*ny)];
        let choisi:Pt|undefined;
        for(const [dx,dy] of offsets){
          const p:Pt=[cible[0]+dx,cible[1]+dy],d=Math.hypot(p[0]-pos[0],p[1]-pos[1]);
          const k=cell(p);
          if(d>=4 && d<=12 && (occ.get(k)??0)+(tmp.get(k)??0)<5){choisi=p;break;}
        }
        if(!choisi)break;
        const k=cell(choisi);tmp.set(k,(tmp.get(k)??0)+1);ajout.push(choisi);pos=choisi;
      }
      if(ajout.length!==4)continue;
      for(const [k,n] of tmp)occ.set(k,(occ.get(k)??0)+n);
      for(const p of ajout){x=p[0];y=p[1];out.push([x,y,STITCH]);}
      return;
    }
    throw Error("Atelier : impossible de placer un point d'arrêt sûr. Agrandissez le motif.");
  };
  for(let i=0;i<st.length;i++){
    const [sx,sy,c]=st[i]!;
    if(c===JUMP){jump(sx,sy);prev=null;continue;}
    if(c!==STITCH){
      if(c===TRIM || c===COLOR_CHANGE)reparerArret();
      out.push([x,y,c]);prev=null;
      if(c===COLOR_CHANGE)ci++;
      continue;
    }
    const fil=pattern.threads[ci]??String(ci);
    let occ=cartes.get(fil);if(!occ){occ=new Map();cartes.set(fil,occ);}
    const next=st[i+1]?.[2]===STITCH?st[i+1]!:null;
    const good=(p:Pt)=> {
      const d=Math.hypot(p[0]-x,p[1]-y);
      return (!prev || d>=4) && d<=45.5 && (occ!.get(cell(p))??0)<5 &&
        (!next || Math.hypot(p[0]-next[0],p[1]-next[1])<=48);
    };
    let q:Pt|undefined;
    for(const [dx,dy] of offsets){const p:Pt=[sx+dx,sy+dy];if(good(p)){q=p;break;}}
    if(!q){
      // Une piqûre redondante peut être supprimée si le trajet reste court.
      // Sinon on refuse le fichier plutôt que de coudre une longue diagonale.
      if(prev && (!next || Math.hypot(next[0]-x,next[1]-y)<=43))continue;
      throw Error("Atelier : trajet trop dense ou trop long pour la machine. Agrandissez le motif.");
    }
    const k=cell(q);occ.set(k,(occ.get(k)??0)+1);
    x=q[0];y=q[1];out.push([x,y,STITCH]);prev=q;
  }
  return {...pattern,stitches:out};
}

/** Points intermédiaires tous les `pas` mm le long du chemin, avec un décalage de phase (évite de repiquer les mêmes trous). */
function echantillonner(ch: Pt[], pas: number, phase: number): Pt[] {
  const fin = resample(ch, 0.1), L = pathLen(fin), out: Pt[] = [];
  let cible = pas * (0.5 + phase * 0.5), acc = 0;
  for (let i = 1; i < fin.length && cible < L - 0.8; i++) {
    acc += dist(fin[i - 1]!, fin[i]!);
    if (acc >= cible) { out.push(fin[i]!); cible += pas; }
  }
  return out;
}

const grilles = new WeakMap<Poly, { x0: number; y0: number; nx: number; ny: number; dedans: Uint8Array }>();
const PAS_G = 0.5;
/** Chemin de déplacement qui reste dans la zone (contourne trous et creux) : BFS sur une grille de 0,5 mm. */
function cheminDans(poly: Poly, a: Pt, b: Pt): Pt[] | null {
  let g = grilles.get(poly);
  if (!g) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly.outer) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const nx = Math.ceil((x1 - x0) / PAS_G) + 1, ny = Math.ceil((y1 - y0) / PAS_G) + 1;
    if (nx * ny > 400000) return null;
    const dedans = new Uint8Array(nx * ny);
    // remplissage par balayage (pair-impair) : rapide même pour les grandes zones
    const anneaux = [poly.outer, ...poly.holes];
    for (let j = 0; j < ny; j++) {
      const y = y0 + j * PAS_G, xs: number[] = [];
      for (const r of anneaux) for (let k = 0; k < r.length; k++) {
        const a = r[k]!, b = r[(k + 1) % r.length]!;
        if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k]! - x0) / PAS_G)), i1 = Math.min(nx - 1, Math.floor((xs[k + 1]! - x0) / PAS_G));
        for (let i = i0; i <= i1; i++) dedans[j * nx + i] = 1;
      }
    }
    g = { x0, y0, nx, ny, dedans };
    grilles.set(poly, g);
  }
  const { x0, y0, nx, ny, dedans } = g;
  const cel = (p: Pt) => {
    const i = Math.round((p[0] - x0) / PAS_G), j = Math.round((p[1] - y0) / PAS_G);
    let best = -1, bd = Infinity;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || !dedans[jj * nx + ii]) continue;
      const dd = di * di + dj * dj;
      if (dd < bd) { bd = dd; best = jj * nx + ii; }
    }
    return best;
  };
  const s0 = cel(a), s1 = cel(b);
  if (s0 < 0 || s1 < 0) return null;
  const prec = new Int32Array(nx * ny).fill(-1);
  prec[s0] = s0;
  const file = [s0];
  for (let h = 0; h < file.length && prec[s1]! < 0; h++) {
    const c = file[h]!, ci = c % nx, cj = (c - ci) / nx;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ci + di, jj = cj + dj, k = jj * nx + ii;
      if ((di || dj) && ii >= 0 && jj >= 0 && ii < nx && jj < ny && dedans[k] && prec[k]! < 0) { prec[k] = c; file.push(k); }
    }
  }
  if (prec[s1]! < 0) return null;
  const pts: Pt[] = [];
  for (let c = s1; ; c = prec[c]!) { const ci = c % nx; pts.push([x0 + ci * PAS_G, y0 + ((c - ci) / nx) * PAS_G]); if (c === s0) break; }
  pts.reverse();
  const ch = simplify([a, ...pts, b], 0.3);
  return pathLen(ch) < dist(a, b) * 3 + 10 ? ch : null;
}

function procheTrait(p: Pt, t: { path: Pt[]; r: number }) {
  for (let i = 1; i < t.path.length; i++) {
    const a = t.path[i - 1]!, b = t.path[i]!;
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9;
    const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
    if (Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy) <= t.r * 0.8) return true;
  }
  return false;
}

/** Règles de production, appliquées à chaque bloc avant écriture, pour éviter casses de fil et nœuds (« nids d'oiseau ») :
 *  1. aucun point plus court que 0,4 mm : l'aiguille repiquerait presque dans le même trou, le fil s'use et casse ;
 *  2. jamais plus de 4 piqûres d'un même fil dans un carré de 0,4 mm : l'empilement fait des nœuds et casse l'aiguille ;
 *  3. aucun point plus long que 4,5 mm dans un remplissage ou un contour (découpage automatique).
 *  Le point de croix, qui partage volontairement ses trous d'angle, est exempté. Les points d'arrêt ne passent pas par ici. */
export const MIN_POINT_MM = 0.4, CASE_MM = 0.2, MAX_PIQURES = 5;
export type Piqures = Map<number, number>;
const cle = (i: number, j: number) => i * 73856093 ^ j * 19349663;
const caseDe = (p: Pt) => cle(Math.floor(p[0] / CASE_MM), Math.floor(p[1] / CASE_MM));
/** Piqûres déjà faites autour du point (fenêtre de 0,6 mm, indépendante de tout quadrillage). */
function autour(piqures: Piqures, p: Pt) {
  const i = Math.floor(p[0] / CASE_MM), j = Math.floor(p[1] / CASE_MM);
  let n = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) n += piqures.get(cle(i + di, j + dj)) ?? 0;
  return n;
}
export function nettoyerBloc(b: Pt[], piqures: Piqures): Pt[] {
  if (b.length < 2) return b;
  const out: Pt[] = [b[0]!];
  piqures.set(caseDe(b[0]!), (piqures.get(caseDe(b[0]!)) ?? 0) + 1);
  for (let i = 1; i < b.length; i++) {
    const p = b[i]!, dernier = i === b.length - 1;
    if (!dernier && dist(p, out[out.length - 1]!) < MIN_POINT_MM) continue;
    const k = caseDe(p);
    if (!dernier && autour(piqures, p) >= MAX_PIQURES) continue;
    piqures.set(k, (piqures.get(k) ?? 0) + 1);
    out.push(p);
  }
  // le dernier point ne doit pas non plus être trop proche de l'avant-dernier
  if (out.length > 2 && dist(out[out.length - 1]!, out[out.length - 2]!) < MIN_POINT_MM) out.splice(out.length - 2, 1);
  return out;
}

/** Arrondit au 0,1 mm, recentre sur l'origine, découpe les sauts > 12 mm (limite DST), ajoute la fin. */
export function normalize(p: Pattern, maxMove = 120): Pattern {
  const xs = p.stitches.map((s) => s[0]), ys = p.stitches.map((s) => s[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const out: Stitch[] = [];
  let x = 0, y = 0;
  for (const [sx, sy, c] of p.stitches) {
    const tx = Math.round(sx - cx), ty = Math.round(sy - cy);
    if (c === STITCH || c === JUMP) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(tx - x), Math.abs(ty - y)) / maxMove));
      const cmd: Cmd = c === STITCH && n > 1 ? STITCH : c;
      for (let i = 1; i <= n; i++) out.push([Math.round(x + ((tx - x) * i) / n), Math.round(y + ((ty - y) * i) / n), i < n && c === JUMP ? JUMP : cmd]);
      x = tx; y = ty;
    } else out.push([x, y, c]);
  }
  out.push([x, y, END]);
  return { ...p, stitches: out };
}

export function stats(p: Pattern) {
  let points = 0, sauts = 0, coupes = 0, cc = 0, max = 0;
  let px: number | null = null, py = 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y, c] of p.stitches) {
    if (c === STITCH) {
      points++;
      if (px !== null) max = Math.max(max, Math.hypot(x - px, y - py) / 10);
      px = x; py = y;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    } else {
      px = null;
      if (c === JUMP) sauts++; else if (c === TRIM) coupes++; else if (c === COLOR_CHANGE) cc++;
    }
  }
  return {
    points, sauts, coupes, changements_couleur: cc,
    largeur_mm: Math.round(x1 - x0) / 10, hauteur_mm: Math.round(y1 - y0) / 10,
    point_max_mm: Math.round(max * 100) / 100,
    duree_min: Math.round(points / 700),
    fils: [...new Set(p.threads)], ordre_aiguilles: p.threads,
  };
}
