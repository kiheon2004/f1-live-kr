// v0.75 (GAME_PLAN 2nd edition, user decision 2026-12-03): a game race never takes in what really happened in the race.
//   – the weather during the race is generated: it starts from the last record before lights out and the circuit's
//     climate; the record after lights out is never read (the real-record mode stays for tests and tools);
//   – a calibration race is played with the car table fitted WITHOUT it; track grip τ is never the race's own: the τ of
//     another calibration race at the same circuit (decision G, 2026-12-03), else 1;
//   – a save from before v0.75 (no state.basis) opens as it was made.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");
const FX = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/game", n), "utf8"));
const GBR = FX("2025-07-06_British_Grand_Prix_2025-07-06_Race.scenario.json");   // not a calibration race; rain before and after lights out
const JPN = FX("2025-04-06_Japanese_Grand_Prix_2025-04-06_Race.scenario.json");  // a calibration race (2025 set)
const ITA = FX("2025-09-07_Italian_Grand_Prix_2025-09-07_Race.scenario.json");   // a calibration race; Monza 2026 is one too
const GBR26 = FX("2026-07-05_British_Grand_Prix_2026-07-05_Race.scenario.json"); // a calibration race (2026 set)
const E = () => import("../../src/game/engine/engine.js"), W = () => import("../../src/game/engine/weather.js");
const MIN = 60000;

// the scenario with every weather record after lights out replaced (rain everywhere, another temperature, wind)
function rewriteAfterLightsOut(sc, { rain = 1, air = 9, track = 11, wind = 12 } = {}) {
  const c = JSON.parse(JSON.stringify(sc)), w = c.weather.cols;
  w.t.forEach((t, i) => { if (t > 0) { w.rain[i] = rain; w.air[i] = air; w.track[i] = track; if (w.windSpeed) w.windSpeed[i] = wind; } });
  return c;
}
const truthOf = (r) => { const T = r.cache.truth; return JSON.stringify([...T.rain, ...T.airT, ...T.trackT, ...T.wind]); };

test("a new race plays generated weather and records its basis (leave-one-out cars, generator 2)", async () => {
  const e = await E();
  const r = e.createRace({ scenario: JPN, seed: 5 });
  assert.strictEqual(r.state.weatherMode, "generated");
  assert.deepStrictEqual(r.state.basis, { cars: "loo", weatherGen: 2, tau: "otherRace" });
  assert.strictEqual(r.cache.truth.mode, "generated");
  // the pre-race screen asks for the same weather the estimator uses
  const src = fs.readFileSync(path.join(__dirname, "../../src/renderer/game/prerace.js"), "utf8");
  assert.ok(!/weatherMode:\s*"real"/.test(src), "the game screen never asks for the real record");
});

test("the weather record after lights out does not reach the engine: same truth, same surface, same race", async () => {
  const e = await E();
  for (const sc of [GBR, JPN]) {
    const alt = rewriteAfterLightsOut(sc);
    const a = e.createRace({ scenario: sc, seed: 11, ai: true }), b = e.createRace({ scenario: alt, seed: 11, ai: true });
    assert.strictEqual(truthOf(a), truthOf(b), `${sc.meta.id}: truth`);
    for (let i = 0; i < 2400; i++) { e.step(a); e.step(b); }   // two minutes, the surface and the cars
    assert.strictEqual(e.saveRace(a), e.saveRace(b), `${sc.meta.id}: race state after 2 min`);
  }
  // (the real mode does read it – the rewrite is not a no-op)
  const ra = e.createRace({ scenario: GBR, seed: 11, weatherMode: "real" }), rb = e.createRace({ scenario: rewriteAfterLightsOut(GBR), seed: 11, weatherMode: "real" });
  assert.notStrictEqual(truthOf(ra), truthOf(rb));
});

