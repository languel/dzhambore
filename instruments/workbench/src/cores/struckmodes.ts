// The standing waves of things that are struck, computed on a grid and kept: bars (a beam of varying
// thickness), membranes, plates (thin, isotropic, free, simply held or clamped, of varying thickness) and
// stiff strings (in closed form). Each is its shapes and how their frequencies stand to one another; how
// high it sounds and how long it rings belong to the instrument (struck.ts).
//
// Bars and plates are discretised from their bending energy, so a free edge needs no condition of its own.
// The plate's cross terms follow Kirchhoff: D/2 ∫ (w_xx² + w_yy² + 2ν w_xx w_yy + 2(1−ν) w_xy²).

import { OUTLINES, insideOutline, type Outline } from './bodymodes.ts';

export interface Shape {
  /** 1: along a line (bar, string); 2: over a surface */
  dims: 1 | 2;
  /** grid nodes across and down (1 for a line) */
  nx: number;
  ny: number;
  /** which grid cells are part of it */
  inside: Uint8Array;
  /** each node's share of the mass (sums to 1) */
  share: Float32Array;
  /** ascending; only their ratios mean anything */
  freq: number[];
  /** wavenumber in units of 1/(half the width): for the air's load */
  wave: number[];
  /** shapes over the grid, mass-normalised: Σ share·φ² = 1 */
  phi: Float32Array[];
}

/** sparse symmetric matrix, row by row */
type Sparse = Map<number, number>[];
const sparse = (n: number): Sparse => Array.from({ length: n }, () => new Map<number, number>());

/** add weight·(Σ c_i u_i)² to the energy (the matrix gets weight·c cᵀ) */
function square(K: Sparse, weight: number, at: number[], c: number[]): void {
  for (let a = 0; a < at.length; a++) for (let b = 0; b < at.length; b++) K[at[a]].set(at[b], (K[at[a]].get(at[b]) ?? 0) + weight * c[a] * c[b]);
}
/** add the cross term 2·weight·(Σ c u)(Σ d u) */
function cross(K: Sparse, weight: number, at: number[], c: number[], bt: number[], d: number[]): void {
  for (let a = 0; a < at.length; a++)
    for (let b = 0; b < bt.length; b++) {
      K[at[a]].set(bt[b], (K[at[a]].get(bt[b]) ?? 0) + weight * c[a] * d[b]);
      K[bt[b]].set(at[a], (K[bt[b]].get(at[a]) ?? 0) + weight * c[a] * d[b]);
    }
}

/** eigenvalues and vectors of a symmetric tridiagonal matrix (diagonal d, off-diagonal e), QL with
 *  implicit shifts; z[k][i] is component k of vector i */
function tridiagonal(d: number[], e: number[]): { d: Float64Array; z: Float64Array[] } {
  const n = d.length;
  const D = Float64Array.from(d);
  const E = new Float64Array(n);
  for (let i = 0; i < n - 1; i++) E[i] = e[i];
  const z = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let l = 0; l < n; l++) {
    for (let iter = 0; iter < 60; iter++) {
      let m = l;
      for (; m < n - 1; m++) {
        const dd = Math.abs(D[m]) + Math.abs(D[m + 1]);
        if (Math.abs(E[m]) <= 1e-15 * dd) break;
      }
      if (m === l) break;
      let g = (D[l + 1] - D[l]) / (2 * E[l]);
      let r = Math.hypot(g, 1);
      g = D[m] - D[l] + E[l] / (g + (g >= 0 ? Math.abs(r) : -Math.abs(r)));
      let s = 1;
      let c = 1;
      let p = 0;
      let i = m - 1;
      for (; i >= l; i--) {
        const f = s * E[i];
        const b = c * E[i];
        E[i + 1] = r = Math.hypot(f, g);
        if (r === 0) {
          D[i + 1] -= p;
          E[m] = 0;
          break;
        }
        s = f / r;
        c = g / r;
        g = D[i + 1] - p;
        r = (D[i] - g) * s + 2 * c * b;
        p = s * r;
        D[i + 1] = g + p;
        g = c * r - b;
        for (let k = 0; k < n; k++) {
          const h = z[k][i + 1];
          z[k][i + 1] = s * z[k][i] + c * h;
          z[k][i] = c * z[k][i] - s * h;
        }
      }
      if (r === 0 && i >= l) continue;
      D[l] -= p;
      E[l] = g;
      E[m] = 0;
    }
  }
  return { d: D, z };
}

