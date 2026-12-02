// The screen's side of the game clock (DESIGN §2, request §4): wall time → sim time through the engine's own fixed-step
// Runner (src/game/engine/clock.js – it alone advances the race, in whole 50 ms steps, at any speed), a snapshot buffer
// for the 3D view's interpolation, the speed actually achieved, and optional slowing down on the engine's events.
//
//   wall time   performance.now() – only here (the engine never sees it)
//   sim time    race.state.t (integer ms) – advanced only by step(race)
//   render time what the 3D view and the tower draw: a steady distance behind the clock's target – a step and the sim
//               time 40 ms of wall time cover (a late frame's: 1×: 100 ms; 10×: 450 ms; 60×: ~2.5 s; v0.73: it was twice
//               the sim time of a frame – half of that on a 120 Hz screen, too little for a late frame there at 10×) –,
//               inside the buffered snapshots, never past
//               the newest one; paused, it stops where it is. It runs at the target's own pace (the wall's time × the
//               speed), eased onto that distance (v0.73: it was one frame's worth behind, that worth taken from the steps
//               a frame ran – 0 or 1 at 1×, 3 or 4 at 10× –: the distance swung with every frame, the render time stood
//               where it fell behind its last value, and where a frame's steps fell short it stuck to the newest snapshot –
//               the cars moved in fits)
//
// Speed (v0.50 §3-4): the REQUESTED speed (1× … 60×, kept while paused) and paused are separate – 30× → pause → resume
// is 30× again; a race loaded from a save comes back paused at its saved speed; the very first resume without any speed
// chosen is 1×. The ACHIEVED speed (what the machine really ran over the last second) is shown apart from the requested
// one. Automatic actions (alerts.js – slow to 1× or pause on a chosen moment) only ever go DOWN and are marked as
// automatic (slowNote); a speed the player picks by hand always wins and is what resume returns to.
// Speeds: pause / 1× / 2× / 5× / 10× / 30× / 60×. A frame may run many steps (60× at 60 fps: 20 steps a frame); if the
// steps don't fit the frame's budget the runner stops short (clock.js: "behind") and what is shown is the speed really
// achieved over the last second – never the asked-for one when the machine can't keep up. The race computed is the same
// at every speed (the steps are the same steps).
import { Runner, DT_MS } from "../../game/engine/clock.js";

export const SPEEDS = [0, 1, 2, 5, 10, 30, 60];