test("generated weather starts from the last record before lights out; rain before the start wets the track", async () => {
  const w = await W();
  const rec = [{ t: -30 * MIN, rain: 0, airT: 14, trackT: 20, wind: 1 }, { t: -2 * MIN, rain: 1, airT: 16.5, trackT: 21, wind: 3.5 }, { t: 5 * MIN, rain: 0, airT: 30, trackT: 50, wind: 0 }];
  const T = w.weatherTruth(rec, { mode: "generated", seed: 2, climate: { pRain: 0.2, heavy: 1 } });
  assert.ok(T.rain[0] > 0, "raining at lights out because the last record before it said so");
  assert.strictEqual(T.airT[0], 16.5 - 1.5 * 1);   // (rain cooling, wet from the start)
  assert.strictEqual(T.wind[0], 3.5);
  assert.deepStrictEqual(T.start, { rain: 1, airT: 16.5, trackT: 21, wind: 3.5 });
  for (let i = 0; i < T.n; i++) assert.strictEqual(T.est[i], 1, "every generated minute is an estimate");
  // the temperatures wander from the start value and stay near it (not the record's 30 °C after lights out)
  const maxAir = Math.max(...T.airT); assert.ok(maxAir < 16.5 + 4, `air ${maxAir}`);
  // a dry record: dry at lights out
  const D = w.weatherTruth([{ t: -1 * MIN, rain: 0, airT: 25, trackT: 40, wind: 2 }], { mode: "generated", seed: 2, climate: { pRain: 0.2, heavy: 1 } });
  assert.strictEqual(D.rain[0], 0); assert.strictEqual(D.trackT[0], 40); assert.strictEqual(D.airT[0], 25);
  // the pre-race surface: rain in the last two hours before the start leaves water; none leaves the track dry
  const Tr = { L: 5000, zones: {} };
  const wet = w.preRaceSurface(w.newSurface(Tr), rec.filter((p) => p.t <= 0)), dry = w.preRaceSurface(w.newSurface(Tr), [{ t: -10 * MIN, rain: 0, trackT: 30, wind: 2 }]);
  assert.ok(w.waterAt(wet, 2500) > 0, `wet ${w.waterAt(wet, 2500)}`); assert.strictEqual(w.waterAt(dry, 2500), 0);
  // the British 2025 fixture rained 42–26 min before the start and was dry at lights out: the race starts dry overhead
  // on a damp track (the real-record mode started it bone dry)
  const e = await E(), r = e.createRace({ scenario: GBR, seed: 3 });
  assert.strictEqual(r.cache.truth.start.rain, 0); assert.strictEqual(r.cache.truth.rain[0], 0);
  assert.ok(Math.min(...r.state.surface.hLine) > 0.02, `damp at the start: ${Math.min(...r.state.surface.hLine)}`);
  assert.strictEqual(Math.max(...e.createRace({ scenario: GBR, seed: 3, weatherMode: "real" }).state.surface.hLine), 0);
});

test("the circuit climate sets how often it rains: a desert night race hardly ever, Spa often; roughly the table's chance", async () => {
  const w = await W(), { climateOf, CLIMATE } = await import("../../src/game/data/params/weather.js");
  const dry0 = [{ t: -1 * MIN, rain: 0, airT: 22, trackT: 32, wind: 2 }];
  const share = (key) => { const c = climateOf(key), cl = { pRain: c.pRain.v, heavy: c.heavy.v }; let n = 0; for (let s = 1; s <= 400; s++) { const T = w.weatherTruth(dry0, { mode: "generated", seed: s, climate: cl }); if (T.rain.slice(0, 121).some((x) => x > 0)) n++; } return n / 400; };
  const sakhir = share(63), spa = share(7), silver = share(2);
  assert.ok(sakhir < 0.04, `Sakhir ${sakhir}`);
  assert.ok(Math.abs(spa - CLIMATE[7].pRain.v) < 0.08, `Spa ${spa} vs ${CLIMATE[7].pRain.v}`);
  assert.ok(Math.abs(silver - CLIMATE[2].pRain.v) < 0.08, `Silverstone ${silver} vs ${CLIMATE[2].pRain.v}`);
  // every entry is a marked game estimate with a range; an unknown circuit gets the default
  for (const [k, c] of Object.entries(CLIMATE)) { assert.ok(c.pRain.est && c.pRain.range && c.pRain.v >= 0 && c.pRain.v <= 0.8, k); assert.ok(c.where); }
  assert.strictEqual(climateOf(99999), CLIMATE.default);
  // same seed → same weather; another seed → (usually) another
  const a = w.weatherTruth(dry0, { mode: "generated", seed: 9, climate: { pRain: 0.4, heavy: 1 } }), b = w.weatherTruth(dry0, { mode: "generated", seed: 9, climate: { pRain: 0.4, heavy: 1 } });
  assert.deepStrictEqual([...a.rain, ...a.airT], [...b.rain, ...b.airT]);
});

