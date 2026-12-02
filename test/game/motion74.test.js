// v0.74: the game's cars move as evenly as the race clock does.
// The render time (runner.js) runs at the clock's own pace a steady distance behind it – before, it sat "one frame's
// worth" behind, that worth taken from the steps the last frames ran (0 or 1 at 1×, 3 or 4 at 10×): it swung with every
// frame, stood still where it fell behind its last value, and stuck to the newest snapshot. Between two snapshots a car's
// place goes from one place and speed to the next (present.js alongAt) – before, straight from place to place: its speed
// changed in a kink at every snapshot, every 50 ms at 1×.
const test = require("node:test");
const assert = require("node:assert");

const load = async () => ({ ...(await import("../../src/renderer/game/runner.js")), ...(await import("../../src/renderer/game/present.js")) });

// a race that only keeps time: a step is 50 ms; the wall clock is the frames' (60 fps, ±2 ms of jitter; `late`: that share
// of the frames comes two to four frames late, as a busy machine's do – the 3D view measured 5–70 late frames in 15 s)
function play(GameRunner, speed, frames = 600, seed = 3, late = 0) {
  const race = { state: { t: 0, finished: false }, cars: [] };
  const engine = { step: (r) => { r.state.t += 50; }, snapshot: (r) => ({ t: r.state.t, cars: [] }) };
  let wall = 1000, s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const R = new GameRunner(race, engine, { now: () => wall });
  R.setSpeed(speed);
  const rows = [];
  for (let i = 0; i < frames; i++) {
    const dw = (rnd() < late ? 2 + Math.floor(rnd() * 3) : 1) * (1000 / 60) + (rnd() - 0.5) * 4;
    wall += dw;
    const before = R.renderT;
    R.frame();
    rows.push({ dw, inc: R.renderT - before, r: R.renderT, newest: R.latest().t, oldest: R.buf[0].t });
  }
  return rows;
}

for (const speed of [1, 2, 10, 30, 60]) {
  test(`game ${speed}×: the render time runs at the clock's pace – no frame stands still, none leaps`, async () => {
    const { GameRunner } = await load();
    const rows = play(GameRunner, speed).slice(120);   // (after two seconds: the distance behind settled)
    let stood = 0, sq = 0, want = 0;
    for (const x of rows) {
      assert.ok(x.r >= x.oldest - 1e-9 && x.r <= x.newest + 1e-9, `render ${x.r} outside [${x.oldest}, ${x.newest}]`);
      if (x.inc <= 0) stood++;
      sq += (x.inc - x.dw * speed) ** 2; want += x.dw * speed;
    }
    const rel = Math.sqrt(sq / rows.length) / (want / rows.length);
    assert.strictEqual(stood, 0, `${stood} frames stood still`);
    // (each frame's step within a few % of what the wall's time × the speed makes it)
    assert.ok(rel < 0.03, `steps off the clock's pace by ${(rel * 100).toFixed(1)} % (RMS)`);
  });
}

for (const speed of [1, 5]) {
  test(`game ${speed}×, late frames: the render time keeps to the wall's clock`, async () => {
    // (up to v0.73: the distance behind was taken from the steps the last frame ran – a late frame ran more, the render time
    // stood where it fell behind, then caught up: 12.7 ms off the clock a frame at 5×, the cars drawn in fits)
    const { GameRunner } = await load();
    const rows = play(GameRunner, speed, 900, 5, 0.08).slice(120);
    let sq = 0, stood = 0; for (const x of rows) { sq += (x.inc - x.dw * speed) ** 2; if (x.inc <= 0) stood++; }
    const err = Math.sqrt(sq / rows.length);
    assert.strictEqual(stood, 0);
    assert.ok(err < (speed === 1 ? 1 : 3), `${err.toFixed(2)} ms off the clock a frame`);
  });
}

test("game: the clock steps with the frames' own time, not with when in the frame it runs", async () => {
  // (the 3D view's frame starts at its timestamp; the runner runs after 1–12 ms of other work, a different amount each frame)
  const { GameRunner } = await load();
  const race = { state: { t: 0, finished: false }, cars: [] };
  const engine = { step: (r) => { r.state.t += 50; }, snapshot: (r) => ({ t: r.state.t, cars: [] }) };
  let ts = 1000, work = 0, s = 9; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const R = new GameRunner(race, engine, { now: () => ts + work });
  R.setSpeed(1);
  let sq = 0, n = 0;
  for (let i = 0; i < 600; i++) {
    ts += 1000 / 60; work = 1 + rnd() * 11;
    const before = R.renderT; R.frame(ts);
    if (i > 120) { sq += (R.renderT - before - 1000 / 60) ** 2; n++; }
  }
  const err = Math.sqrt(sq / n);
  assert.ok(err < 0.5, `${err.toFixed(2)} ms off the frames' clock a frame (read when it runs: ~4.5)`);
});

