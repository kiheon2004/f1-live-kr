// v0.75 (GAME_PLAN 2nd edition, stage 2): the pre-race screen's three strategy cards per driver – 안정 (stable), 공격
// (attack), 도박 (gamble) – picked from the candidates the engine's estimator already scores (strategy.preRaceStrategy
// with top 10: the best plan and up to nine alternatives, each with its mean race time, spread and 10 / 90 % values).
// Pure (no DOM): the screen draws what this returns, the tests read it.
//
// What a card may show (GAME_PLAN): the tyre order, the stop laps, "+N s on the best", a risk bar. Never a predicted
// position: the estimate knows only the team's own car (rivals' pace is not modelled pre-race), so a position from it
// would only repeat the grid.
//
// The rules (each candidate's cost = its mean + the queue behind the teammate: for the second car, every stop lap it
// shares with the first car's PRESENT plan costs a queue – the estimator prices only the first stop against the first
// car's best plan, and two cars on the same 2-stop plan stop together twice):
//   안정  of the plans within NEAR of the best, the smallest cost + sdRel (sdRel: how much this plan's time moves
//         against the other candidates in the same scenarios – safety cars and rain hit every plan alike, so the
//         plain spread, 70–120 s, cannot tell them apart; sdRel can)
//   공격  more stops than 안정 (an early stop to undercut), else the same stops with the first stop ≥ 5 laps earlier;
//         within BUDGET of the best; the lowest 10 % value (its good case is the best), then the cost
//   도박  a plan unlike both that stops later than 안정 or starts on another tyre – the longest first stint first (a
//         late first stop is the one a safety car makes cheap), then the largest sdRel; within 1.5 × BUDGET
// A candidate with a stint under 5 laps is not offered as a card (the estimator lists rule tricks – a 1-lap start stint
// to use a second compound, a 2-lap last stint – that the AI's own rule, AI.minStint, says are never a dry strategy);
// "최선" is the best of the plans offered. If every candidate has one, they all stay.
// Plans count as different when their stop counts differ, their first stops are ≥ 5 laps apart, or they use another
// set of compounds (the estimator's list has many pairs that only swap the start tyre). A card whose cost and sdRel
// are both within 1 s of a card already shown is dropped and the screen says the difference is small.
export const KINDS = ["stable", "attack", "gamble"];
export const KIND_KO = { stable: "안정", attack: "공격", gamble: "도박" };
export const KIND_WHY = {
  stable: "평균 시간에 퍼짐을 더한 값이 가장 작은 계획",
  attack: "일찍 들어가 새 타이어로 앞차를 노리는 계획 – 잘 풀리면 가장 빠르다",
  gamble: "첫 스틴트를 길게 – 세이프티카가 나오면 싸게 피트한다",
};
export const CARD_RULE = { nearS: 3, nearPitFrac: 0.2, budgetS: 10, budgetPitFrac: 0.75, apartLaps: 5, sameS: 1, sameSdRel: 1, minStint: 5 };

const firstStop = (x) => (x.stints.length > 1 ? x.stints[0].laps : Infinity);
const cmpSet = (x) => [...new Set(x.stints.map((s) => s.compound))].sort().join("+");
const stopLaps = (x) => { const out = []; let L = 0; for (let i = 0; i < x.stints.length - 1; i++) { L += x.stints[i].laps; out.push(L); } return out; };
export function distinct(a, b, R = CARD_RULE) {
  if (a.stops !== b.stops) return true;
  const fa = firstStop(a), fb = firstStop(b);
  if (Number.isFinite(fa) && Number.isFinite(fb) && Math.abs(fa - fb) >= R.apartLaps) return true;
  return cmpSet(a) !== cmpSet(b);
}

// cands: [best, ...alternatives] as preRaceStrategy gives them for one car; pitLoss (s) from the same answer; mateStops:
// the first car's present stop laps (for the second car; null for the first) and queueS the wait one shared stop costs.
// → { cards: [{ kind, x, vsBest, queue }], dropped: [kind] (similar to a shown card), missing: [kind] (no plan fits), best }
export function pickCards(cands, { pitLoss = 20, R = CARD_RULE, mateStops = null, queueS = 4.4 } = {}) {
  const C0 = (cands || []).filter((x) => x && Array.isArray(x.stints) && x.stints.length);
  const C1 = C0.filter((x) => x.stints.every((s) => s.laps >= R.minStint)), C = C1.length ? C1 : C0;
  const qOf = (x) => (mateStops ? queueS * stopLaps(x).filter((L) => mateStops.includes(L)).length : x.queue || 0);
  const Q = new Map(C.map((x) => [x, qOf(x)])), cost = (x) => x.mean + Q.get(x);
  if (!C.length) return { cards: [], dropped: [], missing: [...KINDS], best: null };
  const best = Math.min(...C.map(cost)), vs = (x) => cost(x) - best;
  const near = Math.max(R.nearS, R.nearPitFrac * pitLoss), budget = Math.max(R.budgetS, R.budgetPitFrac * pitLoss);
  const by = (f) => (a, b) => f(a) - f(b) || cost(a) - cost(b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  const stable = C.filter((x) => vs(x) <= near).sort(by((x) => cost(x) + x.sdRel))[0];
  const fs = firstStop(stable);
  const pool = C.filter((x) => x !== stable && vs(x) <= budget && distinct(x, stable, R));
  const attack = pool.filter((x) => x.stops > stable.stops).sort(by((x) => x.p10 + Q.get(x)))[0]
    || pool.filter((x) => x.stops === stable.stops && firstStop(x) <= fs - R.apartLaps).sort(by((x) => x.p10 + Q.get(x)))[0] || null;
  const gamble = C.filter((x) => x !== stable && x !== attack && vs(x) <= 1.5 * budget && distinct(x, stable, R) && (!attack || distinct(x, attack, R))
    && (firstStop(x) > fs || x.stints[0].compound !== stable.stints[0].compound))
    .sort((a, b) => (firstStop(a) === firstStop(b) ? 0 : firstStop(b) > firstStop(a) ? 1 : -1) || b.sdRel - a.sdRel || cost(a) - cost(b))[0] || null;
  const cards = [], dropped = [], missing = [];
  for (const [kind, x] of [["stable", stable], ["attack", attack], ["gamble", gamble]]) {
    if (!x) { missing.push(kind); continue; }
    if (cards.some((c) => Math.abs(cost(c.x) - cost(x)) < R.sameS && Math.abs(c.x.sdRel - x.sdRel) < R.sameSdRel)) { dropped.push(kind); continue; }
    cards.push({ kind, x, vsBest: +vs(x).toFixed(1), queue: +Q.get(x).toFixed(1) });
  }
  return { cards, dropped, missing, best };
}

// the risk bar's length (0–1) on one scale for every card on the screen: sdRel over the largest shown (at least 10 s,
// so two plans 2 s apart don't read as "safe" and "wild")
export { stopLaps };
export function riskScale(allCards) { const m = Math.max(10, ...allCards.map((c) => c.x.sdRel)); return (c) => Math.max(0.06, Math.min(1, c.x.sdRel / m)); }

// "+N초" rounded to what the plans' spread allows (never tenths on numbers the scenarios move by seconds)
export function vsText(c) { const v = c.vsBest; return v < 0.5 ? "최선" : `최선보다 +${v < 10 ? Math.round(v) : Math.round(v / 5) * 5}초`; }