/** the lowest eigenpairs of K v = λ M v (M diagonal): shift-inverted Lanczos, fully reorthogonalised, over
 *  a banded Cholesky factor */
function lowest(K: Sparse, mass: Float64Array, count: number, shift: number): { lambda: number; v: Float64Array }[] {
  const n = K.length;
  const inv = mass.map((m) => 1 / Math.sqrt(m));
  let bw = 0;
  K.forEach((row, i) => row.forEach((_, j) => (bw = Math.max(bw, i - j))));
  const w = bw + 1;
  const L = new Float64Array(n * w);
  K.forEach((row, i) => row.forEach((v, j) => j <= i && (L[i * w + bw - (i - j)] = v * inv[i] * inv[j])));
  for (let i = 0; i < n; i++) L[i * w + bw] += shift;
  for (let i = 0; i < n; i++) {
    for (let j = Math.max(0, i - bw); j <= i; j++) {
      let s = L[i * w + bw - (i - j)];
      for (let q = Math.max(0, i - bw); q < j; q++) s -= L[i * w + bw - (i - q)] * L[j * w + bw - (j - q)];
      L[i * w + bw - (i - j)] = i === j ? Math.sqrt(s) : s / L[j * w + bw];
    }
  }
  const solve = (b: Float64Array) => {
    const x = Float64Array.from(b);
    for (let i = 0; i < n; i++) {
      for (let q = Math.max(0, i - bw); q < i; q++) x[i] -= L[i * w + bw - (i - q)] * x[q];
      x[i] /= L[i * w + bw];
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let q = i + 1; q <= Math.min(n - 1, i + bw); q++) x[i] -= L[q * w + bw - (q - i)] * x[q];
      x[i] /= L[i * w + bw];
    }
    return x;
  };
  const dot = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += a[i] * b[i];
    return s;
  };
  const m = Math.min(n, 2 * count + 40);
  const V: Float64Array[] = [];
  const alpha: number[] = [];
  const beta: number[] = [];
  let v = Float64Array.from({ length: n }, (_, i) => Math.sin(12.9898 * (i + 1)) + 0.3);
  let norm = Math.sqrt(dot(v, v));
  v = v.map((x) => x / norm);
  for (let j = 0; j < m; j++) {
    V.push(v);
    const u = solve(v);
    alpha.push(dot(u, v));
    for (let pass = 0; pass < 2; pass++)
      for (const q of V) {
        const c = dot(u, q);
        for (let i = 0; i < n; i++) u[i] -= c * q[i];
      }
    norm = Math.sqrt(dot(u, u));
    if (norm < 1e-12) break;
    beta.push(norm);
    v = u.map((x) => x / norm);
  }
  const T = tridiagonal(alpha, beta);
  return Array.from({ length: V.length }, (_, i) => i)
    .sort((a, b) => T.d[b] - T.d[a])
    .slice(0, count)
    .map((i) => {
      const out = new Float64Array(n);
      for (let j = 0; j < V.length; j++) {
        const c = T.z[j][i];
        const q = V[j];
        for (let p = 0; p < n; p++) out[p] += c * q[p];
      }
      for (let p = 0; p < n; p++) out[p] *= inv[p];
      return { lambda: Math.max(0, 1 / T.d[i] - shift), v: out };
    });
}

/** no two places on a real head or sheet weigh quite the same: this also parts the twin modes of a circle
 *  or a square, so that both are found (and they beat, as they do) */
const uneven = (i: number) => 1 + 0.004 * Math.sin(78.233 * (i + 1));

