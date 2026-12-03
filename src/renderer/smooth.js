// Steadier car motion for the 3D view.
// F1's positions come four times a second and are a metre or two off; a curve through every one of them makes
// a car weave on the straights and surge and check along them. Here each car's positions are put into the
// track's own frame – distance along the lap line (s) and offset across it (d) – and the two are treated
// separately, the way a car really moves:
//   d (across)  changes slowly: outliers dropped (median of 5), then a Gaussian of ±0.5 s.
//   s (along)   follows the car's own speed from its telemetry (CarData, ~4 Hz): s = ∫speed dt + a correction
//               that ties it to the positions, smoothed over ±1.5 s (it only absorbs the slow drift between
//               the car's path and the lap line). Without telemetry, a Gaussian of ±0.35 s on s.
// In the pit lane, off the circuit or under a bridge the positions are used as they are.
// Replays are smoothed both ways in time (the whole session is known). Live, each car's last 30 s are redone when new
// positions or telemetry of it have come in – a few cars a frame –, so the newest moments are smoothed one-sidedly; the
// cars are drawn LIVE_LAG behind the session's clock, further back than two batches of positions are apart (see the
// live part of smoothedTracks).
// The result has the same interface as ReplayKit's CarTracks: all(t, into, vels) in F1 decimetres.

import { pitLaneTest, offLevel } from "./lanemember.js";

const DM = 0.1;
const STEP_OUT = 125;          // ms between output samples
const BRIDGE_MS = 15000, BRIDGE_TOL = 1.2;   // (v0.53: a gap the speed telemetry bridges – smoothCar)
const LATE_M = 20, LATE_WIN = 6000;   // (v0.53: a late position – smoothCar)
const DEGRADED_WIN = 20000, DEGRADED_SIG = 8000;   // (v0.53: a degraded stretch's leading edge and its smoothing – smoothCar)
const JOIN_MS = 1000;          // ms over which a stretch's ends are eased onto the raw positions next to it (v0.53)
// Live (v0.74). F1 sends positions four to a batch, a batch about every second (measured on the 2026 recordings: half
// within 1.02 s, 95 % within 1.3 s, 1–2 % over 1.5 s, none over 2.6 s), the telemetry in batches of its own.
//   LIVE_LAG      ms a live car is drawn behind the session's clock: longer than batches are apart, so the moment drawn
//                 lies inside the data nearly always (v0.73 and before drew 600 ms back and redid the tracks once a second by a
//                 timer of its own: the moment drawn ran past the newest sample every second, the car stood still there
//                 – 0.4 to 1 s of every second – and leapt on with the next redo, 30–100 m at speed)
//   LIVE_RUN_ON   ms a car on the track runs on past its newest position by its speed telemetry (a late batch), then it
//                 stands (LIVE_HOLD ms past that position, as its raw position does – CarTracks.at), then it is not drawn
//   LIVE_BLEND    ms over which a car's place moves from the tracks as they were to the redone ones (the newest second is
//                 smoothed from one side only: each redo puts it a little elsewhere)
//   LIVE_WINDOW   ms of a car's data redone; LIVE_CARS / LIVE_SLICE_MS: the cars redone in one call (one frame) at most
//   (the offset is let go at a rate – gone to 5 % in LIVE_BLEND ms –, never faster than LIVE_SLEW of the car's speed
//   along the track or LIVE_SLEW_D m/s across it: a big correction makes the car a quarter faster or slower for a moment,
//   it never stops it or sends it backwards. One of tens of metres – the feed's positions late and catching up, a car's
//   data back after a hold – is let go over about LIVE_CATCH s: faster as fast as that takes, slower down to 40 % of its
//   speed. Only past LIVE_SNAP_M is the car put where the new tracks have it at once.)
//   (a car whose steadied tracks end for a moment – a stretch split, its next one not yet 8 samples long – runs on from
//   its last state for up to LIVE_GAP ms and is eased onto the tracks when they are back, not drawn from its raw positions
//   in between: 2026 Monza, car 81 – 0.9 s of raw positions, 200 m apart from where it was drawn)
export const LIVE_LAG = 1500, LIVE_RUN_ON = 2000, LIVE_HOLD = 4000, LIVE_BLEND = 500;
const LIVE_WINDOW = 30000, LIVE_CARS = 3, LIVE_SLICE_MS = 2, LIVE_SNAP_M = 400, LIVE_DECIDE_MS = 5000, LIVE_SETTLED = 1000, LIVE_CATCH = 3, LIVE_GAP = 2000;
// (live: each car's speed round the lap – PROF_BIN m to a bin – from its last lap's real telemetry, and the field's;
// what a car whose telemetry is held drives at – smoothCar)
const PROF_BIN = 10, PROF_FIT_M = 30;
const LIVE_SLEW = 0.25, LIVE_SLEW_MIN = 3, LIVE_SLEW_D = 2.5, LIVE_TEL_OLD = 2500, TAIL_TAU = 0.4;

// Gaussian smoothing of values v at (uneven) times t, sigma in ms, in place into `out`.
function gauss(t, v, sigma, out = new Float64Array(v.length), weight = null) {
  const n = v.length, w3 = sigma * 3;
  let lo = 0;
  for (let i = 0; i < n; i++) {
    while (t[lo] < t[i] - w3) lo++;
    let sw = 0, sv = 0;
    for (let j = lo; j < n && t[j] <= t[i] + w3; j++) {
      const dt = (t[j] - t[i]) / sigma, w = Math.exp(-0.5 * dt * dt) * (weight ? weight[j] : 1);
      sw += w; sv += w * v[j];
    }
    out[i] = sw > 0 ? sv / sw : v[i];
  }
  return out;
}
const median5 = (v) => { const n = v.length, out = new Float64Array(n), a = new Float64Array(5); for (let i = 0; i < n; i++) { for (let k = -2; k <= 2; k++) a[k + 2] = v[Math.max(0, Math.min(n - 1, i + k))]; a.sort(); out[i] = a[2]; } return out; };

// The lap line as a frame: project (x, z) → { s, d, dist, i } and back.
// The line's samples aren't evenly spaced (0.5–3.7 m apart), so s is the real distance along it.
export function trackFrame(world) {
  const S = world.samples, n = S.length, cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { const a = S[i].p, b = S[(i + 1) % n].p; cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.z - a.z); }
  const L = cum[n];
  // [index of the sample at or before s, fraction to the next]
  const locate = (s) => {
    const u = ((s % L) + L) % L;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= u) lo = m; else hi = m; }
    return [lo, (u - cum[lo]) / (cum[lo + 1] - cum[lo] || 1)];
  };
  // The cars' path along the lap line: the samples with their last millimetre-scale wiggles (the reference line
  // F1 matches positions to is made of short straight pieces) smoothed out – at 80 m/s those are a shake – by a
  // Gaussian of ±6 m with its shrinkage taken back (2·G − G∘G, so corners keep their radius), and a cubic
  // through them (Catmull-Rom). Millimetres from the drawn track.
  const G = (v) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let j = -9; j <= 9; j++) { const k = Math.exp(-0.5 * (j / 3) ** 2); a += v[(i + j + n) % n] * k; w += k; } o[i] = a / w; } return o; };
  const unshrunk = (v) => { const g = G(v), gg = G(g); return v.map((_, i) => 2 * g[i] - gg[i]); };
  const QX = unshrunk(Float64Array.from(S, (q) => q.p.x)), QZ = unshrunk(Float64Array.from(S, (q) => q.p.z)), QY = Float64Array.from(S, (q) => q.p.y);
  const pos = (s) => {
    const [i, t] = locate(s), I = (k) => (i + k + n) % n, a = I(-1), b = I(0), c = I(1), e = I(2);
    return [cr(QX[a], QX[b], QX[c], QX[e], t), cr(QY[a], QY[b], QY[c], QY[e], t), cr(QZ[a], QZ[b], QZ[c], QZ[e], t)];
  };
  return {
    L,
    project(x, z, hint) {
      let s0 = null, dd = Infinity;
      if (hint != null) {   // search near the last sample first (cheap, and right at crossings like Suzuka's)
        for (let k = -6; k <= 6; k++) { const q = S[(((hint + k) % n) + n) % n], d = (q.p.x - x) ** 2 + (q.p.z - z) ** 2; if (d < dd) { dd = d; s0 = q; } }
        if (dd > 400) s0 = null;
      }
      if (!s0) { const r = world.grid.nearest(x, z, 3); s0 = r[0]; if (!s0) return null; }
      const a = (x - s0.p.x) * s0.tan.x + (z - s0.p.z) * s0.tan.z, d = (x - s0.p.x) * s0.nor.x + (z - s0.p.z) * s0.nor.z;
      return { s: cum[s0.i] + a, d, i: s0.i, sample: s0 };
    },
    // the sample at or just before s
    sampleAt(s) { return S[locate(s)[0]]; },
    // the track's edges at s (m from the lap line: o.L, o.R), straight between the sample at or just before s and the next;
    // o.sv: both are surveyed edges (trackedges.js)
    // (tL, tR: the room for traffic at a surveyed sample – trackedges.js trafficRoom –, the edges themselves without it)
    edgesAt(s, o) { const [i, t] = locate(s), a = S[i], b = S[(i + 1) % n], aL = a.tL ?? a.L ?? 7, aR = a.tR ?? a.R ?? -7; o.L = aL + ((b.tL ?? b.L ?? 7) - aL) * t; o.R = aR + ((b.tR ?? b.R ?? -7) - aR) * t; o.sv = a.sv && b.sv ? 1 : 0; return o; },
    // the racing line's offset at s (samples' .line, metres left of the lap line; 0 without one), cubic
    lineAt(s) {
      const [i, t] = locate(s), v = (k) => S[(i + k + n) % n].line || 0;
      return cr(v(-1), v(0), v(1), v(2), t);
    },
    // position at s (any real, wraps) and offset d: [x, y, z] in scene metres. The lap line is a cubic through
    // its samples, so the path is smooth (no corner at every sample: in a 15 m hairpin those were ~8° each).
    // With `dir` also its unit direction [x, z].
    at(s, d, out, dir) {
      const [x, y, z] = pos(s);
      // the direction across which d is taken: from a chord over ±4 m (the tangent itself flutters a little with
      // the fine wiggles of the lap line, and 5 m out that shows)
      const [xa, , za] = pos(s - 4), [xb, , zb] = pos(s + 4);
      let tx = xb - xa, tz = zb - za;
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      out[0] = x - tz * d;
      out[1] = y;
      out[2] = z + tx * d;
      if (dir) { dir[0] = tx; dir[1] = tz; }
      return out;
    },
  };
}
// Catmull-Rom through p0..p3 at t in [p1, p2]
const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));

