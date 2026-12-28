// The resonances of a body of any outline, computed on a grid: the standing waves of the air inside it
// (the Helmholtz equation with hard walls) and of its top plate (a thin, even plate held simply at its
// edge, whose modes are the membrane's with their eigenvalues squared), and the one resonance of the air
// breathing through the hole (Helmholtz). The plate is isotropic and flat, with no arching, ribs,
// bass-bar or coupling between plate and air: shapes compare with one another, not with a real maker's.

import type { BodyModeSpec } from './fdstring.ts';

/** an outline: x across (0 the middle), y along (0 the neck's end … 1 the tail), both in body lengths */
export type Outline = [number, number][];

export interface BodyShape {
  outline: Outline;
  /** m */
  length: number;
  depth: number;
  /** radius of the sound hole, m */
  hole: number;
  /** what the top is (absent: wood) */
  top?: 'wood' | 'skin';
}

export interface FieldMode extends BodyModeSpec {
  kind: 'air' | 'plate';
  /** the standing wave over the grid's cells (0 outside), largest 1 */
  phi: Float32Array;
}

export interface Body {
  modes: FieldMode[];
  /** the air breathing through the hole */
  breath: BodyModeSpec;
  /** the grid the fields are on: cells across and along, their size (body lengths) and the left edge */
  nx: number;
  ny: number;
  d: number;
  x0: number;
  inside: Uint8Array;
}

/** where the bridge stands and the hole is (body lengths) */
export const BRIDGE_AT: [number, number] = [0.04, 0.64];
export const HOLE_AT: [number, number] = [0.09, 0.56];

