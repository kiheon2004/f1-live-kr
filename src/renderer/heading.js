// The heading of a car drawn from its raw positions (map3d.js updateCars, off the steadied tracks), v0.53.
// From the positions' velocity (mx, mz m/s) – but turned to face back only when the car really reverses: its telemetry
// under REVERSE_KMH (as on the steadied track: map3d.js `back`). The feed's positions step back where no car does –
// Monaco 2025's pit exit 1–1.5 m in 0.2 s at 35–60 km/h, China 2025's pit entry 25–48 m at 180 km/h, every car at the
// same spot – and their velocity there points back: the car turned 160–180° for a few frames. While the positions go back
// against a car the telemetry has moving on, its heading is kept (prevYaw). telKmh null: no telemetry – the velocity's.
export const REVERSE_KMH = 20;
export function rawYaw(prevYaw, mx, mz, telKmh) {
  const v = Math.atan2(mx, mz);
  if (prevYaw != null && telKmh != null && telKmh >= REVERSE_KMH && Math.cos(v - prevYaw) < 0) return prevYaw;
  return v;
}

// How far a drawn car's heading may turn towards its path's in one frame (v0.74). A car turns only as it moves: no
// tighter than TURN_R (an F1 car's full lock, about 7 m) and with no more than TURN_A across (6.5 g) – its heading's rate
// at most min(v / TURN_R, TURN_A / v), and TURN_MIN where it hardly moves (a car standing a little askew still comes
// round, slowly). The path's direction carries the car's motion across the track – the start's traffic room (traffic.js)
// and its rate, which turns round within a frame: on Silverstone's first lap (2026, Brooklands) a car at 40 km/h was
// turned 22° and back within 0.4 s, near-standing ones 4–10° a frame; no car does that.
// dy: the heading still to turn (rad, wrapped); k: the easing's share of it this frame; sdt: the session's s this frame;
// speed: m/s. Returns the turn to make.
export const TURN_R = 7, TURN_A = 6.5 * 9.81, TURN_MIN = 0.05;
export function turnStep(dy, k, sdt, speed) {
  const v = Math.abs(speed) || 0, rate = Math.max(TURN_MIN, Math.min(v / TURN_R, v > 0.1 ? TURN_A / v : Infinity)), lim = rate * Math.max(0, sdt);
  return Math.max(-lim, Math.min(lim, dy * k));
}
