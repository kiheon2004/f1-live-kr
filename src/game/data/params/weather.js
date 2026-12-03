// Weather and track-surface coefficients (DESIGN §9). F1's own data (WeatherData) has rain yes/no only, no amount, no
// water on the road – everything about depth, drainage and drying here is a GAME ESTIMATE (est: true), chosen to give the
// right orders of magnitude (a wet track drying over tens of minutes, a racing line drying first) and checked against the
// cached rain races' tyre-change timing as a sanity check only (validation, not calibration input).
export const WEATHER = {
  seg: { v: 200, unit: "m", est: true, range: [100, 400], why: "length of a track segment with its own water depth" },
  rainOn: { v: 2.5, unit: "mm/h", est: true, range: [0.5, 8], why: "rain intensity assumed when the real record says only 'raining' (WeatherData Rainfall 1)" },
  drain: { v: 3.0, unit: "1/h", est: true, range: [1, 8], why: "drainage rate of standing water (exponential, per hour) – camber and drains" },
  hMax: { v: 3.0, unit: "mm", est: true, range: [2, 6], why: "water depth over which more rain runs off at once" },
  evap: { v: 0.15, unit: "mm/h", est: true, range: [0.05, 0.6], why: "evaporation at 25 °C track temperature, no wind (scaled by track temp and wind)" },
  evapT: { v: 0.04, unit: "1/°C", est: true, range: [0.02, 0.08], why: "relative change of evaporation per °C of track temperature" },
  evapWind: { v: 0.06, unit: "1/(m/s)", est: true, range: [0.02, 0.15], why: "relative change of evaporation per m/s of wind" },
  // the cars' tyres clear water off the racing line: each car passing removes a fraction of the film there
  carClear: { v: 0.004, unit: "1/car", est: true, range: [0.001, 0.01], why: "fraction of the racing line's water removed by one car passing (tyre spray)" },
  offLine: { v: 0.25, unit: "×", est: true, range: [0, 0.6], why: "how much of the cars' clearing reaches off the racing line" },
  rubberGain: { v: 0.00004, unit: "1/car", est: true, range: [0, 0.0002], why: "track rubbering-in per car pass (grip factor rises toward rubberMax)" },
  rubberMax: { v: 1.0, unit: "×", est: true, why: "fully rubbered track grip factor" },
  rubberMin: { v: 0.975, unit: "×", est: true, range: [0.95, 0.99], why: "green track grip factor at the start of the race weekend's race (some rubber from the weekend)" },
  rubberWash: { v: 0.5, unit: "1/mm", est: true, range: [0.1, 1], why: "rubber washed away per mm of rain fallen" },
  // the forecast the teams get: a probability of rain per 15-min block ahead, its error growing with how far ahead
  fcBlock: { v: 15, unit: "min", est: true, why: "forecast block" },
  fcEvery: { v: 5, unit: "min", est: true, why: "how often the forecast is re-issued" },
  fcSdNear: { v: 0.35, unit: "logit", est: true, range: [0.1, 1], why: "forecast error (logit of the probability) for the next block" },
  fcSdPerH: { v: 1.0, unit: "logit/h", est: true, range: [0.3, 2], why: "growth of the forecast error per hour ahead" },
  fcShiftPerH: { v: 12, unit: "min/h", est: true, range: [3, 30], why: "spread of the forecast's timing error per hour ahead (when the rain comes)" },
  // generated weather (no real record): a Markov chain of dry / light / heavy rain per minute
  genP: { v: { dryToLight: 0.004, lightToDry: 0.05, lightToHeavy: 0.02, heavyToLight: 0.08 }, unit: "1/min", est: true, why: "transition chances per minute of the generated rain (a moderately unsettled day); since v0.74 dry → light comes from the circuit's CLIMATE instead (dryToLight: old saves only) and light → heavy is scaled by the climate's heavy factor" },
  genRate: { v: { light: 2, heavy: 9 }, unit: "mm/h", est: true, why: "intensity of generated light / heavy rain" },
  // generated temperatures (v0.74): they start from the last record before lights out and wander from there (seeded) –
  // never the race's own minute-by-minute record
  genAirSd: { v: 0.8, unit: "°C", est: true, range: [0, 3], why: "spread of the air temperature's wander around its value at lights out (AR(1))" },
  genAirTau: { v: 60, unit: "min", est: true, range: [10, 240], why: "time constant of the air temperature's wander" },
  genDeltaSd: { v: 0.1, unit: "1", est: true, range: [0, 0.4], why: "relative spread of the track-minus-air difference (sun, cloud) around its value at lights out" },
  genDeltaTau: { v: 40, unit: "min", est: true, range: [10, 240], why: "time constant of that difference's wander" },
  genWindSd: { v: 1.0, unit: "m/s", est: true, range: [0, 3], why: "spread of the wind speed's wander around its value at lights out" },
  genWindTau: { v: 30, unit: "min", est: true, range: [5, 120], why: "time constant of the wind's wander" },
  genRainCool: { v: 1.5, unit: "°C", est: true, range: [0, 5], why: "how much colder the air gets in a lasting shower" },
  genWetTrack: { v: 2, unit: "°C", est: true, range: [0, 6], why: "track temperature above the air on a wet track (no sun on it, water cooling it)" },
  genWetIn: { v: 10, unit: "min", est: true, range: [2, 30], why: "how fast the track cools toward its wet temperature once rain falls" },
  genWetOut: { v: 30, unit: "min", est: true, range: [5, 120], why: "how fast it warms back toward its dry difference after the rain" },
  preRace: { v: 120, unit: "min", est: true, range: [0, 240], why: "how much of the record BEFORE lights out wets the track at the start (rain known before the race, like the grid; the race's own record after lights out is never used)" },
};