/** a curve through the points (Catmull–Rom), for one side; the other is its mirror */
const curve = (p: Outline): Outline =>
  p.slice(0, -1).flatMap((b, i) => {
    const a = p[Math.max(0, i - 1)];
    const c = p[i + 1];
    const d = p[Math.min(p.length - 1, i + 2)];
    const at = (t: number, k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    return [0, 0.25, 0.5, 0.75].map((t): [number, number] => [Math.max(0, at(t, 0)), at(t, 1)]);
  });
const half = (pts: Outline): Outline => {
  const side = [...curve(pts), pts[pts.length - 1]];
  return [...side, ...side.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
};

export const OUTLINES: Record<string, Outline> = {
  violin: half([[0, 0], [0.13, 0.03], [0.235, 0.13], [0.22, 0.29], [0.19, 0.34], [0.155, 0.45], [0.16, 0.54], [0.22, 0.61], [0.29, 0.74], [0.28, 0.9], [0.17, 0.98], [0, 1]]),
  guitar: half([[0, 0], [0.14, 0.02], [0.27, 0.12], [0.28, 0.24], [0.2, 0.4], [0.24, 0.52], [0.36, 0.67], [0.38, 0.82], [0.28, 0.95], [0, 1]]),
  box: [[-0.25, 0], [0.25, 0], [0.25, 1], [-0.25, 1]],
  round: Array.from({ length: 32 }, (_, i): [number, number] => [0.5 * Math.sin((i * Math.PI) / 16), 0.5 - 0.5 * Math.cos((i * Math.PI) / 16)]),
  trapezoid: [[-0.12, 0], [0.12, 0], [0.4, 1], [-0.4, 1]],
  pear: half([[0, 0], [0.07, 0.04], [0.1, 0.25], [0.2, 0.5], [0.33, 0.72], [0.3, 0.9], [0.17, 0.98], [0, 1]]),
};

export function insideOutline(o: Outline, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const [xi, yi] = o[i];
    const [xj, yj] = o[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** the lowest `count` eigenpairs of −∇² on the cells (Dirichlet or Neumann edges): shift-inverted Lanczos
 *  with full reorthogonalisation over a banded Cholesky factor. (Of two modes of exactly one frequency, as
 *  on a perfect circle, only one may be found.) */
function eigen(cells: number[], nx: number, h: number, walls: boolean, count: number): { lambda: number; v: Float64Array }[] {
  const n = cells.length;
  const at = new Map(cells.map((c, i) => [c, i]));
  const near = cells.map((c) => [c % nx > 0 ? at.get(c - 1) : undefined, c % nx < nx - 1 ? at.get(c + 1) : undefined, at.get(c - nx), at.get(c + nx)].filter((i): i is number => i !== undefined));
  let bw = 1;
  near.forEach((ns, i) => ns.forEach((j) => (bw = Math.max(bw, i - j))));
  const shift = 10;
  const k = 1 / (h * h);
  // L[i][bw - (i - j)]
  const L = new Float64Array(n * (bw + 1));
  for (let i = 0; i < n; i++) {
    L[i * (bw + 1) + bw] = (walls ? near[i].length : 8 - near[i].length) * k + shift; // (held: still on the cell’s face)
    for (const j of near[i]) if (j < i) L[i * (bw + 1) + bw - (i - j)] = -k;
  }
  for (let i = 0; i < n; i++) {
    for (let j = Math.max(0, i - bw); j <= i; j++) {
      let s = L[i * (bw + 1) + bw - (i - j)];
      for (let q = Math.max(0, i - bw, j - bw); q < j; q++) s -= L[i * (bw + 1) + bw - (i - q)] * L[j * (bw + 1) + bw - (j - q)];
      L[i * (bw + 1) + bw - (i - j)] = i === j ? Math.sqrt(s) : s / L[j * (bw + 1) + bw];
    }
  }
  const solve = (b: Float64Array) => {
    const x = Float64Array.from(b);
    for (let i = 0; i < n; i++) {
      for (let q = Math.max(0, i - bw); q < i; q++) x[i] -= L[i * (bw + 1) + bw - (i - q)] * x[q];
      x[i] /= L[i * (bw + 1) + bw];
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let q = i + 1; q <= Math.min(n - 1, i + bw); q++) x[i] -= L[q * (bw + 1) + bw - (q - i)] * x[q];
      x[i] /= L[i * (bw + 1) + bw];
    }
    return x;
  };
  const dot = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += a[i] * b[i];
    return s;
  };
  const m = Math.min(n, count * 3);
  const V: Float64Array[] = [];
  const alpha: number[] = [];
  const beta: number[] = [];
  // a start with no symmetry, the same each time
  let v = Float64Array.from({ length: n }, (_, i) => Math.sin(12.9898 * (i + 1)) + 0.3);
  let norm = Math.sqrt(dot(v, v));
  v = v.map((x) => x / norm);
  for (let j = 0; j < m; j++) {
    V.push(v);
    const w = solve(v);
    alpha.push(dot(w, v));
    for (let pass = 0; pass < 2; pass++)
      for (const u of V) {
        const c = dot(w, u);
        for (let i = 0; i < n; i++) w[i] -= c * u[i];
      }
    norm = Math.sqrt(dot(w, w));
    if (norm < 1e-12) break;
    beta.push(norm);
    v = w.map((x) => x / norm);
  }
  // Jacobi rotations on the small tridiagonal matrix
  const s = V.length;
  const A = Array.from({ length: s }, () => new Float64Array(s));
  const E = Array.from({ length: s }, (_, i) => Float64Array.from({ length: s }, (_, j) => (i === j ? 1 : 0)));
  for (let i = 0; i < s; i++) {
    A[i][i] = alpha[i];
    if (i + 1 < s) A[i][i + 1] = A[i + 1][i] = beta[i];
  }
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0;
    for (let p = 0; p < s; p++)
      for (let q = p + 1; q < s; q++) {
        const apq = A[p][q];
        if (Math.abs(apq) < 1e-14) continue;
        off += apq * apq;
        const th = (A[q][q] - A[p][p]) / (2 * apq);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const sn = t * c;
        for (let r = 0; r < s; r++) {
          const a = A[r][p];
          const b = A[r][q];
          A[r][p] = c * a - sn * b;
          A[r][q] = sn * a + c * b;
          const e = E[r][p];
          const f = E[r][q];
          E[r][p] = c * e - sn * f;
          E[r][q] = sn * e + c * f;
        }
        for (let r = 0; r < s; r++) {
          const a = A[p][r];
          const b = A[q][r];
          A[p][r] = c * a - sn * b;
          A[q][r] = sn * a + c * b;
        }
      }
    if (off < 1e-20) break;
  }
  return Array.from({ length: s }, (_, i) => ({ theta: A[i][i], i }))
    .sort((a, b) => b.theta - a.theta)
    .slice(0, count)
    .map(({ theta, i }) => {
      const out = new Float64Array(n);
      for (let j = 0; j < s; j++) for (let c = 0; c < n; c++) out[c] += E[j][i] * V[j][c];
      return { lambda: Math.max(0, 1 / theta - shift), v: out };
    });
}

const SOUND = 343;
/** the plate's f = PLATE · λ (m²/s): h·c/(2π√12) for some 3 mm of spruce, between its grains */
const PLATE = 0.42;

export function makeBody(shape: BodyShape): Body {
  const { outline, length, depth, hole } = shape;
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const d = Math.max(spanX, spanY) / 40;
  const nx = Math.max(3, Math.ceil(spanX / d));
  const ny = Math.max(3, Math.ceil(spanY / d));
  const x0 = minX;
  const inside = new Uint8Array(nx * ny);
  const cells: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      if (insideOutline(outline, x0 + (i + 0.5) * d, minY + (j + 0.5) * d)) {
        inside[j * nx + i] = 1;
        cells.push(j * nx + i);
      }
  if (cells.length < 40) throw new Error('the outline is too small');
  /** the cell nearest a place */
  const nearest = ([x, y]: [number, number]) => {
    let best = 0;
    let bd = Infinity;
    cells.forEach((c, i) => {
      const dist = Math.hypot(x0 + ((c % nx) + 0.5) * d - x, minY + (Math.floor(c / nx) + 0.5) * d - y);
      if (dist < bd) {
        bd = dist;
        best = i;
      }
    });
    return best;
  };
  const bridge = nearest(BRIDGE_AT);
  const port = nearest(HOLE_AT);
  const h = d * length;
  const area = cells.length * h * h;
  const modes: FieldMode[] = [];
  const add = (kind: 'air' | 'plate', f: number, v: Float64Array) => {
    let peak = 0;
    for (const x of v) peak = Math.max(peak, Math.abs(x));
    if (!(peak > 0) || f < 40 || f > 9000) return;
    const phi = new Float32Array(nx * ny);
    cells.forEach((c, i) => (phi[c] = v[i] / peak));
    const at = (i: number) => phi[cells[i]];
    const mean = cells.reduce((a, c) => a + phi[c], 0) / cells.length;
    // the bridge drives a mode as far as it is from a still line there; a plate is heard by the air it
    // moves in all (and a little of the rest), the air inside by what of it is at the hole
    const g = kind === 'plate' ? at(bridge) * (3 * mean + 0.25 * at(port)) : 1.2 * at(bridge) * at(port) * Math.min(1, hole / 0.02);
    modes.push({ kind, f, q: kind === 'plate' ? 32 : 26, g, d: at(bridge), phi });
  };
  // a stretched skin is held by its tension, not its stiffness: its waves run at one speed (about 70 m/s)
  for (const e of eigen(cells, nx, h, false, 40)) add('plate', shape.top === 'skin' ? (70 * Math.sqrt(e.lambda)) / (2 * Math.PI) : PLATE * e.lambda, e.v);
  for (const e of eigen(cells, nx, h, true, 20)) add('air', (SOUND * Math.sqrt(e.lambda)) / (2 * Math.PI), e.v);
  modes.sort((a, b) => a.f - b.f);
  const breathF = (SOUND / (2 * Math.PI)) * Math.sqrt((Math.PI * hole * hole) / (area * depth * (0.004 + 1.7 * hole)));
  return { modes, breath: { f: breathF, q: 18, g: 0.9, d: 0 }, nx, ny, d, x0, inside };
}

/** the loudness of a bank of resonances, over the range an ear weighs most */
export function loudness(modes: BodyModeSpec[]): number {
  let sum = 0;
  for (let i = 0; i < 160; i++) {
    const f = 150 * (5000 / 150) ** (i / 159);
    let re = 0.06;
    let im = 0;
    for (const m of modes) {
      const r = f / m.f;
      const a = (1 - r * r) * m.q;
      const k = (m.g * r) / (a * a + r * r);
      re += k * r;
      im += k * a;
    }
    sum += re * re + im * im;
  }
  return Math.sqrt(sum / 160);
}

/** a standing trunk as a resonator: a beam held at the root, free at the crown, its bending modes
 *  f = (βₙ/h)² r/2 √(E/ρ) / 2π (green wood, E/ρ ≈ (4 km/s)²). Its slowest are far below hearing; the
 *  strings are tied a quarter of the way up. */
export function treeModes(height: number, radius: number): (BodyModeSpec & { beta: number })[] {
  const out: (BodyModeSpec & { beta: number })[] = [];
  for (let n = 1; out.length < 40 && n < 400; n++) {
    const beta = n === 1 ? 1.875 : n === 2 ? 4.694 : ((2 * n - 1) * Math.PI) / 2;
    const f = ((beta / height) ** 2 * (radius / 2) * 4000) / (2 * Math.PI);
    if (f < 40) continue;
    if (f > 7000) break;
    const at = treeShape(beta, 0.25);
    out.push({ f, q: 25, g: (at * 0.9) / (1 + f / 2500), d: at, beta });
  }
  return out;
}

/** a root-held beam's nth shape at height x (0 root … 1 crown), largest about 1 */
export function treeShape(beta: number, x: number): number {
  const b = beta * x;
  const s = (Math.cosh(beta) + Math.cos(beta)) / (Math.sinh(beta) + Math.sin(beta));
  // (for high modes cosh − sinh loses all its figures: the far form)
  if (beta > 12) return (Math.sin(b) - Math.cos(b) + Math.exp(-b) + Math.sin(beta) * Math.exp(b - beta)) / 2;
  return (Math.cosh(b) - Math.cos(b) - s * (Math.sinh(b) - Math.sin(b))) / 2;
}
