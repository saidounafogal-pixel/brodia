/** Écriture des fichiers machine. DST (Tajima, machines chinoises) et EXP (Melco).
 *  Encodage identique à pyembroidery (référence open source). */
import { type Pattern, STITCH, JUMP, TRIM, COLOR_CHANGE, END } from "./design";

function bit(b: number) { return 1 << b; }

export function dstRecord(x: number, y: number, kind: number): number[] {
  y = -y;
  let b0 = 0, b1 = 0, b2 = 0;
  if (kind === END) return [0, 0, 0b11110011];
  if (kind === COLOR_CHANGE) return [0, 0, 0b11000011];
  if (kind === JUMP) b2 |= bit(7);
  b2 |= bit(0) | bit(1);
  if (x > 40) { b2 |= bit(2); x -= 81; } if (x < -40) { b2 |= bit(3); x += 81; }
  if (x > 13) { b1 |= bit(2); x -= 27; } if (x < -13) { b1 |= bit(3); x += 27; }
  if (x > 4) { b0 |= bit(2); x -= 9; } if (x < -4) { b0 |= bit(3); x += 9; }
  if (x > 1) { b1 |= bit(0); x -= 3; } if (x < -1) { b1 |= bit(1); x += 3; }
  if (x > 0) { b0 |= bit(0); x -= 1; } if (x < 0) { b0 |= bit(1); x += 1; }
  if (y > 40) { b2 |= bit(5); y -= 81; } if (y < -40) { b2 |= bit(4); y += 81; }
  if (y > 13) { b1 |= bit(5); y -= 27; } if (y < -13) { b1 |= bit(4); y += 27; }
  if (y > 4) { b0 |= bit(5); y -= 9; } if (y < -4) { b0 |= bit(4); y += 9; }
  if (y > 1) { b1 |= bit(7); y -= 3; } if (y < -1) { b1 |= bit(6); y += 3; }
  if (y > 0) { b0 |= bit(7); y -= 1; } if (y < 0) { b0 |= bit(6); y += 1; }
  if (x !== 0 || y !== 0) throw new Error("Déplacement DST hors limite");
  return [b0, b1, b2];
}

const pad = (v: number, w: number) => String(Math.abs(Math.round(v))).padStart(w, " ");

export function writeDST(p: Pattern): Uint8Array {
  const st = p.stitches;
  const xs = st.map((s) => s[0]), ys = st.map((s) => s[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const nColor = st.filter((s) => s[2] === COLOR_CHANGE).length;
  const lastS = st[st.length - 1]!;
  const body: number[] = [];
  let xx = 0, yy = 0, count = 0;
  for (const [x, y, c] of st) {
    const dx = Math.round(x - xx), dy = Math.round(y - yy);
    xx += dx; yy += dy;
    if (c === TRIM) {
      // coupe = 3 sauts (convention Tajima) : +2, -4, +2
      body.push(...dstRecord(2, 2, JUMP), ...dstRecord(-4, -4, JUMP), ...dstRecord(2, 2, JUMP));
      count += 3;
    } else { body.push(...dstRecord(dx, dy, c)); count++; }
  }
  const name = (p.name || "BrodIA").replace(/[^\x20-\x7e]/g, "_").slice(0, 16);
  const ax = Math.round(lastS[0]), ay = -Math.round(lastS[1]);
  const header =
    `LA:${name.padEnd(16, " ")}\r` + `ST:${String(count).padStart(7, " ")}\r` + `CO:${String(nColor).padStart(3, " ")}\r` +
    `+X:${pad(maxx, 5)}\r-X:${pad(minx, 5)}\r+Y:${pad(maxy, 5)}\r-Y:${pad(miny, 5)}\r` +
    `AX:${ax >= 0 ? "+" : "-"}${pad(ax, 5)}\rAY:${ay >= 0 ? "+" : "-"}${pad(ay, 5)}\r` +
    `MX:+${pad(0, 5)}\rMY:+${pad(0, 5)}\rPD:******\r`;
  const out = new Uint8Array(512 + body.length);
  out.fill(0x20, 0, 512);
  for (let i = 0; i < header.length; i++) out[i] = header.charCodeAt(i);
  out[header.length] = 0x1a;
  out.set(body, 512);
  return out;
}

export function writeEXP(p: Pattern): Uint8Array {
  const b: number[] = [];
  let xx = 0, yy = 0;
  for (const [x, y, c] of p.stitches) {
    const dx = Math.round(x - xx), dy = Math.round(y - yy);
    xx += dx; yy += dy;
    if (c === STITCH) b.push(dx & 0xff, -dy & 0xff);
    else if (c === JUMP) b.push(0x80, 0x04, dx & 0xff, -dy & 0xff);
    else if (c === TRIM) b.push(0x80, 0x80, 0x07, 0x00);
    else if (c === COLOR_CHANGE) b.push(0x80, 0x01, 0x00, 0x00);
  }
  return new Uint8Array(b);
}