// The racing line: an offset from the lap line for every sample (metres, + = left), kept `margin` inside the
// edges (s.L, s.R), that minimises the line's curvature – the classic geometric racing line: out wide before a
// corner, the apex clipped, out wide again on the exit, straight across chicanes where it fits.
// The curvature at point i is the second difference P(i−k) − 2P(i) + P(i+k); for each point in turn the offset that
// minimises the sum of the squared ones it appears in (the bi-Laplacian condition) is taken, half way, and clamped
// to the edges. Coarse spacings first (the overall shape over 100+ m), then finer ones.
// (F1's position feed is now matched to one reference line – every car is on it – so the line can't be read from
// the data; this is the line a driver takes on a clear lap.)
const OVER = 1;   // m the cars' line may lie beyond a surveyed edge line (on the kerb) where the feed's own line does
export function racingLine(samples, margin = 0.75) {
  const n = samples.length;
  const px = new Float64Array(n), pz = new Float64Array(n), nx = new Float64Array(n), nz = new Float64Array(n);
  const lo = new Float64Array(n), hi = new Float64Array(n), a = new Float64Array(n);
  const sv = samples.map((s) => !!s.sv);
  samples.forEach((s, i) => {
    px[i] = s.p.x; pz[i] = s.p.z; nx[i] = s.nor.x; nz[i] = s.nor.z;
    let L = (s.L ?? 7) - margin, R = (s.R ?? -7) + margin;
    // (a surveyed edge – trackedges.js, s.sv – is the white line itself, and at an apex the feed's own line may run nearer it
    // than the margin or over it, on the kerb – Monza's first chicane: 1 m beyond the line. Held `margin` inside there, the
    // line was bent in and out again within 4 m – more than a car can turn, every car, every lap. Where the feed's line
    // lies beyond the edge, this line may go as far as the feed's does, at most OVER beyond the edge.)
    if (s.sv) { if (s.L < 0) L = Math.max(L, Math.min(0, s.L + OVER)); if (s.R > 0) R = Math.min(R, Math.max(0, s.R - OVER)); }
    if (L > R) { lo[i] = R; hi[i] = L; } else lo[i] = hi[i] = ((s.L ?? 7) + (s.R ?? -7)) / 2;
  });
  const X = (i, k) => { const j = (((i + k) % n) + n) % n; return [px[j] + nx[j] * a[j], pz[j] + nz[j] * a[j]]; };
  for (const [k, iters] of [[40, 60], [24, 60], [14, 60], [8, 80], [4, 100], [2, 120]]) {
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) {
        const [x1, z1] = X(i, -k), [x2, z2] = X(i, k), [x0, z0] = X(i, -2 * k), [x3, z3] = X(i, 2 * k);
        const tx = (4 * (x1 + x2) - (x0 + x3)) / 6, tz = (4 * (z1 + z2) - (z0 + z3)) / 6;
        const want = (tx - px[i]) * nx[i] + (tz - pz[i]) * nz[i];
        a[i] = Math.min(hi[i], Math.max(lo[i], a[i] + 0.6 * (want - a[i])));
      }
    }
  }
  // the finest scale doesn't fully settle (a point-to-point roughness of a centimetre or so – a car following
  // it flutters): smoothed over ±8 m and clamped again, twice.
  // (v0.73: where the edges are surveyed, the smoothed line is not cut off at the limit but pushed back inside it by a
  // smooth bump – a surveyed edge is the white line itself and turns as sharply as the paint does (the corner of the
  // inside kerb at Silverstone's Vale: the edge 0.9 m further in over 6 m), and a line cut off at a limit `margin` inside
  // it took that corner: 15° within 2 m, every car, every lap. The bump is as high as the most the line is over the
  // limit within ±PK samples, smoothed over the same: never less than that excess, so the line is still inside after it;
  // where the line is clear of the limits nothing moves. Elsewhere – and at every unsurveyed circuit – as before.)
  const K = 12, W = Array.from({ length: 2 * K + 1 }, (_, j) => Math.exp(-0.5 * ((j - K) / 4) ** 2)), ws = W.reduce((x, y) => x + y, 0);
  const anySv = sv.some((x) => x), PK = 4, PW = Array.from({ length: 2 * PK + 1 }, (_, j) => Math.exp(-0.5 * ((j - PK) / (PK / 2)) ** 2)), pw = PW.reduce((x, y) => x + y, 0);
  const bump = (d) => {
    const m = new Float64Array(n), o = new Float64Array(n);
    for (let i = 0; i < n; i++) { let e = 0; for (let j = -PK; j <= PK; j++) e = Math.max(e, d[(i + j + n) % n]); m[i] = e; }
    for (let i = 0; i < n; i++) { let v = 0; for (let j = -PK; j <= PK; j++) v += m[(i + j + n) % n] * PW[j + PK]; o[i] = v / pw; }
    return o;
  };
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float64Array(n);
    for (let i = 0; i < n; i++) { let v = 0; for (let j = -K; j <= K; j++) v += a[(i + j + n) % n] * W[j + K]; b[i] = v / ws; }
    if (anySv) {
      const dl = new Float64Array(n), dh = new Float64Array(n);
      for (let i = 0; i < n; i++) if (sv[i]) { dl[i] = Math.max(0, lo[i] - b[i]); dh[i] = Math.max(0, b[i] - hi[i]); }
      const up = bump(dl), dn = bump(dh);
      for (let i = 0; i < n; i++) if (sv[i]) b[i] += up[i] - dn[i];
    }
    for (let i = 0; i < n; i++) b[i] = Math.min(hi[i], Math.max(lo[i], b[i]));
    a.set(b);
  }
  return a;
}