export class GameRunner {
  // engine: { step(race), snapshot(race), command?(race, cmd), events?(race, sinceT) } – the engine's public API, or the
  // dev stand-in (devsnap.js) in development only
  // (keep: the snapshots buffered – one a frame that ran a step; 12 hold the render time's distance behind at any speed)
  constructor(race, engine, { now = () => performance.now(), budgetMs = 8, keep = 12, autoSlow = null } = {}) {
    this.race = race; this.engine = engine; this.now = now;
    this.clock = new Runner(race, (r) => engine.step(r), { now, speed: 1, budgetMs });
    this.buf = []; this.keep = keep; this.renderT = race.state.t; this.lagMs = DT_MS; this.pace = 1000 / 60; this.speed = 1; this.manualAt = null;
    this.lastTs = null; this.rate = 0; this.wallPace = 1000 / 60;   // (the last frame's time and the render time's pace in it, sim ms per wall ms – renderAt)
    this.autoSlow = autoSlow;   // null, or { match(event) → bool, to: speed } – screen only, never the engine
    this.slowNote = null; this.evAt = race.state.t; this.listeners = new Set();
    this.stats = { frames: 0, steps: 0, stepMs: 0, worstFrameStepMs: 0, snapMs: 0 };
    this.push();
  }
  get paused() { return this.clock.paused; }
  get achieved() { return this.clock.achieved; }
  get behind() { return this.clock.behind; }
  // x > 0: that speed, playing; 0: pause (the requested speed is kept for resume)
  setSpeed(x) {
    if (!(x > 0)) { this.clock.pause(); return; }
    this.speed = x; this.clock.setSpeed(x); if (this.clock.paused) this.clock.play();
  }
  // the player's own choice (buttons, keys): wins over automatic slowing, which it clears
  manual(x) { this.manualAt = this.now(); this.slowNote = null; this.setSpeed(x); }
  pause() { this.clock.pause(); }
  play() { if (!(this.speed > 0)) this.speed = 1; this.clock.setSpeed(this.speed); this.clock.play(); }
  toggle() { if (this.clock.paused) this.play(); else this.pause(); }
  // an automatic action (alerts.js clockAction): pause, or slow to `to` – never faster than now
  auto({ pause = false, slowTo = null } = {}, note = null) {
    if (pause) { if (!this.clock.paused) { this.clock.pause(); this.slowNote = note; } return; }
    if (slowTo != null && !this.clock.paused && this.speed > slowTo) { this.speed = slowTo; this.clock.setSpeed(slowTo); this.slowNote = note; }
  }
  push() {
    const s0 = this.now(), snap = this.engine.snapshot(this.race);
    this.stats.snapMs += this.now() - s0;
    const b = this.buf; if (b.length && b[b.length - 1].t === snap.t) b[b.length - 1] = snap; else b.push(snap);
    while (b.length > this.keep) b.shift();
  }
  // one screen frame: steps (the engine's), one snapshot if anything ran, the render time moved on
  // (ts: the frame's own time – requestAnimationFrame's, on the now() clock. v0.73: the clock moves on by the frames'
  // interval, not by when in the frame this runs – read then, it moved by the interval ± the varying work before it,
  // 2–11 ms RMS in the 3D view (Map3D.recordLive clock±), at 300 km/h 20–40 cm of shake along the track. The engine's
  // budget is still the wall's: the clock reads a now() shifted back by that work, the whole call.)
  frame(ts = null) {
    const w0 = this.now(), t0 = this.race.state.t, g0 = this.clock.target, r0 = this.renderT;
    const at = Number.isFinite(ts) && ts <= w0 ? ts : w0, dts = this.lastTs == null ? 0 : at - this.lastTs;
    let n;
    if (Number.isFinite(ts) && ts <= w0) { const shift = w0 - ts, now = this.clock.now; this.clock.now = () => now() - shift; try { n = this.clock.frame(); } finally { this.clock.now = now; } }
    else n = this.clock.frame();
    const ms = this.now() - w0;
    this.stats.frames++; this.stats.steps += n; this.stats.stepMs += ms; if (ms > this.stats.worstFrameStepMs) this.stats.worstFrameStepMs = ms;
    if (n) this.push();
    const tNew = this.race.state.t, newest = this.buf[this.buf.length - 1].t, oldest = this.buf[0].t;
    if (!this.clock.paused) {
      // the sim time a frame covers, smoothed over ~20 frames (every frame counted – those that ran no step too)
      // and the wall time a frame takes, alike (a 120 Hz screen: 8.3 ms)
      this.pace += ((tNew - t0) - this.pace) * 0.05;
      if (dts > 0 && dts < 250) this.wallPace += (dts - this.wallPace) * 0.05;
      this.lagMs = DT_MS + Math.max(DT_MS, (40 * this.pace) / this.wallPace);
      // on at the target's pace this frame (when the clock fell behind and its target was pulled back: the steps' pace),
      // a twentieth of the way to `lagMs` behind the target; never back, inside the snapshots
      const dg = this.clock.target - g0, want = this.clock.target - this.lagMs;
      const r = this.renderT + (dg > 0 && !this.clock.behind ? dg : Math.max(0, this.pace)) + (want - this.renderT) * 0.05;
      this.renderT = Math.max(oldest, Math.min(newest, Math.max(this.renderT, r)));
    }
    // (at most twice the clock's speed: the render time never runs on far past what it can reach)
    this.rate = this.clock.paused ? 0 : dts > 0 && dts < 250 ? Math.min(2 * this.clock.speed, (this.renderT - r0) / dts) : this.rate; this.lastTs = at;
    if (this.engine.events && tNew > this.evAt) { const ev = this.engine.events(this.race, this.evAt) || []; this.evAt = tNew; if (ev.length) this.onEvents(ev); }
    return n;
  }
  onEvents(ev) {
    for (const f of this.listeners) f(ev);
    if (!this.autoSlow || this.clock.paused || this.speed <= this.autoSlow.to) return;
    const hit = ev.find((e) => this.autoSlow.match(e));
    if (hit) { this.speed = this.autoSlow.to; this.clock.setSpeed(this.autoSlow.to); this.slowNote = { t: hit.t ?? this.race.state.t, type: hit.type, why: [hit.type, hit.car ? "#" + hit.car : "", typeof hit.effect === "string" ? hit.effect : typeof hit.cause === "string" ? hit.cause : hit.effect?.kind || ""].filter(Boolean).join(" ") }; }
  }
  // the render time at wall time ts (now()'s clock – a frame's requestAnimationFrame time): the last frame's render time
  // carried on at its pace to ts (up to 250 ms – the clock's own limit for a stalled frame), never past the newest snapshot. (v0.73: the 3D view's frame is a callback of
  // its own – on a 120 Hz screen it draws every other refresh, and the game's frame runs after it in the same refresh: it
  // drew the render time of the refresh before, whose step against its own frames swung with every uneven refresh –
  // 3–11 ms RMS (Map3D.recordLive clock±), at 300 km/h 15–55 cm of shake along the track.)
  renderAt(ts) {
    if (!Number.isFinite(ts) || this.lastTs == null || !(ts > this.lastTs)) return this.renderT;
    const b = this.buf; return Math.max(this.renderT, Math.min(b[b.length - 1].t, this.renderT + Math.min(250, ts - this.lastTs) * this.rate));
  }
  // the two snapshots around the render time (for adapter3d.frameCars); ts: at that wall time (renderAt), else the last frame's
  pair(ts = null) {
    const b = this.buf, T = this.renderAt(ts);
    if (!b.length) return null;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > T) i--;
    const hi = b[i], lo = i > 0 ? b[i - 1] : null;
    return lo && T >= lo.t ? { a: lo, b: hi, renderT: T } : { a: null, b: hi, renderT: hi.t };
  }
  latest() { return this.buf[this.buf.length - 1]; }
  // an order to the engine (an id is the caller's – engine commands.js makes it idempotent)
  command(cmd) { return this.engine.command ? this.engine.command(this.race, cmd) : { ok: false, why: "엔진 연결 전" }; }
  costs() { const s = this.stats; return { frames: s.frames, steps: s.steps, msPerStep: s.steps ? +(s.stepMs / s.steps).toFixed(4) : null, worstFrameStepMs: +s.worstFrameStepMs.toFixed(2), snapMsAvg: s.frames ? +(s.snapMs / Math.max(1, s.frames)).toFixed(3) : null }; }
}

// A unique id for a player order (commands.js: the same id twice is one order) – the session's counter and the wall
// clock's moment, so a double click sends two DIFFERENT ids only when it is two clicks; a held key is debounced by the UI
let seq = 0;
export const orderId = (kind) => `p-${kind}-${Date.now().toString(36)}-${(++seq).toString(36)}`;