export interface BarSpec {
  ends: 'free' | 'clamped';
  /** an arch cut from under the middle: how deep (share of the thickness) and how wide (of the length) */
  depth: number;
  width: number;
}

export const BAR_NODES = 61;
export const thickness = (b: BarSpec, x: number): number => {
  const d = (x - 0.5) / (b.width / 2);
  return b.width > 0 && Math.abs(d) < 1 ? 1 - b.depth * (1 - d * d) : 1;
};

export function barShape(spec: BarSpec, count = 8): Shape {
  const n = BAR_NODES;
  const K = sparse(n);
  const mass = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = thickness(spec, i / (n - 1));
    mass[i] = t * (i === 0 || i === n - 1 ? 0.5 : 1);
    if (i > 0 && i < n - 1) square(K, t ** 3, [i - 1, i, i + 1], [1, -2, 1]);
  }
  // held at one end: no movement and no slope there
  const from = spec.ends === 'clamped' ? 1 : 0;
  if (from) square(K, 2, [1], [1]);
  const free = sparse(n - from);
  for (let i = from; i < n; i++) K[i].forEach((v, j) => j >= from && free[i - from].set(j - from, v));
  const total = mass.reduce((a, b) => a + b, 0);
  const m = mass.slice(from).map((x) => x / total);
  const scaled: Sparse = free.map((row) => new Map([...row].map(([j, v]) => [j, v / total])));
  const pairs = lowest(scaled, m, count + 2, (2 / n) ** 4).filter((p) => p.lambda > 1e-9).slice(0, count);
  return {
    dims: 1,
    nx: n,
    ny: 1,
    inside: new Uint8Array(n).fill(1),
    share: Float32Array.from(mass, (x) => x / total),
    freq: pairs.map((p) => Math.sqrt(p.lambda)),
    wave: pairs.map(() => 0),
    phi: pairs.map((p) => {
      const out = new Float32Array(n);
      out.set(p.v, from);
      return out;
    }),
  };
}

const archCache = new Map<string, BarSpec>();
/** the arch that puts a free bar's overtones where a tuner would (searched, then kept) */
export function tunedArch(ratios: number[]): BarSpec {
  const key = ratios.join();
  const kept = archCache.get(key);
  if (kept) return kept;
  const miss = (depth: number, width: number) => {
    const s = barShape({ ends: 'free', depth, width }, ratios.length + 1);
    return ratios.reduce((a, r, i) => a + Math.log(s.freq[i + 1] / s.freq[0] / r) ** 2 / (i + 1) ** 2, 0);
  };
  let best = { depth: 0.5, width: 0.5, err: Infinity };
  let span = [0.4, 0.4];
  for (let pass = 0; pass < 3; pass++) {
    const at = { ...best };
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const depth = Math.min(0.9, Math.max(0, at.depth + (i / 3) * span[0]));
        const width = Math.min(0.95, Math.max(0.15, at.width + (j / 3) * span[1]));
        const err = miss(depth, width);
        if (err < best.err) best = { depth, width, err };
      }
    span = [span[0] / 3.5, span[1] / 3.5];
  }
  const out: BarSpec = { ends: 'free', depth: best.depth, width: best.width };
  archCache.set(key, out);
  return out;
}

export interface SurfaceSpec {
  kind: 'membrane' | 'plate';
  /** disc, or one of the outlines, or drawn */
  outline: Outline | 'disc' | 'square';
  /** a plate's edge */
  edge?: 'free' | 'simple' | 'clamped';
  /** a membrane's loaded patch (the tabla's black): how many times heavier at the middle, how far out,
   *  and how it thins towards there (1 − (r/radius)^taper) */
  load?: { density: number; radius: number; taper: number };
  /** a gong's raised middle: its thickness, of the sheet's */
  boss?: number;
  /** held at the middle, as a cymbal on its stand */
  held?: boolean;
}