// HELD telemetry – "no data". When a car's telemetry drops out the feed goes on sending samples: throttle 104 (and
// brake 104), the rpm, speed and gear of the last real sample repeated – for 3 s at a time (the median at 2026 Monza,
// 352 times in the race, up to 6 s), the first second of it not yet marked. Taken as real, a car braking from 296 km/h
// into a chicane "drove on at 296" for 5 s: 210 m the positions never covered, which read as a feed running late – the
// stretch drawn as a degraded one, the car 200 m ahead of its place for 20 s and then let back (live: put back 60–100 m
// in one frame as the half minute redone moved on). → Uint8Array (1: held) per sample from index a on, or null: none.
// (the unmarked start: the samples before the first marked one that repeat it – speed and rpm –, all but the first)
const HOLD_BACK = 2000, HOLD_V = 30, HOLE_MAX = 15000, HOLE_FIT = 1500;
export function heldTelemetry(car, a = 0) {
  const thr = car?.thr; if (!thr) return null;
  const t = car.t, v = car.v, rpm = car.rpm, n = t.length;
  let held = null;
  for (let i = a; i < n; i++) {
    if (!(thr[i] > 100)) continue;
    (held ||= new Uint8Array(n))[i] = 1;
    if (i > a && held[i - 1]) continue;
    let j = i; while (j - 1 >= a && !held[j - 1] && t[i] - t[j - 1] <= HOLD_BACK && v[j - 1] === v[i] && (!rpm || rpm[j - 1] === rpm[i])) j--;
    for (let k = j + 1; k < i; k++) held[k] = 1;
  }
  return held;
}

// How far a car goes from s in ms ms along a lap whose speeds prof.at gives (m), starting at v0 m/s – eased onto the
// lap's speeds over half a second; NaN where the lap has no speed for the way
function profWay(prof, s, ms, v0) {
  let x = 0, v = v0;
  for (let t = 0; t < ms; t += 50) { const p = prof.at(s + x); if (!Number.isFinite(p)) return NaN; const k = Math.exp(-t / 500); v = k * v0 + (1 - k) * p; x += v * (Math.min(50, ms - t) / 1000); }
  return x;
}

// Distance travelled from the speed telemetry: returns S(t) (metres since the first sample), or null.
// (from: only the samples from that moment on – live, where a car's last half minute is redone again and again and its
// telemetry holds minutes)
// (fn.end: the newest sample's time. Past it the distance goes on at the last speed for up to 3 s; with `tail` – live –
// the speed goes on changing at its last rate for a moment, the rate let go over TAIL_TAU s: a car braking at 5 g when
// the batch ended is still braking a quarter of a second later – at a constant speed its place ran 6 m ahead in half a
// second and was put back by the next batch)
// (HOLES: the held samples of a car at speed are left out – a hold of up to HOLE_MAX ms, or one still going on. Between
// the real samples either side the distance is a smooth, never-backwards curve from the one speed to the other; how far
// that is, is a guess – the two speeds' mean – until the positions say (fn.holes: [{ k, ta, tb, D }], fn.fit(k, metres):
// smoothCar). A longer hold, and one at a standstill, is left as it was: the samples as they are.)
export function speedIntegral(car, lag = 0, from = null, tail = false) {
  if (!car || !car.t || car.t.length < 20) return null;
  let a = 0;
  if (from != null) { const tt = car.t, want = from + lag; let lo = 0, hi = tt.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tt[m] < want) lo = m + 1; else hi = m; } a = Math.max(0, Math.min(lo, tt.length - 20)); }
  const N = car.t.length, held = heldTelemetry(car, a);
  let drop = null;
  if (held) for (let i = a; i < N; ) {
    if (!held[i]) { i++; continue; }
    let j = i; while (j + 1 < N && held[j + 1]) j++;
    if (car.v[i] > HOLD_V && (j === N - 1 || car.t[j + 1] - car.t[Math.max(a, i - 1)] <= HOLE_MAX)) { drop ||= new Uint8Array(N); for (let k = i; k <= j; k++) drop[k] = 1; }
    i = j + 1;
  }
  let n = N - a;
  if (drop) { n = 0; for (let i = a; i < N; i++) if (!drop[i]) n++; if (n < 20) return null; }
  const S = new Float64Array(n), T = new Float64Array(n), V0 = new Float64Array(n), holeAt = drop ? new Int32Array(n).fill(-1) : null, holes = [];
  if (drop) { let q = 0, gap = false; for (let i = a; i < N; i++) { if (drop[i]) { gap = true; continue; } T[q] = car.t[i] - lag; V0[q] = car.v[i]; if (gap && q > 0) { holeAt[q - 1] = holes.length; holes.push({ k: holes.length, lo: q - 1, ta: T[q - 1], tb: T[q], D: 0, guess: 0 }); } gap = false; q++; } }
  else for (let i = 0; i < n; i++) { T[i] = car.t[a + i] - lag; V0[i] = car.v[a + i]; }
  // the speed channel is whole km/h a few times a second: lightly smoothed (±0.18 s) so it has no steps, and the
  // acceleration from a softer copy (±0.3 s), per sample, linear in between
  const V = gauss(T, V0, 180), V2 = gauss(T, V, 250), A = new Float64Array(n);
  for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), h = (T[i1] - T[i0]) / 1000; A[i] = h > 0 && h < 3 ? (V2[i1] - V2[i0]) / 3.6 / h : 0; }
  for (const h of holes) h.D = h.guess = ((V[h.lo] + V[h.lo + 1]) / 2 / 3.6) * ((h.tb - h.ta) / 1000);
  // (S: with every hole at its guess; pre[c]: what the c holes before a sample have since been found to be off by)
  for (let i = 1; i < n; i++) { const dt = (T[i] - T[i - 1]) / 1000; S[i] = S[i - 1] + (holeAt && holeAt[i - 1] >= 0 ? holes[holeAt[i - 1]].guess : dt > 0 && dt < 3 ? ((V[i] + V[i - 1]) / 2 / 3.6) * dt : 0); }
  const cnt = holes.length ? new Int32Array(n) : null, pre = new Float64Array(holes.length + 1);
  if (cnt) { let c = 0; for (let i = 0; i < n; i++) { cnt[i] = c; if (holeAt[i] >= 0) c++; } }
  const off = (lo) => (cnt ? pre[cnt[lo]] : 0);
  const find = (t) => { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } return lo; };
  // a hole's curve: from speed va to vb over dt s and D m, never backwards (the tangents held to 3 D – Fritsch–Carlson)
  // → [m into the hole, m/s, m/s²] at u (0–1)
  const hole = (h, u, out) => {
    const dt = (h.tb - h.ta) / 1000 || 1e-3, D = h.D, m0 = Math.min((V[h.lo] / 3.6) * dt, 3 * D), m1 = Math.min((V[h.lo + 1] / 3.6) * dt, 3 * D), u2 = u * u, u3 = u2 * u;
    out[0] = D * (3 * u2 - 2 * u3) + m0 * (u3 - 2 * u2 + u) + m1 * (u3 - u2);
    out[1] = (D * (6 * u - 6 * u2) + m0 * (3 * u2 - 4 * u + 1) + m1 * (3 * u2 - 2 * u)) / dt;
    out[2] = Math.max(-60, Math.min(20, (D * (6 - 12 * u) + m0 * (6 * u - 4) + m1 * (6 * u - 2)) / (dt * dt)));
    return out;
  };
  const H = [0, 0, 0];
  // (the tail's rate: never enough to bring the speed under nothing)
  const vE = V[n - 1] / 3.6, aE = tail ? Math.max(-vE / TAIL_TAU, -55, Math.min(15, A[n - 1])) : 0, grow = (dt) => TAIL_TAU * (1 - Math.exp(-dt / TAIL_TAU));
  const fn = (t) => {
    if (t <= T[0]) return S[0];
    if (t >= T[n - 1]) { const dt = Math.min(3, (t - T[n - 1]) / 1000); return S[n - 1] + off(n - 1) + vE * dt + aE * TAIL_TAU * (dt - grow(dt)); }
    const lo = find(t), hi = lo + 1;
    if (holeAt && holeAt[lo] >= 0) { const h = holes[holeAt[lo]]; return S[lo] + off(lo) + hole(h, (t - h.ta) / (h.tb - h.ta || 1), H)[0]; }
    const dt = (t - T[lo]) / 1000, a = V[lo] / 3.6, b = V[hi] / 3.6, h = (T[hi] - T[lo]) / 1000 || 1;
    return S[lo] + off(lo) + a * dt + ((b - a) / h) * dt * dt / 2;
  };
  // speed (m/s) and acceleration (m/s²) at t – the exact derivative of fn, and the softer acceleration
  fn.v = (t) => { if (t <= T[0]) return V[0] / 3.6; if (t >= T[n - 1]) { if (!tail) return vE; const dt = (t - T[n - 1]) / 1000; return dt > 3 ? 0 : vE + aE * grow(dt); } const lo = find(t); if (holeAt && holeAt[lo] >= 0) { const h = holes[holeAt[lo]]; return hole(h, (t - h.ta) / (h.tb - h.ta || 1), H)[1]; } const f = (t - T[lo]) / (T[lo + 1] - T[lo] || 1); return (V[lo] + (V[lo + 1] - V[lo]) * f) / 3.6; };
  fn.a = (t) => { if (t <= T[0]) return 0; if (t >= T[n - 1]) { const dt = (t - T[n - 1]) / 1000; return tail && dt <= 3 ? aE * Math.exp(-dt / TAIL_TAU) : 0; } const lo = find(t); if (holeAt && holeAt[lo] >= 0) { const h = holes[holeAt[lo]]; return hole(h, (t - h.ta) / (h.tb - h.ta || 1), H)[2]; } const f = (t - T[lo]) / (T[lo + 1] - T[lo] || 1); return A[lo] + (A[lo + 1] - A[lo]) * f; };
  fn.end = T[n - 1];
  fn.holes = holes;
  // a hole's distance as the positions either side of it say (m, never negative)
  fn.fit = (k, D) => { holes[k].D = Math.max(0, D); let c = 0; for (let j = 0; j < holes.length; j++) { pre[j] = c; c += holes[j].D - holes[j].guess; } pre[holes.length] = c; };
  // (live: a hold still going on at the newest sample – the real samples end where it began)
  fn.held = !!(drop && drop[N - 1]);
  return fn;
}