// Circuit climate for the generated weather (v0.74, GAME_PLAN 2nd edition, user 2026-12-03: the race's weather is generated,
// never the real race's record). pRain: the chance of rain at some point in a two-hour race window at the circuit's usual
// race date – GAME ESTIMATES from general climate knowledge (dry season / desert ≈ 0.01, a typical European summer race
// 0.15–0.3, the wettest venues 0.4+), not fitted to any race and in particular not to the race being played. heavy:
// factor on the light → heavy chance (thunderstorm climates). Keyed by the scenario's circuitKey (meta.circuitKey).
const clim = (where, pRain, heavy = 1) => ({ where, pRain: { v: pRain, unit: "1", est: true, conf: "L", range: [0, 0.8], why: `game estimate: chance of some rain in a 2-hour race window, ${where}` }, heavy: { v: heavy, unit: "×", est: true, conf: "L", range: [0.5, 3], why: "factor on the light → heavy rain chance (thunderstorm climates)" } });
export const CLIMATE = {
  default: clim("circuit without an entry (a moderate European-summer day)", 0.15),
  2: clim("Silverstone, July", 0.3),
  4: clim("Budapest, late July / August", 0.15, 1.5),
  6: clim("Imola, May", 0.25),
  7: clim("Spa-Francorchamps, late July", 0.4),
  9: clim("Austin, October", 0.08, 1.5),
  10: clim("Melbourne, March", 0.12),
  12: clim("Sepang (Kuala Lumpur), October", 0.45, 2),
  14: clim("São Paulo, November", 0.4, 2),
  15: clim("Barcelona, June", 0.08),
  19: clim("Spielberg, late June", 0.3, 1.5),
  22: clim("Monaco, late May / June", 0.12),
  23: clim("Montréal, May / June", 0.25),
  39: clim("Monza, September", 0.15, 1.5),
  46: clim("Suzuka, late March / April", 0.25),
  49: clim("Shanghai, March", 0.25),
  55: clim("Zandvoort, late August", 0.3),
  61: clim("Marina Bay, October (night)", 0.25, 2),
  63: clim("Sakhir, March / April (night)", 0.01),
  65: clim("Mexico City, late October", 0.1),
  70: clim("Yas Island, December (dusk)", 0.01),
  144: clim("Baku, September", 0.05),
  149: clim("Jeddah, April (night)", 0.01),
  150: clim("Lusail, November (night)", 0.01),
  151: clim("Miami, May", 0.25, 2),
  152: clim("Las Vegas, November (night)", 0.02),
  153: clim("Madrid, September", 0.08),
};
export const climateOf = (circuitKey) => CLIMATE[circuitKey] || CLIMATE.default;
export const WEATHER_PARAMS_VERSION = 2;   // (v0.74: generated temperatures, the pre-race record, the circuit climate)
