// v0.75 (GAME_PLAN 2nd edition, stage 2): the pre-race screen's three strategy cards (renderer/game/cards3.js), picked
// from the engine estimator's ten candidates – 안정 / 공격 / 도박 – distinct plans, within a budget of the best, the
// rules the screen says, never a predicted position; the plans they put on are plans the screen's checks accept.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");
const R = (p) => import(path.join(__dirname, "../../src", p));
const FX = path.join(__dirname, "../fixtures/game");
const races = fs.readdirSync(FX).filter((f) => f.endsWith(".scenario.json")).map((f) => JSON.parse(fs.readFileSync(path.join(FX, f), "utf8")));
const firstStop = (x) => (x.stints.length > 1 ? x.stints[0].laps : Infinity);
const cost = (x) => x.mean + (x.queue || 0);

test("three cards from the estimator's candidates on every test race: distinct, within budget, by the stated rules, no position", async () => {
  const E = await R("game/engine/engine.js"), S = await R("game/engine/strategy.js"), K = await R("renderer/game/cards3.js");
  const P = await R("renderer/game/planedit.js"), U = await R("renderer/game/ui.js");
  let three = 0, n = 0;
  for (const sc of races) for (const team of ["McLaren", "Haas F1 Team", "Williams"]) {
    const race = E.createRace({ scenario: sc, seed: 1, userTeam: team }); if (!race.state.cars.some((c) => c.teamKey === team)) continue;
    const A = S.preRaceStrategy(race, team, { top: 10 }), pl = A.pitLoss.s, RL = K.CARD_RULE;
    const near = Math.max(RL.nearS, RL.nearPitFrac * pl), budget = Math.max(RL.budgetS, RL.budgetPitFrac * pl);
    for (const car of A.cars) {
      const C0 = [car.best, ...car.alternatives], at = `${sc.meta.id.slice(0, 24)} #${car.num}`;
      const C1 = C0.filter((x) => x.stints.every((s) => s.laps >= RL.minStint)), C = C1.length ? C1 : C0, best = Math.min(...C.map(cost));
      assert.ok(car.alternatives.length >= 5, `${at}: the estimator gives the candidates (${car.alternatives.length})`);
      const pk = K.pickCards(C0, { pitLoss: pl }), by = Object.fromEntries(pk.cards.map((c) => [c.kind, c.x]));
      n++; if (pk.cards.length === 3) three++;
      assert.ok(by.stable, `${at}: a 안정 card`);
      // 안정: the smallest cost + sdRel within NEAR of the best
      const nearOnes = C.filter((x) => cost(x) - best <= near);
      assert.strictEqual(cost(by.stable) + by.stable.sdRel, Math.min(...nearOnes.map((x) => cost(x) + x.sdRel)), `${at}: 안정 rule`);
      if (by.attack) {
        assert.ok(by.attack.stops > by.stable.stops || (by.attack.stops === by.stable.stops && firstStop(by.attack) <= firstStop(by.stable) - RL.apartLaps), `${at}: 공격 stops more or earlier`);
        assert.ok(cost(by.attack) - best <= budget + 1e-9, `${at}: 공격 within budget`);
      }
      if (by.gamble) {
        assert.ok(firstStop(by.gamble) > firstStop(by.stable) || by.gamble.stints[0].compound !== by.stable.stints[0].compound, `${at}: 도박 stops later or starts on another tyre`);
        assert.ok(cost(by.gamble) - best <= 1.5 * budget + 1e-9, `${at}: 도박 within 1.5 × budget`);
      }
      const xs = pk.cards.map((c) => c.x);
      if (C1.length) assert.ok(xs.every((x) => x.stints.every((s) => s.laps >= RL.minStint)), `${at}: no rule-trick stint on a card (${xs.map((x) => x.key)})`);
      for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) assert.ok(K.distinct(xs[i], xs[j]), `${at}: ${xs[i].key} vs ${xs[j].key} differ`);
      // never a predicted position: nothing the card carries names one
      assert.ok(!/"(pos|position|rank|finish)"/.test(JSON.stringify(pk.cards)), `${at}: no position`);
      // the plan each card puts on passes the screen's checks
      const ctx = { total: sc.race.laps, compounds: U.compoundsFor(sc).list, rule: null, queueS: 3, minStint: 3 };
      for (const c of pk.cards) { const V = P.validate({ [car.num]: P.planFrom(c.x.plan, { src: "card:" + c.kind }) }, ctx); assert.ok(V.cars[car.num].errors.length === 0, `${at} ${c.kind}: ${JSON.stringify(V.cars[car.num].errors)}`); }
      // the card's "+N s" is its cost over the best, rounded as the screen says
      for (const c of pk.cards) { assert.strictEqual(c.vsBest, +(cost(c.x) - best).toFixed(1)); assert.ok(/^최선/.test(K.vsText(c))); }
    }
  }
  assert.ok(three / n >= 0.8, `three cards on most cars: ${three}/${n}`);
});