// CarData and Position are stamped separately: telemetry can run a few hundred ms ahead of or behind the
// positions. The lag (ms) that best lines up the speed from the positions with the telemetry speed, over a
// sample of cars and moments (median error), is applied to the telemetry.
// (null: too little data to tell – a live session's first half minute; minN: samples a car needs to count; info.pairs)
// fast (live, v0.74): at most 1500 of the pairs, the lag looked for every 250 ms and then every 50 ms around the best –
// the live view asks every 5 s until it has enough data, inside a frame: the full search grew to 28 ms a call there
// (2026 Monza fed live, the first half minute), a dropped frame each time.
// (exported for development: run/lagcheck.js compares the fast search with the full one)
export function telemetryLag(src, minN = 200, info = null, fast = false) {
  const pairs = [];
  for (const [num, c] of Object.entries(src.tracks.cars)) {
    const car = src.car?.[num];
    if (!car || !car.t || car.t.length < Math.min(100, minN) || c.n < minN) continue;
    for (let k = 2; k < c.n - 2; k += minN < 200 ? 3 : 7) {
      const dt = c.t[k + 2] - c.t[k - 2];
      if (dt <= 0 || dt > 2500) continue;
      const v = (Math.hypot(c.x[k + 2] - c.x[k - 2], c.y[k + 2] - c.y[k - 2]) * DM) / (dt / 1000) * 3.6;
      if (v > 60 && v < 360) pairs.push([c.t[k], v, car]);
    }
    if (pairs.length > 6000) break;
  }
  if (info) info.pairs = pairs.length;
  if (pairs.length < 300) return null;
  const use = fast && pairs.length > 1500 ? pairs.filter((_, i) => i % Math.ceil(pairs.length / 1500) === 0) : pairs;
  const speedAt = (car, t) => { const T = car.t; let lo = 0, hi = T.length - 1; if (t <= T[0] || t >= T[hi]) return null; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } const f = (t - T[lo]) / (T[hi] - T[lo] || 1); return car.v[lo] + (car.v[hi] - car.v[lo]) * f; };
  let best = 0, bestErr = Infinity;
  const tryLag = (lag) => {
    const err = [];
    for (const [t, v, car] of use) { const w = speedAt(car, t + lag); if (w != null) err.push(Math.abs(w - v)); }
    err.sort((a, b) => a - b);
    const med = err[Math.floor(err.length / 2)];
    if (med < bestErr) { bestErr = med; best = lag; }
  };
  if (!fast) { for (let lag = -2500; lag <= 2500; lag += 50) tryLag(lag); return best; }
  for (let lag = -2500; lag <= 2500; lag += 250) tryLag(lag);
  const mid = best; for (let lag = mid - 200; lag <= mid + 200; lag += 50) if (lag !== mid) tryLag(lag);
  return best;
}