test("a calibration race runs on the table fitted without it; other races on the season table; τ never the race's own", async () => {
  const e = await E(), { values } = await import("../../src/game/data/params/param.js");
  const { CARS_2025_LOO } = await import("../../src/game/data/params/cars-2025-loo.js"), { CARS_2025_TABLE } = await import("../../src/game/data/params/cars-2025.js");
  const id = JPN.meta.id;
  assert.ok(CARS_2025_LOO[id], "Japan 2025 is a calibration race with its own leave-one-out table");
  const r = e.createRace({ scenario: JPN, seed: 1 });
  // (Suzuka has no other calibration race: τ 1)
  assert.strictEqual(e.tauSource(JPN), null); assert.strictEqual(r.cache.tau, 1); assert.strictEqual(r.cache.tauEst, true);
  const ent = JPN.entries[0], loo = values(CARS_2025_LOO[id][ent.teamKey]);
  for (const [k, v] of Object.entries(loo)) assert.strictEqual(r.cache.cars[ent.num][k], v, `${ent.teamKey} ${k}`);
  // the table says which race it left out, and it is not the season table
  const anyEntry = Object.values(CARS_2025_LOO[id])[0].CdA;
  assert.ok(anyEntry.source.includes(`without ${id}`), anyEntry.source);
  assert.notDeepStrictEqual(loo, values(CARS_2025_TABLE[ent.teamKey]));
  // every calibration race of both seasons has one, each leaving out only itself
  for (const season of [2025, 2026]) {
    const L = (await import(`../../src/game/data/params/cars-${season}-loo.js`))[`CARS_${season}_LOO`];
    const ids = Object.keys(L); assert.strictEqual(ids.length, season === 2025 ? 10 : 6);
    for (const rid of ids) { const s = Object.values(L[rid])[0].CdA.source; assert.ok(s.includes(`without ${rid}`), s); }
  }
  // a race outside the calibration set: the season table; Silverstone's τ from the 2026 race there (a calibration race)
  assert.ok(!CARS_2025_LOO[GBR.meta.id]);
  const j = e.createRace({ scenario: GBR, seed: 1 }), je = GBR.entries[0], { TRACK_TAU_2026 } = await import("../../src/game/data/params/cars-2026.js");
  assert.strictEqual(e.tauSource(GBR).id, GBR26.meta.id); assert.strictEqual(j.cache.tau, TRACK_TAU_2026[GBR26.meta.id]);
  for (const [k, v] of Object.entries(values(CARS_2025_TABLE[je.teamKey]))) assert.strictEqual(j.cache.cars[je.num][k], v);
});

test("track grip comes from the same circuit's other calibration race, never the race's own, else 1", async () => {
  const e = await E(), { TRACK_TAU_2025 } = await import("../../src/game/data/params/cars-2025.js"), { TRACK_TAU_2026 } = await import("../../src/game/data/params/cars-2026.js");
  const { TAU_CIRCUIT } = await import("../../src/game/data/params/track-tau.js");
  // Monza 2025 plays Monza 2026's τ, and the other way round (both calibration races)
  const m = e.createRace({ scenario: ITA, seed: 1 }), m26 = Object.keys(TRACK_TAU_2026).find((id) => /Italian/.test(id));
  assert.strictEqual(e.tauSource(ITA).id, m26); assert.strictEqual(m.cache.tau, TRACK_TAU_2026[m26]);
  assert.notStrictEqual(m.cache.tau, TRACK_TAU_2025[ITA.meta.id], "not its own");
  assert.strictEqual(e.tauSource({ meta: { id: m26, season: 2026, circuitKey: 39 } }).id, ITA.meta.id);
  // Silverstone 2026 (a calibration race): the 2025 race there is not one → τ 1
  assert.strictEqual(e.tauSource(GBR26), null); assert.strictEqual(e.createRace({ scenario: GBR26, seed: 1 }).cache.tau, 1);
  // every calibration race has its circuit (the scenario's own key), and no race ever reads its own τ
  const all = { ...TRACK_TAU_2025, ...TRACK_TAU_2026 };
  for (const id of Object.keys(all)) { assert.ok(Number.isFinite(TAU_CIRCUIT[id]), id); const src = e.tauSource({ meta: { id, season: +id.slice(0, 4), circuitKey: TAU_CIRCUIT[id] } }); assert.ok(!src || src.id !== id); }
  for (const sc of [JPN, ITA, GBR, GBR26]) assert.strictEqual(TAU_CIRCUIT[sc.meta.id] ?? sc.meta.circuitKey, sc.meta.circuitKey, sc.meta.id);
});

test("a save from before v0.75 (no basis) opens as it was made: season table, the race's own τ, its weather mode", async () => {
  const e = await E(), { CARS_2025_TABLE, TRACK_TAU_2025 } = await import("../../src/game/data/params/cars-2025.js"), { values } = await import("../../src/game/data/params/param.js");
  const r = e.createRace({ scenario: JPN, seed: 4, weatherMode: "real" });
  for (let i = 0; i < 200; i++) e.step(r);
  const o = JSON.parse(e.saveRace(r)); delete o.state.basis;
  const old = e.loadRace(JSON.stringify(o), JPN);
  assert.ok(TRACK_TAU_2025[JPN.meta.id] !== 1); assert.strictEqual(old.cache.tau, TRACK_TAU_2025[JPN.meta.id]);
  const ent = JPN.entries[0];
  for (const [k, v] of Object.entries(values(CARS_2025_TABLE[ent.teamKey]))) assert.strictEqual(old.cache.cars[ent.num][k], v);
  assert.strictEqual(old.cache.truth.mode, "real");
  // a new-style save keeps its basis through save → load, and runs on identically
  const n = e.createRace({ scenario: JPN, seed: 4 }); for (let i = 0; i < 200; i++) e.step(n);
  const back = e.loadRace(e.saveRace(n), JPN);
  assert.deepStrictEqual(back.state.basis, { cars: "loo", weatherGen: 2, tau: "otherRace" }); assert.strictEqual(back.cache.tau, 1);
  for (let i = 0; i < 1200; i++) { e.step(n); e.step(back); }
  assert.strictEqual(e.saveRace(n), e.saveRace(back));
});
