// v0.74: a drawn car's heading turns no faster than the car can at its speed (heading.js turnStep, map3d.js updateCars).
// The path's direction carries the car's motion across the track – the start's traffic room and its rate, which turns
// round within a frame: on Silverstone's first lap (2026 British GP, Brooklands, 39.5–46.5 s after the start, a trace
// every 67 ms) car 87 at 40 km/h was turned 22° and back within 0.4 s, near-standing cars 4–10° a sample.
const test = require("node:test");
const assert = require("node:assert");

const load = () => import("../src/renderer/heading.js");
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = 180 / Math.PI;

// the drawn heading as map3d.js eases it, 60 frames a second, towards the path's heading pathAt(t)
function draw(turnStep, pathAt, speedAt, secs, ease = 30) {
  const out = []; let yaw = pathAt(0);
  for (let i = 1; i <= secs * 60; i++) {
    const t = i / 60, sdt = 1 / 60, dy = wrap(pathAt(t) - yaw);
    yaw += turnStep ? turnStep(dy, 1 - Math.exp(-sdt * ease), sdt, speedAt(t)) : dy * (1 - Math.exp(-sdt * ease));
    out.push([t, yaw, pathAt(t)]);
  }
  return out;
}

test("40 km/h, the path's heading kicked 22° in 67 ms by the traffic room's rate: the car turns no faster than a car can", async () => {
  const { turnStep, TURN_R } = await load();
  const v = 40 / 3.6;
  // (Brooklands, car 87: −0.16 rad, then −0.54 within a 67 ms sample, back to −0.30 over the next 0.3 s)
  const path = (t) => (t < 1 ? -0.16 : t < 1.067 ? -0.16 - 0.38 * ((t - 1) / 0.067) : Math.min(-0.3, -0.54 + 0.24 * ((t - 1.067) / 0.33)) + (t > 1.4 ? 0.14 : 0));
  const rows = draw(turnStep, path, () => v, 2), old = draw(null, path, () => v, 2);
  const step = (r) => Math.max(...r.slice(1).map((x, i) => Math.abs(wrap(x[1] - r[i][1])) * DEG));
  const swing = (r) => (-0.16 - Math.min(...r.map((x) => x[1]))) * DEG;
  // at most v / TURN_R rad a second: 1.6 rad/s – 1.5° a frame (before: 4.7°, the whole kick within four frames). The
  // swing itself is what a car could make at 40 km/h in 0.4 s (1.8 g across): smaller, not gone (16° against 19°)
  assert.ok(step(rows) <= (v / TURN_R / 60) * DEG + 1e-9, `${step(rows).toFixed(2)}° a frame`);
  assert.ok(step(old) > 4 && swing(old) > 18, `before: ${step(old).toFixed(1)}° a frame, ${swing(old).toFixed(1)}° swing`);
  assert.ok(swing(rows) < swing(old) - 2, `swing ${swing(rows).toFixed(1)}° (before ${swing(old).toFixed(1)}°)`);
});

test("near standing (2 km/h): the heading barely turns; standing: it still comes round, slowly", async () => {
  const { turnStep, TURN_MIN } = await load();
  const path = (t) => (t < 0.5 ? 0 : 0.2);
  const crawl = draw(turnStep, path, () => 2 / 3.6, 2), stand = draw(turnStep, path, () => 0, 2);
  const crawlTurn = crawl[crawl.length - 1][1] * DEG, standTurn = stand[stand.length - 1][1] * DEG;
  // (0.56 m/s: 0.08 rad/s – over 1.5 s 6.9° of the 11.5° the path asks; before: all of it within 0.1 s)
  assert.ok(crawlTurn > 5 && crawlTurn < 7.5, `crawling, turned ${crawlTurn.toFixed(1)}°`);
  assert.ok(Math.abs(standTurn - TURN_MIN * 1.5 * DEG) < 0.2, `standing, turned ${standTurn.toFixed(1)}°`);
});

test("at speed through bends, the drawn heading follows the path as before", async () => {
  const { turnStep } = await load();
  // 300 km/h through a 150 m bend (0.56 rad/s), 120 km/h through a 25 m one (1.33 rad/s – 4.3 g), 60 km/h through a 12 m
  // hairpin (1.39 rad/s)
  for (const [kmh, R] of [[300, 150], [120, 25], [60, 12]]) {
    const v = kmh / 3.6, w = v / R, path = (t) => wrap(t < 0.5 ? 0 : (t - 0.5) * w);
    const rows = draw(turnStep, path, () => v, 2), old = draw(null, path, () => v, 2);
    let worst = 0; for (let i = 0; i < rows.length; i++) worst = Math.max(worst, Math.abs(wrap(rows[i][1] - old[i][1])) * DEG);
    assert.ok(worst < 0.05, `${kmh} km/h, R ${R} m: ${worst.toFixed(3)}° from before`);
  }
});

test("a stalled frame or a pause: the turn is the session's time's, none while paused", async () => {
  const { turnStep } = await load();
  assert.strictEqual(turnStep(0.5, 0.9, 0, 30), 0);
  const v = 30, lim = Math.min(v / 7, (6.5 * 9.81) / v) * 0.25;
  assert.ok(Math.abs(turnStep(0.8, 1, 0.25, v) - lim) < 1e-12);
  assert.ok(Math.abs(turnStep(-0.8, 1, 0.25, v) + lim) < 1e-12);
  assert.strictEqual(turnStep(0.001, 0.5, 1 / 60, v), 0.0005);
});