// Smooths one car's samples (arrays t, x, y, z in dm, n of them, from index `from`) into output arrays: positions
// (F1 dm) every STEP_OUT ms, and on the track also its track coordinates – s (m along the lap line, continuous
// within a stretch), d (m across), the stretch's id (run; 0 = off the track: pit lane, run-off, under a bridge).
// `snapped`: the positions are matched to one line (every car on it), so across the track the car is put on the
// racing line instead, eased in and out over 1.5 s at the ends of a stretch (the pit entry and exit).
// `live`: the stretch that reaches the car's newest sample has no end yet (the car is still out there – only the data
// ends): it stays on the racing line up to its newest sample (eased off it over its last 1.5 s, as a stretch that really
// ends is – the pit entry –, a live car slid off the racing line towards the feed's line every second and back with the
// next batch), and runs on past it for LIVE_RUN_ON ms by the speed telemetry (out.end: that newest sample's time).
// (prof, live: { at(s) → m/s or NaN – the car's speed at that place on the lap, its last lap's or the field's;
//  put(s, v) – a real one, for the laps after })
function smoothCar(c, from, frame, world, car, out, lag, snapped, runBase, live = false, prof = null) {
  const n = c.n, c0 = world.center, T = c.t;
  const half = (s) => Math.max(s.L ?? 7, -(s.R ?? -7));
  // project every sample; on track = near the lap line (within its edges + 6 m) and at its height
  // (the height tells a bridge from the road under it; a single sample whose height is off – the elevation has
  // the odd spike of 5 m – between two that agree stays on the track: at Suzuka's crossover that cut every lap)
  // (on the measured pit lane's path – startplan.js onPitPath –: in the pit lane, however close the track runs by it –
  // a car in the lane isn't pulled onto the racing line (Barcelona: the lane within the track's edge + 6 m, a car
  // leaving its box was drawn 10 m over towards the track). Tested only off the tarmac, where a pit lane can be.)
  const inLane = pitLaneTest(world);   // (v0.53: on the measured pit path AND off the track's tarmac – lanemember.js)
  const P = [];
  let hint = null, prevS = null, prevT = null;
  const Sv = speedIntegral(car, lag, live && from < n ? T[from] - 5000 : null, live);
  for (let k = from; k < n; k++) {
    const x = c.x[k] * DM - c0.x, z = -(c.y[k] * DM - c0.z), y = (c.z[k] || 0) * DM - c0.y;
    // (v0.53: the search starts where the telemetry says the car got to since the last sample – samples 4–5 s and 200 m
    // apart (2026 Hungary) were otherwise matched to the nearest bit of the lap line anywhere, now and then another part of
    // the lap close by across the infield: s jumped, and the car's speed along with it)
    if (Sv && prevS != null && T[k] - prevT > 600) { const ahead = Sv(T[k]) - Sv(prevT); if (ahead > 0 && ahead < frame.L / 2) hint = frame.sampleAt(prevS + ahead).i; }
    const pr = frame.project(x, z, hint);
    if (pr) { prevS = pr.s; prevT = T[k]; }
    const near = !!pr && Math.abs(pr.d) <= half(pr.sample) + 6 && !inLane(x, z, y), level = !!pr && !offLevel(world, pr.sample, y);   // (v0.53: only where the lap line crosses itself – lanemember.js crossings)
    if (pr) hint = pr.i;
    P.push({ t: T[k], x: c.x[k], y: c.y[k], z: c.z[k], near, level, on: near && level, s: pr?.s, d: pr?.d });
  }
  for (let k = 1; k + 1 < P.length; k++) if (P[k].near && !P[k].level && P[k - 1].on && P[k + 1].near && P[k + 1].level) P[k].on = true;
  const tmp = [0, 0, 0];
  const emit = (t, x, y, z, s = 0, d = 0, run = 0, vs = NaN, as = 0, w = 0) => { out.t.push(t); out.x.push(x); out.y.push(y); out.z.push(z); out.s.push(s); out.d.push(d); out.run.push(run); out.vs.push(vs); out.as.push(as); out.w.push(w); };
  let k = 0, run = runBase;
  while (k < P.length) {
    if (!P[k].on) { emit(P[k].t, P[k].x, P[k].y, P[k].z); k++; continue; }
    // a run of on-track samples without gaps
    let e = k;
    // (v0.53: with the speed telemetry a gap of up to 6 s is bridged – s is the telemetry's distance through it; the 2026
    // Hungary race's positions come 1–5 s apart once its held samples are dropped – replay.js dropHeld)
    // A longer gap (up to BRIDGE_MS) only where the two samples agree with the telemetry: the way along the lap between
    // them is what its speed says was driven (within BRIDGE_TOL, or 30 m) – then the car went along the track in between,
    // and is drawn there at the telemetry's pace (an estimate: no position says where in the gap it was when). Otherwise
    // the stretch ends: the raw positions and their gap rule (CarTracks.at) take over.
    const gapMax = Sv ? 6000 : 4000;
    const bridges = (a, b) => {
      if (!Sv || b.t - a.t >= BRIDGE_MS) return false;
      const along = (((b.s - a.s) % frame.L) + frame.L) % frame.L, drove = Sv(b.t) - Sv(a.t);
      // (behind the telemetry is allowed – a late feed is always behind, and the stretch's leading-edge correction deals
      // with it –; ahead of it is not: that is another lap, or the data wrong the other way)
      return drove > 0 && (along - drove < 30 || along / drove < BRIDGE_TOL);
    };
    while (e + 1 < P.length && P[e + 1].on && (P[e + 1].t - P[e].t < gapMax || bridges(P[e], P[e + 1]))) e++;
    const m = e - k + 1;
    if (m < 8) { for (let q = k; q <= e; q++) emit(P[q].t, P[q].x, P[q].y, P[q].z); k = e + 1; continue; }
    run++;
    const open = live && e === P.length - 1;
    const t = new Float64Array(m), s = new Float64Array(m), d = new Float64Array(m);
    for (let q = 0; q < m; q++) { t[q] = P[k + q].t; s[q] = P[k + q].s; d[q] = P[k + q].d; }
    // unwrap s over the lap (cars go forward; a jump back of more than half a lap is the line being crossed)
    for (let q = 1; q < m; q++) { let ds = s[q] - s[q - 1]; while (ds < -frame.L / 2) { s[q] += frame.L; ds += frame.L; } while (ds > frame.L / 2) { s[q] -= frame.L; ds -= frame.L; } }
    const dS = gauss(t, median5(d), 500);
    // along the track: speed-integrated distance + a slow correction (robust: big misfits weigh less)
    let sAt, vAt = null, aAt = null, degraded = false;
    // (live: a stretch whose telemetry stopped long before its newest position goes by its positions alone)
    // (unless it is HELD – then the positions since are the feed's own guess as well)
    if (Sv && !(open && t[m - 1] - Sv.end > LIVE_TEL_OLD && !Sv.held)) {
      // (v0.53: a single sample's misfit taken out first – median of 5 – and the smoothing at least as wide as the samples
      // are apart there: with one sample in a window, the Gaussian is that sample, however far off)
      // Which samples say where the car is. Not those inside a hole of the telemetry: while a car's data is out the feed's
      // positions are its own guess – on at the held speed along the lap line, through a chicane at 245 km/h, then standing
      // where it gave up until the car's real data is back, 10 m on (2026 Monza, cars 10 and 43). And live, not those
      // past the telemetry's newest sample – positions and telemetry come in batches of their own, up to a second apart –:
      // the distance there is the tail's guess, their misfit says how wrong the guess is, not where the car is; under
      // braking they read 10–25 m "behind" and pulled the correction back for the second drawn. They take no part: the
      // last sample that does stands in for them, with no weight.
      const use = new Uint8Array(m).fill(1), holes = Sv.holes;
      let nUse = m;
      if (holes.length) { let h = 0; for (let q = 0; q < m; q++) { while (h < holes.length && holes[h].tb <= t[q]) h++; if (h < holes.length && holes[h].ta < t[q]) { use[q] = 0; nUse--; } } }
      if (open) for (let q = m - 1; q >= 0 && t[q] > Sv.end; q--) if (use[q]) { use[q] = 0; nUse--; }
      if (nUse < 4) { use.fill(1); nUse = m; }
      // A hole's distance: what the positions either side of it (up to three within 3 s, no other hole between) say was
      // driven, less what the telemetry has for the rest of the way between them. (A hole of under HOLE_FIT ms keeps its
      // guess – the mean of the speeds at its ends: the positions' own scatter is more than that is off by.)
      if (holes.length && nUse < m) {
        const fits = [], med = (v) => { v.sort((x, y) => x - y); return v[v.length >> 1]; };
        let q = 0;
        for (let h = 0; h < holes.length; h++) {
          const o = holes[h]; if (o.tb - o.ta < HOLE_FIT || o.ta <= t[0] || o.tb >= t[m - 1]) continue;
          while (q + 1 < m && t[q + 1] <= o.ta) q++;
          const lo = Math.max(o.ta - 3000, h > 0 ? holes[h - 1].tb : -Infinity), hi = Math.min(o.tb + 3000, h + 1 < holes.length ? holes[h + 1].ta : Infinity), A = [], B = [];
          for (let j = q; j >= 0 && t[j] >= lo && A.length < 3; j--) if (use[j] && t[j] <= o.ta) A.push(s[j] - Sv(t[j]));
          for (let j = q + 1; j < m && t[j] <= hi && B.length < 3; j++) if (use[j] && t[j] >= o.tb) B.push(s[j] - Sv(t[j]));
          if (!A.length || !B.length) continue;
          // (live: the way the car's last lap went through the same place in that time – when the positions after the
          // hole say much less, they are the feed's guess still, late: 2026 Monza, car 43 – its positions stood for 3 s,
          // then ran on 65 m behind for 10 s and leapt. The lap's way is taken; the late samples are then far behind
          // the ones before the hole – a late stretch.)
          const D = o.D + med(B) - med(A), Dp = prof ? profWay(prof, Sv(o.ta) + med(A), o.tb - o.ta, Sv.v(o.ta)) : NaN;
          fits.push([o.k, Number.isFinite(Dp) && Math.abs(D - Dp) > PROF_FIT_M ? Dp : D]);
        }
        for (const [k, D] of fits) Sv.fit(k, D);
      }
      const bias0 = new Float64Array(m);
      { let last = NaN, q0 = 0; while (q0 < m && !use[q0]) q0++; for (let q = q0; q < m; q++) { if (use[q]) last = s[q] - Sv(t[q]); bias0[q] = last; } for (let q = 0; q < q0; q++) bias0[q] = bias0[q0]; }
      // (v0.53: LATE positions – the feed sending where a car was seconds ago, stamped now: 2026 Hungary race, behind by up
      // to ~15 s at times, then a leap ahead as it caught up – are always behind where the car is. Where a stretch has
      // many samples more than LATE_M m behind the leading edge of the samples round them (the most advanced over
      // ±LATE_WIN ms), only the samples on that edge set where the car is; on healthy data none is that far behind and
      // nothing changes)
      const late = new Uint8Array(m);
      { let lo = 0, hi = 0, nLate = 0; const dq = [];
        for (let q = 0; q < m; q++) {
          while (hi < m && t[hi] <= t[q] + LATE_WIN) { while (dq.length && bias0[dq[dq.length - 1]] <= bias0[hi]) dq.pop(); dq.push(hi); hi++; }
          while (t[lo] < t[q] - LATE_WIN) lo++;
          while (dq[0] < lo) dq.shift();
          if (use[q] && bias0[dq[0]] - bias0[q] > LATE_M) { late[q] = 1; nLate++; }
        }
        // (live: half a minute of samples is all there is – two batches' worth, not three samples, make a late feed)
        if (nLate < (live ? Math.max(8, m * 0.07) : Math.max(3, m * 0.02))) late.fill(0); }
      const bias = median5(bias0), sig = 1500 * Math.max(1, Math.min(4, (t[m - 1] - t[0]) / Math.max(1, m - 1) / 300));
      // (on a late stretch: the samples themselves, each late one given the on-time samples' value at its moment – linear
      // between the nearest on-time ones either side; a window of late samples alone would otherwise keep its own)
      // A stretch with late samples is a DEGRADED one (2026 Hungary: whole minutes 5–15 s behind, then a leap ahead): its
      // positions can't be trusted second by second, and the telemetry's distance can – it drifts off the lap line's by a
      // few metres a lap at most. There the place is the telemetry's distance plus a slow correction (DEGRADED_SIG) taken
      // from the leading edge of the samples over ±DEGRADED_WIN (the most advanced: a late sample is only ever behind).
      let bLead = bias, sigUse = sig;
      if (late.some((x) => x)) {
        bLead = new Float64Array(m); sigUse = DEGRADED_SIG; degraded = true; (out.deg ||= []).push([t[0], t[m - 1]]);
        let lo = 0, hi = 0; const dq = [];
        for (let q = 0; q < m; q++) {
          while (hi < m && t[hi] <= t[q] + DEGRADED_WIN) { while (dq.length && bias0[dq[dq.length - 1]] <= bias0[hi]) dq.pop(); dq.push(hi); hi++; }
          while (t[lo] < t[q] - DEGRADED_WIN) lo++;
          while (dq[0] < lo) dq.shift();
          bLead[q] = bias0[dq[0]];
        }
      }
      const w = new Float64Array(m), w0 = nUse < m ? Float64Array.from(use) : null;
      let bS = gauss(t, bLead, sigUse, undefined, w0);
      for (let it = 0; it < 2; it++) { for (let q = 0; q < m; q++) { const r = Math.abs(bLead[q] - bS[q]); w[q] = use[q] ? (r < 3 ? 1 : 3 / r) : 0; } bS = gauss(t, bLead, sigUse, undefined, w); }
      sAt = (tt, q) => { const f = q + 1 < m ? (tt - t[q]) / (t[q + 1] - t[q] || 1) : 0; return Sv(tt) + bS[q] + (q + 1 < m ? (bS[q + 1] - bS[q]) * f : 0); };
      // its exact rate: the telemetry speed plus the correction's slope
      vAt = (tt, q) => Sv.v(tt) + (q + 1 < m ? ((bS[q + 1] - bS[q]) / (t[q + 1] - t[q] || 1)) * 1000 : 0);
      aAt = (tt) => Sv.a(tt);
    } else {
      const sS = gauss(t, s, 350);
      // (an open stretch, live: past its newest sample on at the pace of its last second)
      let j0 = m - 1; while (j0 > 0 && t[m - 1] - t[j0] < 900) j0--;
      const pace = open && t[m - 1] > t[j0] ? (sS[m - 1] - sS[j0]) / (t[m - 1] - t[j0]) : 0;
      sAt = (tt, q) => { if (q + 1 >= m) return sS[q] + pace * Math.max(0, tt - t[q]); const f = (tt - t[q]) / (t[q + 1] - t[q] || 1); return sS[q] + (sS[q + 1] - sS[q]) * f; };
    }
    // dense output every STEP_OUT ms
    const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    // v0.53: where the stretch meets raw positions (the samples before / after it are drawn as they are: the pit lane, a
    // trip over the run-off, a gap) its place is eased onto the raw samples' own over its first / last JOIN_MS – so it
    // begins and ends exactly where the raw positions take over. (The steadied s – the telemetry's distance – and the
    // positions' own s differ by up to several metres; v0.52 jumped by that at every such handover: 2025 Hungary, a car
    // rejoining from the pit lane jumped 17–35 m in a frame.) At the session's own ends nothing joins: no easing.
    // (a degraded stretch's raw ends are as late as the rest: not eased onto)
    const joinA = k > 0 && !degraded, joinB = e + 1 < P.length && !degraded;
    const rawSD = (tt, q) => { const f = q + 1 < m ? (tt - t[q]) / (t[q + 1] - t[q] || 1) : 0; return [s[q] + (q + 1 < m ? (s[q + 1] - s[q]) * f : 0), d[q] + (q + 1 < m ? (d[q + 1] - d[q]) * f : 0)]; };
    let q = 0;
    const tEnd = open ? t[m - 1] + LIVE_RUN_ON : t[m - 1];
    // live, the telemetry HELD now (since Sv.end): on from its last real sample at the speed the car drove there on its
    // last lap (or the field did) – not on at the held speed, nor standing when the tail runs out – for up to HOLE_MAX
    let runOn = null;
    if (open && vAt && Sv.held && Sv.end < tEnd) {
      let qE = 0; while (qE + 1 < m && t[qE + 1] <= Sv.end) qE++;
      const st = { t: Sv.end, s: sAt(Sv.end, qE), v: vAt(Sv.end, qE) }, vT = st.v;
      runOn = (tt) => {
        while (st.t < Math.min(tt, Sv.end + HOLE_MAX)) {
          const h = Math.min(50, tt - st.t), k = Math.exp(-(st.t - Sv.end) / 500), p = prof ? prof.at(st.s) : NaN;
          st.v = k * vT + (1 - k) * (Number.isFinite(p) ? p : vT); st.s += st.v * (h / 1000); st.t += h;
        }
        return st;
      };
    }
    // (the real samples – telemetry and positions both –: the car's speed round the lap, for the laps after)
    let hq = 0; const realTo = open && Sv ? Math.min(Sv.end, t[m - 1]) : t[m - 1];
    if (open) out.end = t[m - 1];
    for (let tt = t[0]; tt <= tEnd; tt += STEP_OUT) {
      while (q + 1 < m && t[q + 1] <= tt) q++;
      const f = q + 1 < m ? (tt - t[q]) / (t[q + 1] - t[q] || 1) : 0;
      let dData = dS[q] + (q + 1 < m ? (dS[q + 1] - dS[q]) * f : 0);
      let ss = sAt(tt, q), vs = vAt ? vAt(tt, q) : NaN;
      if (runOn && tt > Sv.end) { const r = runOn(tt); ss = r.s; vs = r.v; }
      else if (prof && vAt && !degraded && tt <= realTo) { const H = Sv.holes; while (hq < H.length && H[hq].tb < tt) hq++; if (!(hq < H.length && H[hq].ta <= tt)) prof.put(ss, vs); }
      const w = snapped ? ease((open ? tt - t[0] : Math.min(tt - t[0], t[m - 1] - tt)) / 1500) : 0;
      const ja = joinA ? 1 - ease((tt - t[0]) / JOIN_MS) : 0, jb = joinB ? 1 - ease((t[m - 1] - tt) / JOIN_MS) : 0, j = Math.max(ja, jb);
      if (j > 0) {
        // (the speed along stays the telemetry's: the place's easing would add its own rate – the two places differ by up
        // to 20 m where a car turns off for the pit lane, and over the second of easing that read as 15 m/s off the car's
        // real speed, the heading (made from the speed along and across) swinging 40–80°: 2025 Hungary's pit entry)
        const [sr, dr] = rawSD(tt, q);
        ss = ss * (1 - j) + sr * j; dData = dData * (1 - j) + dr * j;
      }
      frame.at(ss, dData * (1 - w) + frame.lineAt(ss) * w, tmp);
      // (d is kept as the data's; the racing line is added back exactly at s when the car is drawn – w)
      emit(tt, (tmp[0] + c0.x) / DM, (c0.z - tmp[2]) / DM, (tmp[1] + c0.y) / DM, ss, dData, run, vs, aAt ? aAt(tt) : 0, w);
    }
    k = e + 1;
  }
  return run;
}