const POISSON = 0.3;
const DISC: Outline = Array.from({ length: 64 }, (_, i): [number, number] => [0.5 * Math.cos((i * Math.PI) / 32), 0.5 + 0.5 * Math.sin((i * Math.PI) / 32)]);
const SQUARE: Outline = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
export const outlineOf = (o: SurfaceSpec['outline']): Outline => (o === 'disc' ? DISC : o === 'square' ? SQUARE : o);

const surfaceCache = new Map<string, Shape>();

export function surfaceShape(spec: SurfaceSpec, count: number): Shape {
  const key = JSON.stringify([spec, count]);
  const kept = surfaceCache.get(key);
  if (kept) return kept;
  const outline = outlineOf(spec.outline);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY);
  const across = spec.kind === 'plate' ? 26 : 30;
  const d = span / across;
  const nx = Math.round((Math.max(...xs) - minX) / d) + 1;
  const ny = Math.round((Math.max(...ys) - minY) / d) + 1;
  // nodes on the edge of a plate belong to it; a membrane's edge is its frame and does not move
  const nudge = spec.kind === 'plate' ? 1e-4 : -1e-4;
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const inside = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = minX + i * d;
      const y = minY + j * d;
      if (insideOutline(outline, x + (cx - x) * nudge, y + (cy - y) * nudge)) inside[j * nx + i] = 1;
    }
  const has = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && inside[j * nx + i] === 1;
  const edge = (i: number, j: number) => !(has(i - 1, j) && has(i + 1, j) && has(i, j - 1) && has(i, j + 1));
  /** 0 at the middle, 1 at the rim of a round one */
  const radius = (i: number, j: number) => Math.hypot(minX + i * d - cx, minY + j * d - cy) / (span / 2);
  const thick = (i: number, j: number) => (spec.boss && radius(i, j) < 0.24 ? 1 + (spec.boss - 1) * Math.min(1, (0.24 - radius(i, j)) / 0.08) : 1);
  const dense = (i: number, j: number) => (spec.load ? 1 + (spec.load.density - 1) * Math.max(0, 1 - (radius(i, j) / spec.load.radius) ** spec.load.taper) : thick(i, j));

  const mass = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!has(i, j)) continue;
      // (the share of the four cells round it that are part of the sheet)
      let cells = 0;
      for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (has(i + a, j + b) && has(i + a + 1, j + b) && has(i + a, j + b + 1) && has(i + a + 1, j + b + 1)) cells++;
      const area = spec.kind === 'membrane' ? 1 : Math.max(0.25, cells / 4);
      mass[j * nx + i] = area * dense(i, j) * uneven(j * nx + i);
    }

  // the nodes that move
  const moving = new Int32Array(nx * ny).fill(-1);
  let n = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!has(i, j)) continue;
      if (spec.kind === 'plate' && spec.edge !== 'free' && edge(i, j)) continue;
      if (spec.held && radius(i, j) < 0.09) continue;
      moving[j * nx + i] = n++;
    }
  const full = sparse(nx * ny);
  const id = (i: number, j: number) => j * nx + i;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!has(i, j)) continue;
      if (spec.kind === 'membrane') {
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (has(i + a, j + b)) {
            if (a > 0 || b > 0) square(full, 1, [id(i, j), id(i + a, j + b)], [1, -1]);
          } else square(full, 1, [id(i, j)], [1]);
        }
        continue;
      }
      const D = thick(i, j) ** 3;
      const xx = has(i - 1, j) && has(i + 1, j) ? [id(i - 1, j), id(i, j), id(i + 1, j)] : null;
      const yy = has(i, j - 1) && has(i, j + 1) ? [id(i, j - 1), id(i, j), id(i, j + 1)] : null;
      const c = [1, -2, 1];
      if (xx && yy) {
        square(full, D, xx, c);
        square(full, D, yy, c);
        cross(full, D * POISSON, xx, c, yy, c);
      } else {
        // (along a free edge the moment across it is nothing: the curvature that is left counts 1 − ν²)
        if (xx) square(full, (D * (1 - POISSON * POISSON)) / 2, xx, c);
        if (yy) square(full, (D * (1 - POISSON * POISSON)) / 2, yy, c);
      }
      if (spec.edge === 'clamped' && edge(i, j)) {
        const inner = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => has(i + a, j + b) && !has(i - a, j - b));
        if (inner) square(full, D * 2, [id(i + inner[0], j + inner[1])], [1]);
      }
      if (has(i + 1, j) && has(i, j + 1) && has(i + 1, j + 1)) square(full, 2 * (1 - POISSON) * D, [id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)], [1, -1, -1, 1]);
    }
  const K = sparse(n);
  const M = new Float64Array(n);
  let total = 0;
  for (let c = 0; c < nx * ny; c++) total += mass[c];
  for (let c = 0; c < nx * ny; c++) {
    const a = moving[c];
    if (a < 0) continue;
    M[a] = mass[c] / total;
    full[c].forEach((v, o) => moving[o] >= 0 && K[a].set(moving[o], v / total));
  }
  const shift = (spec.kind === 'plate' ? (2 / across) ** 4 : (2 / across) ** 2) * 1;
  const pairs = lowest(K, M, count + 4, shift).filter((p) => p.lambda > (spec.kind === 'plate' ? 2e-7 : 1e-7)).slice(0, count);
  const half = across / 2;
  const shape: Shape = {
    dims: 2,
    nx,
    ny,
    inside,
    share: Float32Array.from(mass, (x) => x / total),
    freq: pairs.map((p) => (spec.kind === 'membrane' ? Math.sqrt(p.lambda) : p.lambda === 0 ? 0 : Math.sqrt(p.lambda))),
    wave: pairs.map((p) => (spec.kind === 'membrane' ? Math.sqrt(p.lambda) * half : 0)),
    phi: pairs.map((p) => {
      const out = new Float32Array(nx * ny);
      for (let c = 0; c < nx * ny; c++) if (moving[c] >= 0) out[c] = p.v[moving[c]];
      return out;
    }),
  };
  // (the Laplacian's λ goes as k²: a membrane's pitch as k, a plate's, from the fourth difference, as k²)
  surfaceCache.set(key, shape);
  return shape;
}