for (const speed of [1, 10]) {
  test(`game ${speed}×, a 120 Hz screen: the 3D view's frame, before the game's in each refresh, draws the time of its own moment`, async () => {
    // (the 3D view draws every other refresh; its frame callback runs first, the runner's after it. Up to v0.73,
    // without renderAt: it drew the refresh before's render time – off its own frames' clock by 3–11 ms RMS in the app)
    const { GameRunner } = await load();
    const race = { state: { t: 0, finished: false }, cars: [] };
    const engine = { step: (r) => { r.state.t += 50; }, snapshot: (r) => ({ t: r.state.t, cars: [] }) };
    let ts = 1000, s = 11; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const R = new GameRunner(race, engine, { now: () => ts + 0.5 });
    R.setSpeed(speed);
    let lastDraw = null, prevNew = null, prevOld = null, sqNew = 0, sqOld = 0, n = 0, back = 0;
    for (let i = 0; i < 1800; i++) {
      // refreshes 8.3 ms apart ± 1 ms; 6 % of them a refresh or two late
      ts += (rnd() < 0.06 ? 1 + Math.ceil(rnd() * 2) : 1) * (1000 / 120) + (rnd() - 0.5) * 2;
      if (lastDraw == null || ts - lastDraw >= 1000 / 60 - 4) {
        // the 3D view's frame: its time now, and the old way's (the last frame's render time)
        const tNew = R.pair(ts).renderT, tOld = R.pair().renderT;
        if (prevNew != null && i > 240) {
          const want = (ts - lastDraw) * speed; sqNew += (tNew - prevNew - want) ** 2; sqOld += (tOld - prevOld - want) ** 2; n++;
          if (tNew < prevNew) back++;
        }
        lastDraw = ts; prevNew = tNew; prevOld = tOld;
      }
      R.frame(ts);
    }
    const eNew = Math.sqrt(sqNew / n), eOld = Math.sqrt(sqOld / n);
    assert.strictEqual(back, 0);
    assert.ok(eNew < 0.6 * speed && eNew < eOld / 3, `drawn time off the 3D view's clock by ${eNew.toFixed(2)} ms a frame (the refresh before's: ${eOld.toFixed(2)})`);
  });
}

test("game: between two snapshots a car goes from one place and speed to the next – no kink, never back, never past", async () => {
  const { alongAt } = await load();
  // 50 ms at 60 → 64 m/s, 3.1 m covered
  const h = 0.05, va = 60, vb = 64, ds = 3.1;
  assert.ok(Math.abs(alongAt(ds, va, vb, h, 0)) < 1e-12 && Math.abs(alongAt(ds, va, vb, h, 1) - ds) < 1e-12);
  const e = 1e-6, slope = (f) => (alongAt(ds, va, vb, h, f + e) - alongAt(ds, va, vb, h, f - e)) / (2 * e) / h;
  assert.ok(Math.abs(slope(e) - va) < 0.01 && Math.abs(slope(1 - e) - vb) < 0.01, `speeds at the ends ${slope(e)}, ${slope(1 - e)}`);
  // the speed drawn across two intervals meets at the snapshot (linear: 62 → 64 m/s, a kink there)
  const next = (f) => (alongAt(3.25, 64, 66, h, f + e) - alongAt(3.25, 64, 66, h, f - e)) / (2 * e) / h;
  assert.ok(Math.abs(slope(1 - e) - next(e)) < 0.02);
  // speeds that don't fit the way (a stale one): still forward all the way, inside [0, ds]
  let last = 0;
  for (let f = 0; f <= 1.0001; f += 0.01) { const x = alongAt(ds, 300, 0, h, Math.min(1, f)); assert.ok(x >= last - 1e-12 && x <= ds + 1e-9); last = x; }
  // no speeds: as before
  assert.strictEqual(alongAt(ds, undefined, 64, h, 0.5), ds * 0.5);
});