// Speed along the track (m/s), sideways speed (m/s) and acceleration along it (m/s²) for every output sample of a
// stretch, from the smooth s and d (central differences; the acceleration lightly smoothed, ±0.2 s).
function derive(o) {
  const n = o.t.length;
  o.vd = new Float32Array(n);
  let a = 0;
  while (a < n) {
    if (!o.run[a]) { a++; continue; }
    let b = a; while (b + 1 < n && o.run[b + 1] === o.run[a]) b++;
    const exact = !Number.isNaN(o.vs[a]);
    for (let i = a; i <= b; i++) {
      const i0 = Math.max(a, i - 1), i1 = Math.min(b, i + 1), h = (o.t[i1] - o.t[i0]) / 1000 || 1;
      o.vd[i] = (o.d[i1] - o.d[i0]) / h;
      if (!exact) o.vs[i] = (o.s[i1] - o.s[i0]) / h;
    }
    if (!exact) {   // (no telemetry: the acceleration from the speed, lightly smoothed)
      const tt = o.t.slice(a, b + 1), acc = new Float64Array(b - a + 1);
      for (let i = a; i <= b; i++) { const i0 = Math.max(a, i - 1), i1 = Math.min(b, i + 1), h = (o.t[i1] - o.t[i0]) / 1000 || 1; acc[i - a] = (o.vs[i1] - o.vs[i0]) / h; }
      const sm = gauss(tt, acc, 200);
      for (let i = a; i <= b; i++) o.as[i] = sm[i - a];
    }
    a = b + 1;
  }
}

