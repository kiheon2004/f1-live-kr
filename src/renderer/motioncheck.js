// Development: how evenly the cars move ON SCREEN – from a recording of the real frames (map3d.js Map3D.motionRec: the
// frame loop's own frames, the app's own clock, a live source fed batch by batch), not from a clock driven by hand.
// (poseScan and the like step the session's time themselves: they never pass through what a live session does between
// two batches of positions – the newest data running out, the steadied tracks being redone – nor through a late frame.)
//
// A car's telemetry says how fast it is going; a drawn car that moves evenly covers speed × time every frame. Against
// that, per car and frame:
//   held    – it covered under a quarter of that (a car at 200 km/h standing still on screen)
//   jump    – it covered JUMP_M more than that, or went backwards (it leaps to catch up, or is put back)
//   across  – it moved sideways faster than ACROSS_V (no car on the tarmac does; a line being swapped under it does)
// and for the frames themselves: how far apart they came, which came late, how regularly, and what was running then.
//
// frames: [{ now (ms, the frame's own time), t (ms, the session's time shown), carsMs, smoothMs (ms the steadied tracks
//           took to redo in this frame, 0: not redone), uiMs? (ms the panels took in it), cars: { num: [x, z, yaw, v (m/s, telemetry) | null, tag] } }]
export const HELD_SHARE = 0.25, JUMP_M = 1.5, BACK_M = 0.5, ACROSS_V = 10, MIN_V = 15;