test("cards: a plan only swapping the start tyre is not another card; a card as fast and as risky as one shown is dropped (said)", async () => {
  const K = await R("renderer/game/cards3.js");
  const mk = (key, stints, mean, sdRel, p10 = mean - 60) => ({ key, stints: stints.map(([c, l]) => ({ compound: c, laps: l })), plan: [], stops: stints.length - 1, mean, sdRel, p10, p90: mean + 60, sd: 80, window: null });
  // S30-M23 / M28-S25: one stop each, first stops 2 laps apart, same compounds → the same card
  assert.ok(!K.distinct(mk("a", [["SOFT", 30], ["MEDIUM", 23]], 0, 4), mk("b", [["MEDIUM", 28], ["SOFT", 25]], 0, 4)));
  assert.ok(K.distinct(mk("a", [["SOFT", 30], ["MEDIUM", 23]], 0, 4), mk("c", [["SOFT", 30], ["HARD", 23]], 0, 4)));
  const C = [mk("S30-M23", [["SOFT", 30], ["MEDIUM", 23]], 5000, 4), mk("S20-M10-S23", [["SOFT", 20], ["MEDIUM", 10], ["SOFT", 23]], 5005, 5, 4930),
    mk("H34-S19", [["HARD", 34], ["SOFT", 19]], 5005.4, 5.5)];
  const pk = K.pickCards(C, { pitLoss: 20 });
  assert.deepStrictEqual(pk.cards.map((c) => c.kind), ["stable", "attack"]);
  assert.deepStrictEqual(pk.dropped, ["gamble"], "the gamble card was as fast and as risky as the attack card");
  // the second car: a queue for every stop lap it shares with the first car's present plan (here 25 and 45) – the same
  // 2-stop plan costs two queues and the plan a lap apart wins
  const H = [mk("S25-M20-S25", [["SOFT", 25], ["MEDIUM", 20], ["SOFT", 25]], 5578, 6.3), mk("M20-S25-S25", [["MEDIUM", 20], ["SOFT", 25], ["SOFT", 25]], 5580, 9.3),
    mk("S24-M20-S26", [["SOFT", 24], ["MEDIUM", 20], ["SOFT", 26]], 5579, 6.5)];
  assert.strictEqual(K.pickCards(H, { pitLoss: 21.7 }).cards[0].x.key, "S25-M20-S25", "alone: the same plan");
  const two = K.pickCards(H, { pitLoss: 21.7, mateStops: [25, 45], queueS: 4.4 });
  assert.strictEqual(two.cards[0].x.key, "S24-M20-S26"); assert.strictEqual(two.cards[0].queue, 0);
  assert.deepStrictEqual(K.stopLaps(H[0]), [25, 45]);
  // a 1-lap start stint (a rule trick) is not a card, even when it is the fastest
  const T = [mk("M1-S26-S25", [["MEDIUM", 1], ["SOFT", 26], ["SOFT", 25]], 4990, 3), ...C];
  assert.strictEqual(K.pickCards(T, { pitLoss: 20 }).cards[0].x.key, "S30-M23"); assert.strictEqual(K.pickCards(T, { pitLoss: 20 }).cards[0].vsBest, 0);
  // nothing to pick from
  assert.deepStrictEqual(K.pickCards([], {}).cards, []);
  // the risk bar: one scale for every card on the screen, never empty, never past full
  const f = K.riskScale(pk.cards); for (const c of pk.cards) { const r = f(c); assert.ok(r >= 0.06 && r <= 1); }
});