// F1's positions since 2023 or so are matched to a reference line: all cars sit on it (|d| ≲ 0.3 m at every
// corner). Older or other data has the cars spread across the track. Decided from a sample of on-track points.
// (null: too few points to tell – a live session's first seconds; step: every step-th sample is looked at)
function isSnapped(src, frame, world, step = 13) {
  const c0 = world.center, ds = [];
  for (const c of Object.values(src.tracks.cars)) {
    let hint = null;
    for (let k = 0; k < c.n; k += step) {
      const pr = frame.project(c.x[k] * DM - c0.x, -(c.y[k] * DM - c0.z), hint); if (!pr) continue; hint = pr.i;
      if (Math.abs(pr.d) < Math.max(pr.sample.L ?? 7, -(pr.sample.R ?? -7))) ds.push(Math.abs(pr.d));
    }
    if (ds.length > 4000) break;
  }
  if (ds.length < 200) return null;
  ds.sort((x, y) => x - y);
  return ds[Math.floor(ds.length * 0.75)] < 0.6;
}

// src: a Replay or LiveSource (tracks: CarTracks, car: telemetry); world: map3d's world.
// Returns { all(t, into, vels), state(num, t, out), update(now, t), frame, snapped } or null when the lap line isn't there.
//   state: the car's track coordinates at t – { s, d, vs, vd, as, run } (s within its stretch; Hermite between the
//   output samples, so position and speed are continuous) – or null off the track.
export function smoothedTracks(src, world, CarTracks) {
  if (!world?.samples?.length || !src?.tracks?.cars) return null;
  const frame = trackFrame(world);
  let lag = null, snapped = null;
  const newOut = () => ({ t: [], x: [], y: [], z: [], s: [], d: [], run: [], vs: [], as: [], w: [] });
  // one car's output as its drawn positions (CarTracks' own arrays) and its track coordinates
  const pack = (out) => {
    const car = { t: Float64Array.from(out.t), x: Float32Array.from(out.x), y: Float32Array.from(out.y), z: Float32Array.from(out.z), n: out.t.length };
    const o = { t: car.t, s: Float64Array.from(out.s), d: Float32Array.from(out.d), run: Int32Array.from(out.run), vs: Float32Array.from(out.vs), as: Float32Array.from(out.as), w: Float32Array.from(out.w), end: out.end ?? null };
    derive(o);
    return [car, o];
  };
  const build = () => {
    lag = telemetryLag(src) ?? 0;
    snapped = isSnapped(src, frame, world) ?? false;
    const tr = new CarTracks();
    tr.coords = {};
    let runs = 0;
    for (const [num, c] of Object.entries(src.tracks.cars)) {
      if (!c.n) continue;
      const out = newOut();
      runs = smoothCar(c, 0, frame, world, src.car?.[num], out, lag, snapped, runs);
      [tr.cars[num], tr.coords[num]] = pack(out);
      if (out.deg) (tr.degraded ||= {})[num] = out.deg;   // (v0.53: the stretches drawn from the telemetry for a late / re-sent feed)
    }
    return tr;
  };
  // (hold: live – a car on a stretch without an end yet (o.end: its newest position's time; its output runs on past it by
  // the telemetry, smoothCar) stands where that output ends until LIVE_HOLD past that position, as its raw position does
  // (CarTracks.at) until the next batch of positions comes in – on the racing line, as it was there)
  const stateOf = (tr, num, t, out, hold = false) => {
    const o = tr?.coords?.[num]; if (!o) return null;
    const T = o.t, n = T.length;
    let stand = false;
    if (n >= 2 && hold && t > T[n - 1] && o.run[n - 1] && t - (o.end ?? T[n - 1]) <= LIVE_HOLD) { t = T[n - 1]; stand = true; }
    if (n < 2 || t < T[0] || t > T[n - 1]) return null;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    if (!o.run[lo] || o.run[lo] !== o.run[hi]) return null;
    const h = (T[hi] - T[lo]) / 1000, u = h > 0 ? (t - T[lo]) / 1000 / h : 0, u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const d00 = (6 * u2 - 6 * u) / h, d10 = 3 * u2 - 4 * u + 1, d01 = (-6 * u2 + 6 * u) / h, d11 = 3 * u2 - 2 * u;
    out = out || {};
    out.s = h00 * o.s[lo] + h10 * h * o.vs[lo] + h01 * o.s[hi] + h11 * h * o.vs[hi];
    out.d = h00 * o.d[lo] + h10 * h * o.vd[lo] + h01 * o.d[hi] + h11 * h * o.vd[hi];
    out.vs = d00 * o.s[lo] + d10 * o.vs[lo] + d01 * o.s[hi] + d11 * o.vs[hi];
    out.vd = d00 * o.d[lo] + d10 * o.vd[lo] + d01 * o.d[hi] + d11 * o.vd[hi];
    out.as = o.as[lo] + (o.as[hi] - o.as[lo]) * u;
    out.run = o.run[lo];
    // on the racing line (w → 1 away from the ends of a stretch): its offset exactly at s, and its rate
    const w = o.w[lo] + (o.w[hi] - o.w[lo]) * u;
    if (w > 0) {
      const ln = frame.lineAt(out.s), dl = (frame.lineAt(out.s + 0.5) - frame.lineAt(out.s - 0.5)) * out.vs, dw = ((o.w[hi] - o.w[lo]) / h);
      out.vd = out.vd * (1 - w) + dl * w + (ln - out.d) * dw;
      out.d = out.d * (1 - w) + ln * w;
    }
    if (stand) out.vs = out.vd = out.as = 0;
    return out;
  };
  if (!src.isLive) {
    const tr = build();
    // (coords: a car's track coordinates over time – aero.js finds the zone's entry in them; stateLag: the time state()
    // is asked for is t − stateLag on these coordinates' clock)
    return { all: (t, into, vels) => tr.all(t, into, vels), state: (num, t, out) => stateOf(tr, num, t, out), coords: (num) => tr.coords[num] || null, degraded: () => tr.degraded || {}, stateLag: 0, telLag: lag, update() {}, lag, frame, snapped };
  }
  // ---- live (v0.74) ----
  // The cars are drawn LIVE_LAG behind the session's clock (see the constants). Each car's last LIVE_WINDOW ms are redone
  // when new positions or telemetry of it have come in – asked for every frame (update), a few cars a call, so no frame
  // carries the whole field's work (v0.73 and before redid twenty cars × 30 s inside one frame, once a second) – and the car's place
  // moves from the tracks as they were to the redone ones over LIVE_BLEND ms: the difference at the moment drawn is kept
  // as an offset and let go (the newest second is smoothed from one side; swapped in whole, the car stepped every second).
  // Whether the feed's positions are matched to one line, and the telemetry's lag, are looked at again every few seconds
  // until there is data enough to tell (v0.73 and before decided both at the first build – from a few seconds of data, for the whole
  // session: no racing line and no lag when the 3D view opened within half a minute of the first positions).
  const tr = new CarTracks(); tr.coords = {};
  const built = new Map(), blend = new Map(), last = new Map(), tmpA = {}, tmpB = {};
  // the speeds round the lap: each car's own (its last lap's) and the field's (a running mean)
  const nb = Math.ceil(frame.L / PROF_BIN), field = new Float32Array(nb).fill(NaN), own = new Map();
  const bin = (s) => Math.floor((((s % frame.L) + frame.L) % frame.L) / PROF_BIN) % nb;
  const profFor = (num) => {
    let mine = own.get(num); if (!mine) own.set(num, (mine = new Float32Array(nb).fill(NaN)));
    return {
      at(s) { const b = bin(s), v = mine[b]; return Number.isFinite(v) ? v : field[b]; },
      put(s, v) { if (!(v > 0)) return; const b = bin(s); mine[b] = v; field[b] = Number.isFinite(field[b]) ? field[b] * 0.9 + v * 0.1 : v; },
    };
  };
  let decidedAt = -Infinity, settled = false, shownT = null, wall = null, cursor = 0;
  // the car's state as it is drawn: the tracks' own, plus what is left of the offset to the tracks before the last redo
  const shown = (num, t, out) => {
    const st = stateOf(tr, num, t, out, true); if (!st) return null;
    const b = blend.get(num);
    if (b) { st.s += b.ds; st.d += b.dd; }
    return st;
  };
  // the offsets let go, by the wall's time since the last call
  const letGo = (dt) => {
    const k = 1 - Math.exp((-3 * dt) / (LIVE_BLEND / 1000));
    for (const [num, b] of blend) {
      const big = Math.abs(b.ds) / LIVE_CATCH, rate = b.ds < 0 ? Math.max(LIVE_SLEW_MIN, LIVE_SLEW * b.v, big) : Math.max(LIVE_SLEW_MIN, Math.min(0.6 * b.v, Math.max(LIVE_SLEW * b.v, big)));
      b.ds -= Math.sign(b.ds) * Math.min(Math.abs(b.ds) * k, rate * dt);
      b.dd -= Math.sign(b.dd) * Math.min(Math.abs(b.dd) * k, LIVE_SLEW_D * dt);
      if (Math.abs(b.ds) < 0.005 && Math.abs(b.dd) < 0.005) blend.delete(num);
    }
  };
  const stampOf = (num) => { const c = src.tracks.cars[num], car = src.car?.[num], m = car?.t?.length || 0; return [c.n, c.n ? c.t[c.n - 1] : 0, m ? car.t[m - 1] : 0]; };
  const dirty = (num) => { const b = built.get(num); if (!b) return true; const [n, last, tel] = stampOf(num); return b.n !== n || b.last !== last || b.tel !== tel || b.lag !== lag || b.snapped !== snapped; };
  const redo = (num) => {
    const c = src.tracks.cars[num], [n, last, tel] = stampOf(num);
    built.set(num, { n, last, tel, lag, snapped });
    if (!n) return;
    let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (c.t[m] < last - LIVE_WINDOW) lo = m + 1; else hi = m; }
    const out = newOut();
    smoothCar(c, lo, frame, world, src.car?.[num], out, lag ?? 0, !!snapped, 0, true, snapped ? profFor(num) : null);
    const before = shownT != null ? shown(num, shownT - LIVE_LAG, tmpA) : null;
    [tr.cars[num], tr.coords[num]] = pack(out);
    if (out.deg) (tr.degraded ||= {})[num] = out.deg; else if (tr.degraded) delete tr.degraded[num];
    blend.delete(num);
    const after = before ? stateOf(tr, num, shownT - LIVE_LAG, tmpB, true) : null;
    if (!after) return;
    // (s is counted from each build's own first sample: the same place can be whole laps apart in two builds)
    let ds = before.s - after.s; ds -= frame.L * Math.round(ds / frame.L);
    const dd = before.d - after.d;
    // (further than a car could be off: the data itself moved – a late feed caught up, a car back after a gap: shown at once)
    if (Math.abs(ds) <= LIVE_SNAP_M && Math.abs(dd) <= 10 && (Math.abs(ds) > 1e-3 || Math.abs(dd) > 1e-3)) blend.set(num, { ds, dd, v: Math.abs(after.vs) });
  };
  return {
    all(t, into = {}, vels) {
      const out = {}, tq = t - LIVE_LAG;
      for (const num of Object.keys(src.tracks.cars)) {
        const p = into[num] || (into[num] = [0, 0, 0]), v = vels ? vels[num] || (vels[num] = [0, 0, 0]) : null, own = tr.cars[num], end = own ? tr.coords[num].end : null;
        // (a car on a stretch without an end: drawn as long as its state is – LIVE_HOLD past its newest position)
        if (end != null && tq - end > LIVE_HOLD) continue;
        if ((own ? tr : src.tracks).at(num, tq, p, v)) out[num] = p;
      }
      return out;
    },
    state(num, t, out) {
      const tq = t - LIVE_LAG, st = stateOf(tr, num, tq, out, true);
      let L = last.get(num);
      if (!st) {
        // (a moment without: on from the last state drawn – not a standing car's)
        if (!L || !(tq > L.t) || tq - L.t > LIVE_GAP || L.vs === 0) return null;
        out ||= {}; out.s = L.s + L.vs * ((tq - L.t) / 1000); out.d = L.d; out.vs = L.vs; out.vd = 0; out.as = 0; out.run = L.run; L.gap = true;
        return out;
      }
      if (L?.gap) {
        // back: the difference eased out, as after a redo
        let ds = L.s + L.vs * ((tq - L.t) / 1000) - st.s; ds -= frame.L * Math.round(ds / frame.L);
        const dd = L.d - st.d;
        if (Math.abs(ds) <= LIVE_SNAP_M && Math.abs(dd) <= 10) blend.set(num, { ds, dd, v: Math.abs(st.vs) }); else blend.delete(num);
      }
      const b = blend.get(num);
      if (b) { st.s += b.ds; st.d += b.dd; b.v = Math.abs(st.vs); }
      if (!L) last.set(num, (L = {}));
      L.t = tq; L.s = st.s; L.d = st.d; L.vs = st.vs; L.run = st.run; L.gap = false;
      return st;
    },
    coords(num) { return tr.coords[num] || null; }, degraded() { return tr.degraded || {}; }, stateLag: LIVE_LAG,   // (live: rebuilt from the data so far – nothing ahead of now)
    // now: the wall's clock (ms, performance.now()); t: the session's time shown (LiveSource.now()). Call it every frame
    // before the cars are placed. Returns how many cars were redone in this call.
    update(now, t = null) {
      if (wall != null && now > wall) letGo(Math.min(0.25, (now - wall) / 1000));
      wall = now; if (t != null) shownT = t;
      if (!settled && now - decidedAt >= LIVE_DECIDE_MS) {
        decidedAt = now;
        const info = {}, l = telemetryLag(src, 40, info, true); if (l != null) lag = l;
        if (snapped == null) snapped = isSnapped(src, frame, world, 3);
        settled = l != null && snapped != null && info.pairs >= LIVE_SETTLED;
      }
      const nums = Object.keys(src.tracks.cars), n = nums.length; if (!n) return 0;
      const t0 = performance.now(); let done = 0;
      for (let i = 0; i < n; i++) {
        const num = nums[(cursor + i) % n];
        if (!dirty(num)) continue;
        redo(num); done++;
        if (done >= LIVE_CARS || performance.now() - t0 > LIVE_SLICE_MS) { cursor = (cursor + i + 1) % n; break; }
      }
      return done;
    },
    get telLag() { return lag ?? 0; }, frame, get snapped() { return !!snapped; },   // (telLag, not lag: the live pit / start placement read sm.lag – undefined live – and keep doing so)
  };
}