const quant = (a, p) => { if (!a.length) return null; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r2 = (v) => (v == null ? null : +v.toFixed(2));

export function motionStats(frames, o = {}) {
  const minV = o.minV ?? MIN_V, n = frames.length;
  const out = { frames: n, secs: n > 1 ? r2((frames[n - 1].now - frames[0].now) / 1000) : 0 };
  // ---- the cars ----
  let carSecs = 0, heldMs = 0, holds = 0, longest = 0, sqErr = 0, pairs = 0;
  const jumps = [], backs = [], sides = [], holdLens = [], tags = {}, byTag = {}, perSec = [], run = new Map();
  const examples = [];
  for (let i = 1; i < n; i++) {
    const A = frames[i - 1], B = frames[i], dtw = B.now - A.now, dts = (B.t - A.t) / 1000;
    if (!(dts > 0) || dts > 0.25 || !(dtw > 0)) { run.clear(); continue; }   // (paused, or a seek: nothing to hold against)
    const sec = Math.floor((B.now - frames[0].now) / 1000), P = perSec[sec] || (perSec[sec] = { carMs: 0, heldMs: 0, jumps: 0 });
    for (const num of Object.keys(B.cars)) {
      const a = A.cars[num], b = B.cars[num];
      tags[b[4]] = (tags[b[4]] || 0) + 1;
      if (!a) { run.delete(num); continue; }
      if (a[3] == null || b[3] == null || a[3] < minV || b[3] < minV) { run.delete(num); continue; }
      const dx = b[0] - a[0], dz = b[1] - a[1];
      // (along and across the heading the car is drawn with – the mean of the two frames')
      const yaw = Math.atan2(Math.sin(a[2]) + Math.sin(b[2]), Math.cos(a[2]) + Math.cos(b[2])), along = Math.sin(yaw) * dx + Math.cos(yaw) * dz, across = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
      const want = ((a[3] + b[3]) / 2) * dts, tag = a[4] === b[4] ? b[4] : a[4] + ">" + b[4];
      carSecs += dtw / 1000; P.carMs += dtw; pairs++; sqErr += (along - want) ** 2;
      const held = along < HELD_SHARE * want;
      if (held) { heldMs += dtw; P.heldMs += dtw; run.set(num, (run.get(num) || 0) + dtw); }
      else if (run.get(num)) { const len = run.get(num); holds++; holdLens.push(len); if (len > longest) longest = len; run.delete(num); if (len >= 100 && examples.length < (o.examples ?? 12)) examples.push({ at: r2((B.now - frames[0].now) / 1000), num, kind: "hold", ms: Math.round(len), kmh: Math.round(b[3] * 3.6), tag }); }
      let kind = null, mag = 0;
      if (along - want > JUMP_M) { kind = "jump"; mag = along - want; jumps.push(mag); }
      else if (along < -BACK_M) { kind = "back"; mag = -along; backs.push(mag); }
      if (Math.abs(across) > Math.max(0.3, ACROSS_V * dts)) { sides.push(Math.abs(across)); if (!kind) { kind = "across"; mag = Math.abs(across); } }
      if (kind) { P.jumps++; (byTag[tag] ||= {})[kind] = (byTag[tag][kind] || 0) + 1; if (examples.length < (o.examples ?? 12)) examples.push({ at: r2((B.now - frames[0].now) / 1000), num, kind, m: r2(mag), kmh: Math.round(b[3] * 3.6), tag }); }
    }
  }
  for (const len of run.values()) { holds++; holdLens.push(len); if (len > longest) longest = len; }
  const mins = carSecs / 60 || 1;
  out.cars = {
    carSecs: r2(carSecs),
    // of every second a car at speed is on screen: ms it stood still
    heldMsPerSec: carSecs ? Math.round(heldMs / carSecs) : null, holdsPerMin: r2(holds / mins), holdMs: { p50: r2(quant(holdLens, 0.5)), max: r2(longest) },
    jumpsPerMin: r2(jumps.length / mins), jumpM: { p50: r2(quant(jumps, 0.5)), p95: r2(quant(jumps, 0.95)), max: r2(jumps.length ? Math.max(...jumps) : null) },
    backsPerMin: r2(backs.length / mins), backM: { max: r2(backs.length ? Math.max(...backs) : null) },
    acrossPerMin: r2(sides.length / mins), acrossM: { p50: r2(quant(sides, 0.5)), max: r2(sides.length ? Math.max(...sides) : null) },
    // how far a frame's step is off what the car's speed makes it, RMS (0: perfectly even)
    stepErrM: pairs ? +Math.sqrt(sqErr / pairs).toFixed(3) : null,
    tags, byTag, examples,
  };
  out.perSec = perSec.map((p) => (p && p.carMs ? [Math.round((p.heldMs / p.carMs) * 1000), p.jumps] : [null, 0]));
  // ---- the frames ----
  const dt = []; for (let i = 1; i < n; i++) dt.push(frames[i].now - frames[i - 1].now);
  const med = quant(dt, 0.5) || 16.7, lateAt = [], late = [];
  for (let i = 1; i < n; i++) if (dt[i - 1] > Math.max(med * 1.6, med + 8)) { lateAt.push(frames[i].now); late.push(i); }
  const gaps = []; for (let k = 1; k < lateAt.length; k++) gaps.push(lateAt[k] - lateAt[k - 1]);
  const redo = frames.filter((f) => f.smoothMs > 0).map((f) => f.smoothMs), redoAt = new Set(); frames.forEach((f, i) => { if (f.smoothMs > 0) redoAt.add(i); });
  // (a frame comes late when the work of the frame before it, or its own, ran long)
  const withRedo = late.filter((i) => redoAt.has(i) || redoAt.has(i - 1)).length;
  const redoGaps = [], ra = [...redoAt].map((i) => frames[i].now); for (let k = 1; k < ra.length; k++) redoGaps.push(ra[k] - ra[k - 1]);
  const cm = frames.map((f) => f.carsMs).filter((v) => v != null);
  // (the panels – app.js paceUi: a few ms of them in a frame, every 250 ms –: late frames that came with 2 ms or more of them)
  const um = frames.map((f) => f.uiMs).filter((v) => v != null), withUi = late.filter((i) => (frames[i].uiMs || 0) >= 2 || (frames[i - 1]?.uiMs || 0) >= 2).length;
  out.frame = {
    fps: out.secs ? r2((n - 1) / out.secs) : null,
    dtMs: { p50: r2(med), p95: r2(quant(dt, 0.95)), p99: r2(quant(dt, 0.99)), max: r2(dt.length ? Math.max(...dt) : null) },
    late: late.length, latePerMin: out.secs ? r2(late.length / (out.secs / 60)) : null, lateEveryMs: r2(quant(gaps, 0.5)), over33: dt.filter((v) => v > 33.4).length, over50: dt.filter((v) => v > 50).length,
    // the steadied tracks redone inside a frame (live): how often, how long it took, and how many late frames came with it
    redo: { n: redo.length, everyMs: r2(quant(redoGaps, 0.5)), ms: { p50: r2(quant(redo, 0.5)), max: r2(redo.length ? Math.max(...redo) : null) }, lateWithRedo: withRedo, lateWithout: late.length - withRedo },
    carsMs: { p50: r2(quant(cm, 0.5)), p99: r2(quant(cm, 0.99)), max: r2(cm.length ? Math.max(...cm) : null) },
    ui: um.length ? { ms: { p50: r2(quant(um, 0.5)), p99: r2(quant(um, 0.99)), max: r2(Math.max(...um)) }, framesWith2ms: um.filter((v) => v >= 2).length, lateWithUi: withUi } : null,
  };
  return out;
}