export const STRING_NODES = 65;
/** a stiff string held at both ends: sines, f_n = n f₀ √((1 + B n²)/(1 + B)) */
export function stringShape(B: number, count: number): Shape {
  const n = STRING_NODES;
  const share = Float32Array.from({ length: n }, (_, i) => (i === 0 || i === n - 1 ? 0.5 : 1) / (n - 1));
  return {
    dims: 1,
    nx: n,
    ny: 1,
    inside: new Uint8Array(n).fill(1),
    share,
    freq: Array.from({ length: count }, (_, i) => (i + 1) * Math.sqrt((1 + B * (i + 1) ** 2) / (1 + B))),
    wave: new Array<number>(count).fill(0),
    phi: Array.from({ length: count }, (_, m) => Float32Array.from({ length: n }, (_, i) => Math.SQRT2 * Math.sin(((m + 1) * Math.PI * i) / (n - 1)))),
  };
}

export { OUTLINES };

/** the shape's mode m at a place (0…1 across, 0…1 down), between the grid's nodes */
export function at(shape: Shape, m: number, x: number, y = 0): number {
  const phi = shape.phi[m];
  const fx = Math.min(0.9999, Math.max(0, x)) * (shape.nx - 1);
  const i = Math.floor(fx);
  const a = fx - i;
  if (shape.ny === 1) return phi[i] * (1 - a) + phi[i + 1] * a;
  const fy = Math.min(0.9999, Math.max(0, y)) * (shape.ny - 1);
  const j = Math.floor(fy);
  const b = fy - j;
  const n = shape.nx;
  return (phi[j * n + i] * (1 - a) + phi[j * n + i + 1] * a) * (1 - b) + (phi[(j + 1) * n + i] * (1 - a) + phi[(j + 1) * n + i + 1] * a) * b;
}
