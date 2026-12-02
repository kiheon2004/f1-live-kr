// Live motion: a car drawn from a LIVE feed moves as evenly as its telemetry says it drives.
// The feed is played the way it arrives – positions four to a batch, a batch about every second (0.7–1.35 s, now and
// then over 2 s), the telemetry in batches of its own – into the real LiveSource, and the steadied tracks (smooth.js)
// are asked frame by frame on a clock that runs with the frames, as the 3D view does (map3d.js updateCars). What is
// drawn is judged by motioncheck.js motionStats: ms a second the car stands still, its leaps along and across.
// (Tools that step the session's time over a finished recording never pass through this: there the data never runs out.)
const test = require("node:test");
const assert = require("node:assert");
const RK = require("../src/renderer/replay.js");

const T0 = Date.UTC(2026, 8, 6, 13, 0, 0);
// a 3 km circle; the racing line weaves ±3 m across it (so being on or off it shows)
function circle(L = 3000, n = 1500) {
  const R = L / (2 * Math.PI), samples = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; samples.push({ i, p: { x: R * Math.cos(a), y: 0, z: R * Math.sin(a) }, tan: { x: -Math.sin(a), z: Math.cos(a) }, nor: { x: -Math.cos(a), z: -Math.sin(a) }, L: 6, R: -6, line: 3 * Math.sin((i / n) * 12 * Math.PI) }); }
  const nearest = (x, z) => { const a = Math.atan2(z, x), i = ((Math.round((a / (2 * Math.PI)) * n) % n) + n) % n, s = samples[i]; return [s, Math.hypot(x - s.p.x, z - s.p.z)]; };
  return { samples, center: { x: 0, y: 0, z: 0 }, grid: { nearest }, R, L };
}
// a small seeded generator (the runs are the same every time)
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// The feed of `cars` cars for `secs` s: [{ at, topic, data }] in arrival order. Each car's speed swings 35–85 m/s on
// its own phase; positions lie on the lap line (as F1's do), sampled every 200–320 ms; a batch's arrival is its newest
// sample's stamp (as in the recordings). o.gaps: ms between batches (default: as measured); o.long: [[at s, ms]] long gaps.
// o.brake: instead, 85 m/s with a stop on the brakes every 11 s – 5 g down to 35 m/s, then up again at 1.2 g.
function feed({ secs = 70, cars = 6, seed = 7, long = [], telShift = 180, brake = false } = {}, world) {
  const rnd = rng(seed), out = [];
  const lap = (t) => { const u = ((t % 11000) + 11000) % 11000; return u < 1000 ? 85 - 50 * (u / 1000) : Math.min(85, 35 + 12 * ((u - 1000) / 1000)); };
  const v = brake ? (k, t) => lap(t + k * 1700) : (k, t) => 60 + 25 * Math.sin((2 * Math.PI * t) / 9000 + k * 2.1);
  const sOf = []; for (let k = 0; k < cars; k++) { const S = [k * 400]; for (let ms = 1; ms <= secs * 1000 + 5000; ms++) S.push(S[ms - 1] + v(k, ms) / 1000); sOf.push(S); }
  for (const [topic, phase] of [["Position", 0], ["CarData", 430]]) {
    let at = 1000 + phase, sent = at - 1100;
    while (at < secs * 1000) {
      // the samples of this batch: from the newest back, 200–320 ms apart, none at or before the last one sent
      const stamps = [at]; while (stamps[0] - 200 > sent + 150) stamps.unshift(stamps[0] - (200 + Math.floor(rnd() * 120)));
      if (topic === "Position") {
        out.push({ at: T0 + at, topic, data: { Position: stamps.map((ms) => ({ Timestamp: new Date(T0 + ms).toISOString(), Entries: Object.fromEntries(Array.from({ length: cars }, (_, k) => { const a = (sOf[k][ms] / world.L) * 2 * Math.PI; return [String(k + 1), { X: Math.round((world.R * Math.cos(a)) / 0.1), Y: Math.round(-(world.R * Math.sin(a)) / 0.1), Z: 0 }]; })) })) } });
      } else {
        // (the telemetry's stamps run telShift ms ahead of the positions' clock: smooth.js finds that lag itself)
        out.push({ at: T0 + at, topic, data: { Entries: stamps.map((ms) => ({ Utc: new Date(T0 + ms).toISOString(), Cars: Object.fromEntries(Array.from({ length: cars }, (_, k) => [String(k + 1), { Channels: { 0: 11000, 2: Math.round(v(k, ms + telShift) * 3.6), 3: 7, 4: 100, 5: 0, 45: 0 } }])) })) } });
      }
      sent = at;
      const lg = long.find(([s]) => at <= s * 1000 && at + 1400 > s * 1000 && topic === "Position");
      at += lg ? lg[1] : 700 + Math.floor(rnd() * 650);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

// Plays the feed into a LiveSource as the frames go by (fps) and records what would be drawn: motionStats' frames.
async function play(messages, world, { fps = 60, from = 45, secs = 20, mods } = {}) {
  const { smoothedTracks } = mods, live = new RK.LiveSource();
  const sm = smoothedTracks(live, world, RK.CarTracks), frames = [], P = [0, 0, 0], D = [0, 0], st = {};
  let k = 0;
  const end = T0 + (from + secs) * 1000;
  for (let now = T0 + 1000; now <= end; now += 1000 / fps) {
    while (k < messages.length && messages[k].at <= now) { const m = messages[k++]; live.applyOne(m.at, m.topic, m.data); }
    live.t = now;
    sm.update(now, live.t);
    if (now < T0 + from * 1000) continue;
    const row = { now, t: live.t, carsMs: 0, smoothMs: 0, cars: {} };
    for (const num of Object.keys(live.tracks.cars)) {
      const q = sm.state(num, live.t, st); if (!q) continue;
      sm.frame.at(q.s, q.d, P, D);
      const tel = live.carAt(num, live.t - sm.stateLag);
      row.cars[num] = [P[0], P[2], Math.atan2(D[0], D[1]), tel ? tel.speed / 3.6 : null, "trk", q.d - sm.frame.lineAt(q.s)];
    }
    frames.push(row);
  }
  return { frames, sm, live };
}

const load = async () => ({ ...(await import("../src/renderer/smooth.js")), ...(await import("../src/renderer/motioncheck.js")) });

test("live: a car at speed never stands still between two batches of positions, and never leaps", async () => {
  const mods = await load(), world = circle();
  const { frames, sm } = await play(feed({}, world), world, { mods });
  const r = mods.motionStats(frames);
  if (process.env.LIVEMOTION_PRINT) console.log(JSON.stringify({ lag: sm.telLag, snapped: sm.snapped, drawLag: sm.stateLag, cars: r.cars }));
  assert.ok(r.cars.carSecs > 100, `car seconds ${r.cars.carSecs}`);
  // (told from the data of the first half minute, not at the first build: v0.73 and before decided both then, for good)
  assert.strictEqual(sm.snapped, true, "the feed's positions are on one line");
  assert.ok(Math.abs(sm.telLag + 180) <= 60, `the telemetry's lag found: ${sm.telLag} ms`);
  assert.ok(r.cars.heldMsPerSec <= 2, `held ${r.cars.heldMsPerSec} ms a second`);
  assert.strictEqual(r.cars.jumpsPerMin, 0, `jumps ${JSON.stringify(r.cars.jumpM)} ${JSON.stringify(r.cars.examples.slice(0, 3))}`);
  assert.strictEqual(r.cars.backsPerMin, 0); assert.strictEqual(r.cars.acrossPerMin, 0, JSON.stringify(r.cars.acrossM));
  // a frame's step within 0.15 m of what its speed makes it (60 m/s: 1 m a frame)
  assert.ok(r.cars.stepErrM < 0.15, `step error ${r.cars.stepErrM} m`);
  // on the racing line all the while (not sliding to the feed's line and back with every batch)
  let off = 0; for (const f of frames) for (const c of Object.values(f.cars)) off = Math.max(off, Math.abs(c[5]));
  assert.ok(off < 0.25, `off the racing line by ${off.toFixed(2)} m`);
});

test("live: a gap of 2.6 s between batches – the car runs on by its telemetry, then joins the data without a leap", async () => {
  const mods = await load(), world = circle();
  const { frames } = await play(feed({ long: [[50, 2600], [58, 2300]] }, world), world, { mods });
  const r = mods.motionStats(frames);
  if (process.env.LIVEMOTION_PRINT) console.log(JSON.stringify(r.cars));
  assert.ok(r.cars.heldMsPerSec <= 2, `held ${r.cars.heldMsPerSec} ms a second`);
  assert.strictEqual(r.cars.jumpsPerMin, 0, JSON.stringify(r.cars.examples.slice(0, 3)));
  assert.strictEqual(r.cars.backsPerMin, 0);
  assert.ok(r.cars.stepErrM < 0.3, `step error ${r.cars.stepErrM} m`);
});

test("live: braking at 5 g while the telemetry's batch is behind the positions' – no stop, no step back, no leap", async () => {
  // (the newest positions have no speed behind them yet: the distance there is a guess. Taken into the correction they
  // pulled the car back each second in every braking zone, and three of them made the whole stretch a "late feed")
  const mods = await load(), world = circle();
  const { frames, sm } = await play(feed({ brake: true }, world), world, { mods });
  const r = mods.motionStats(frames);
  if (process.env.LIVEMOTION_PRINT) console.log(JSON.stringify(r.cars));
  assert.deepStrictEqual(sm.degraded(), {}, "no stretch taken for a late feed");
  assert.ok(r.cars.heldMsPerSec <= 2, `held ${r.cars.heldMsPerSec} ms a second`);
  assert.strictEqual(r.cars.jumpsPerMin, 0, JSON.stringify(r.cars.examples.slice(0, 3)));
  assert.strictEqual(r.cars.backsPerMin, 0);
  assert.ok(r.cars.stepErrM < 0.25, `step error ${r.cars.stepErrM} m`);
});

test("live: the feed stops for good – the car runs on a moment, stands, and is gone after 4 s", async () => {
  const mods = await load(), world = circle();
  const msgs = feed({ secs: 50 }, world), last = Math.max(...msgs.filter((m) => m.topic === "Position").map((m) => m.at));
  const { sm, live } = await play(msgs, world, { mods, from: 49, secs: 1 });
  const at = (ms) => { live.t = last + ms + sm.stateLag; sm.update(live.t, live.t); return sm.state("1", live.t, {}); };
  const a = at(100), b = at(1100), c = at(3500), d = at(3900);
  assert.ok(a && b && c && d, "drawn up to 4 s past the last position");
  assert.ok(b.s - a.s > 30 && b.vs > 30, `ran on ${(b.s - a.s).toFixed(1)} m in the second after its last position, at ${b.vs.toFixed(0)} m/s`);
  assert.ok(Math.abs(d.s - c.s) < 0.01 && d.vs === 0, "standing by then");
  assert.strictEqual(at(4500), null, "gone after 4 s");
});

test("live: the steadied tracks are redone a car at a time – no call takes the whole field's work", async () => {
  const mods = await load(), world = circle();
  const msgs = feed({ cars: 20, secs: 50 }, world), live = new RK.LiveSource(), sm = mods.smoothedTracks(live, world, RK.CarTracks);
  let k = 0, calls = 0, redone = 0, most = 0;
  for (let now = T0 + 1000; now <= T0 + 50000; now += 1000 / 60) {
    while (k < msgs.length && msgs[k].at <= now) { const m = msgs[k++]; live.applyOne(m.at, m.topic, m.data); }
    live.t = now;
    const n = sm.update(now, live.t) || 0;
    if (now > T0 + 40000) { calls++; redone += n; most = Math.max(most, n); }
  }
  // (every car is redone about twice a second – once for its positions, once for its telemetry)
  assert.ok(redone / 10 >= 20, `cars redone a second: ${redone / 10}`);
  assert.ok(most <= 8, `most cars redone in one frame: ${most}`);
  for (let n = 1; n <= 20; n++) assert.ok(sm.state(String(n), live.t, {}), `car ${n} drawn`);
});
