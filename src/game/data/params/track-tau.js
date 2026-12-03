// v0.75 (GAME_PLAN 2nd edition, decision G, 2026-12-03): the circuit of every calibration race – its scenario's
// meta.circuitKey, a fact of the race, not a fitted value. Track grip τ (cars-<season>.js TRACK_TAU_*) is a property of
// the circuit more than of the race (Monza 2025 0.858 / 2026 0.849, Barcelona 1.030 / 1.030), so a race is played with the
// τ of ANOTHER calibration race at the same circuit (the nearest season) – never its own, which came from its own speed
// traces – and with 1 when there is none. Keyed by circuit, not by event name: F1's own 2026 index lists the "Bahrain
// Grand Prix" at Kuala Lumpur (key 12), not Sakhir (63, the pre-season test).
export const TAU_CIRCUIT = {
  "2025-04-06_Japanese_Grand_Prix_2025-04-06_Race": 46,   // Suzuka
  "2025-04-13_Bahrain_Grand_Prix_2025-04-13_Race": 63,   // Sakhir
  "2025-04-20_Saudi_Arabian_Grand_Prix_2025-04-20_Race": 149,   // Jeddah
  "2025-06-01_Spanish_Grand_Prix_2025-06-01_Race": 15,   // Catalunya
  "2025-06-29_Austrian_Grand_Prix_2025-06-29_Race": 19,   // Spielberg
  "2025-08-03_Hungarian_Grand_Prix_2025-08-03_Race": 4,   // Hungaroring
  "2025-09-07_Italian_Grand_Prix_2025-09-07_Race": 39,   // Monza
  "2025-10-26_Mexico_City_Grand_Prix_2025-10-26_Race": 65,   // Mexico City
  "2025-11-22_Las_Vegas_Grand_Prix_2025-11-22_Race": 152,   // Las Vegas
  "2025-12-07_Abu_Dhabi_Grand_Prix_2025-12-07_Race": 70,   // Yas Marina Circuit
  "2026-03-08_Australian_Grand_Prix_2026-03-08_Race": 10,   // Melbourne
  "2026-05-03_Miami_Grand_Prix_2026-05-03_Race": 151,   // Miami
  "2026-06-14_Barcelona_Grand_Prix_2026-06-14_Race": 15,   // Catalunya
  "2026-07-05_British_Grand_Prix_2026-07-05_Race": 2,   // Silverstone
  "2026-09-06_Italian_Grand_Prix_2026-09-06_Race": 39,   // Monza
  "2026-10-04_Bahrain_Grand_Prix_2026-10-04_Race": 12,   // Kuala Lumpur
};