// Development: how steady the cars are over [t0, t1] – for every car on the track every 50 ms:
//   lateral: RMS of the across-track position minus its own 2 s average (weaving), metres
//   heading: RMS of (heading − lap line direction) minus its 2 s average (wobble), degrees
//   speed:   RMS of (speed along the track − telemetry speed), km/h
export function steadiness(tracks, src, world, t0, t1, lag = 0) {
  const frame = trackFrame(world), c0 = world.center, res = { lateral: [], heading: [], speed: [] };
  const into = {}, vels = {};
  const series = {};
  for (let t = t0; t <= t1; t += 50) {
    const pos = tracks.all(t, into, vels);
    for (const [num, p] of Object.entries(pos)) {
      const x = p[0] * DM - c0.x, z = -(p[1] * DM - c0.z), pr = frame.project(x, z);
      if (!pr || Math.abs(pr.d) > 15) continue;
      const v = vels[num], vx = v[0] * 100, vz = -v[1] * 100, sp = Math.hypot(vx, vz);
      if (sp < 15) continue;
      const head = Math.atan2(vx, vz) - Math.atan2(pr.sample.tan.x, pr.sample.tan.z), hw = Math.atan2(Math.sin(head), Math.cos(head));
      const tel = src.carAt ? src.carAt(num, t + lag) : null;
      (series[num] || (series[num] = [])).push([t, pr.d, hw, tel ? sp * 3.6 - tel.speed : null]);
    }
  }
  for (const list of Object.values(series)) {
    const t = list.map((r) => r[0]), dS = gauss(t, list.map((r) => r[1]), 700), hS = gauss(t, list.map((r) => r[2]), 700);
    list.forEach((r, i) => { res.lateral.push(r[1] - dS[i]); res.heading.push((r[2] - hS[i]) * 57.3); if (r[3] != null && Math.abs(r[3]) < 80) res.speed.push(r[3]); });
  }
  const rms = (a) => +Math.sqrt(a.reduce((x, y) => x + y * y, 0) / Math.max(1, a.length)).toFixed(3);
  return { lateralM: rms(res.lateral), headingDeg: rms(res.heading), speedKmh: rms(res.speed), samples: res.lateral.length };
}
