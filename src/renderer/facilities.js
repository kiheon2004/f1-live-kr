// Circuit facilities – pit buildings, paddock buildings, control towers, grandstands – modelled after the real ones
// where the map data alone draws them as a pile of blocks.
//
// Each facility is a registry entry (FACILITIES): where it is (circuit, years), which map buildings it stands for,
// and how it is made – a model file (GLB, self-contained, in src/data/models, read through the main process) or a
// builder here that turns the facility's own map data (footprint, part heights, roof shapes) plus published facts
// (dimensions, number of garages, materials seen in photos) into a model. The real building's map records are
// hidden only once its model stands; if a model can't be loaded or built, the map's own buildings stay.
//
//   status "trial"     – built only while the "정밀 시설 모델" setting is on; off, the map's buildings come back
//   status "permanent" – verified against the real building (see `checked`): always built; a failure leaves the
//                        map's buildings as the fallback
//
// buildFacilities() returns the same contract as landmarks.js ({ group, skip, restyle, keepOut, spots }), and
// combine() joins the two, so buildingsMesh, the trees and the grandstands handle facilities like landmarks.
import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { disposeGroup } from "./dispose.js";
import { entryAt } from "./venues.js";
import { bayDepths } from "./garagespace.js";
import { pathFrame, garageLine, garageRun, genericOutline, fitLine, rayRing, GENERIC, PICK } from "./pitlane.js";

// ---------- registry ----------
export const FACILITIES = [
  {
    id: "suzuka-pit-building", name: "鈴鹿サーキット ピットビル (Paddock Grandstand)", kind: "pit-building",
    venue: [46], loc: ["Suzuka"], years: [2009, null],
    status: "trial",
    // OSM's outline (one footprint, its height only guessed: 8 m)
    replaces: { names: /^ピットビル$/ },
    builder: "pitBuilding",
    params: {
      // three floors above ground (Takenaka): garages, then two floors of balcony seating under a large thin roof;
      // ~16.5 m to the roof is read off photos (garage floor ~5.6 m, two seating floors ~4.4 m, the roof) – an estimate
      height: 16.5, garagePitch: 9,
      balconies: [{ y: 6.8, depth: 2.4 }, { y: 11.4, depth: 1.2 }],
      plate: 0.9, overhang: { pit: 8, paddock: 1.5, end: 3 }, columns: { spacing: 12, size: 0.45, from: 5.6 },
      // the silver capsule at the upstream (final-chicane) end: the rounded white end in aerial imagery (Esri World
      // Imagery, z17), and at the near end in photo 2, taken from the hill there looking down the straight with the
      // pit building on its right; its size read off the photos – an estimate
      pod: { end: "upstream", length: 46, y0: 4, y1: 13.5, width: 0.7, out: 6 },
      facade: { pit: "pitStand", paddock: "paddockPanels" },
      roofTop: "#d6d8d8", fascia: "fasciaWhite",
    },
    sources: [
      "Takenaka Corporation, Suzuka Circuit Paddock Grandstand (2009): steel frame, three floors above ground, 40,687 m², 350 m long; pits on the ground floor, spectator seating on the 2nd and 3rd; the building, its balconies and large roof follow the straight's 2.8 % fall",
      "Photos (Wikimedia Commons, CC BY-SA 4.0): 'Suzuka Circuit Pit Building' (Tokumeigakarinoaoshima); 'Suzukacircuit main-straight' (Wata0929)",
      "Aerial imagery (Esri World Imagery) for the capsule's end – looked at for checking only, nothing of it is shipped",
    ],
    // compared with the real building: three floors (Takenaka) for the map's guessed 8 m; the ground along it falls
    // 9.7 m (published: 2.8 % over 350 m ≈ 9.8 m); balconies, the thin canopy and the capsule at the upstream end as
    // in the photos and aerial imagery. The 16.5 m height and the capsule's size are read off photos (estimates), so
    // it stays a trial: the "정밀 시설" setting turns it off and the map's building comes back
    checked: "2026-10-08: trial (estimated height)",
    // what the model's numbers rest on (registry test): published / confirmed, read off photos, from the map, inferred
    evidence: {
      confirmed: ["three floors above ground, 40,687 m², 350 m long; pits on the ground floor, seating on the 2nd and 3rd (Takenaka, 2009)", "the straight's 2.8 % fall"],
      photo: ["~16.5 m to the roof (estimate)", "the silver capsule at the upstream end: its size (estimate; photo 2, aerial imagery checked only)"],
      map: ["the footprint (OSM's outline; its 8 m height only guessed)"],
      inferred: [],
    },
  },
  {
    id: "imola-box", name: "Autodromo Enzo e Dino Ferrari – corpo box", kind: "pit-building",
    venue: [6], loc: ["Imola"], years: [2007, null],
    status: "trial",
    // the map's "Box" record by the pits (238 × 18 m; 3.2 m – one level's worth, not a measured height)
    replaces: { names: /^Box$/, near: [44.344357, 11.717614], within: 40 },
    builder: "pitBuilding",
    params: {
      // confirmed: 32 modular garages of 100 m² facing paddock 1 and the straight, ~250 m together; their roof is a
      // terrace (for 5,500 people) – xzonextreme 2009, Tesori d'Italia 2019; the roof terrace and a canopy along
      // the paddock side, red garage doors under a red / white band – photo 2018.
      // estimated (photo): ~6.2 m to the terrace, the canopies' depth
      garages: 32, height: 6.2, roofRail: 1.1,
      balconies: [{ y: 5.0, depth: 4.5, side: "paddock", rail: false, thick: 0.4 }, { y: 5.0, depth: 2.5, rail: false, thick: 0.4 }],
      plate: 0.5, overhang: { pit: 0.3, paddock: 0.3, end: 0.3 },
      facade: { pit: "imolaBox", paddock: "imolaBox" }, roofTop: "#8e9196", fascia: "fasciaWhite",
    },
    sources: [
      "https://xzonextreme.altervista.org/2009/06/circuiti-imola/ – 'I 32 nuovi box, autorimesse modulari di 100 mq ciascuna', ~250 m; the Terrazza roofs the boxes; Direzione Gara on 3 levels",
      "https://www.tesoriditaliamagazine.it/2019/02/autodromo-enzo-e-dino-ferrari-di-imola/ – 32 box (previously 18); Tilke, completed September 2007",
      "https://www.ilrestodelcarlino.it/imola/cronaca/autodromo-nuova-terrazza-dxaop99a (23.10.2024) – a building planned on the box roof terrace, first lot 2026",
      "Photo: 'Paddock Autodromo Imola' (Danysan1, Wikimedia Commons, CC BY-SA 3.0, 2018)",
    ],
    checked: "2026-10-09: trial (height estimated from a photo; a building on the terrace is planned from 2026)",
    evidence: {
      confirmed: ["32 modular garages of 100 m², ~250 m (2009, 2019 articles)", "a roof terrace over the garages"],
      photo: ["~6.2 m to the terrace, the canopies' depth (2018 photo, CC BY-SA 3.0)"],
      map: ["the footprint: the map's 'Box' record (238 × 18 m)"],
      inferred: [],
    },
  },
  {
    id: "red-bull-ring-pits", name: "Red Bull Ring – Boxengebäude", kind: "pit-building",
    venue: [19], loc: ["Spielberg"], years: [2011, null],
    status: "trial",
    // the map's two "Box" records along the pit lane (190 m + 117 m; heights only guessed: 8 m)
    replaces: { names: /^Box$/, near: [47.220102, 14.764084], within: 220 },
    builder: "pitBuilding",
    params: {
      // confirmed: an elongated building, workshop boxes on the ground floor with lift gates to the pit lane, VIP
      // lounges on the 1st floor with inclined glazing and loggias, aluminium-glass facade – nextroom (Domenig &
      // Wallner, 2011); 30 boxes – auto motor und sport (2025); the glazing leaning out over the pit lane under a
      // white roof – photo 2021. estimated (photo): ~12 m to the roof, the glazing's lean, the roof's overhang.
      // (the storeys over the garages are a model in every season – `upper` below; this is what stands if it cannot be read)
      garages: 30, height: 12, slopedGlass: { y0: 5.8, y1: 10.4, lean: 2.6 },
      plate: 0.9, overhang: { pit: 5, paddock: 1.5, end: 2 },
      facade: { pit: "pitGlass", paddock: "paddockPanels" }, roofTop: "#e9ecee", fascia: "fasciaWhite",
    },
    // The storeys over the garages are a model, made with its +Z to the pit lane (`turned`): from 2026 the building as
    // it stands since it was lengthened east (four more boxes, a medical centre); up to 2025 the building before that –
    // the 30 boxes and the wedge of race control, a file of its own in the same frame (`seasons`: it ends 58 m short of
    // the pit-entry end, with nothing to fill under – `fill: false`, `span`; the old medical centre that stood east of
    // the wedge until autumn 2025 is not in it: there the builder's garage level stands alone). The map's outline ends, on the pit lane, at the noses of the white fins between the
    // garages (the roof deck's edge in aerial imagery) – the real doors stand 2 m behind them – and the builder puts its
    // garage fronts on that edge: the model's fin noses (z +12.8) stand on the built front line (`front`), which puts it
    // on its real place (2026 race: 0.3 m off); with its door line there instead it stood 2.25 m nearer the track. The
    // old building, the wedge and the first 26 m of the 2026 section stand over the built garages; the last 32.5 m at the
    // pit-entry end – the map does not have them yet – get plain walls under them (`along`: the model's middle is 15.85 m
    // towards the pit entry from the map outline's). `maxDepth`: the garage level is cut to the model's depth (the
    // builder's own building is 27 m deep after the outline, the model 23.6 m from the fins' noses to its paddock face).
    // `also`: what stands on the roof deck – four white marquees up to 2026 (sold that autumn), from 2027 the roofed, glazed
    // roof storey announced for the July 2027 race (its look is a guess: no picture of it is published).
    upper: { file: "rbr_pit_upper.glb", garageTop: 4.2, front: 12.8, length: 338, depth: 21.6, maxDepth: 23.6, along: -15.85, turned: true,
      seasons: [{ to: 2025, file: "rbr_pit_upper_2025.glb", fill: false, span: [-111, 169.5] }],
      also: [{ file: "rbr_pit_tents2026.glb", to: 2026 }, { file: "rbr_pit_roof2027.glb", from: 2027 }] },
    sources: [
      "src/data/models/rbr_pit_upper.glb – made for this app (2026-11-24): the building over the garages as it stands since 2026 – the first floor behind glass leaning out over the pit lane, white fins up to the roof deck, the podium platform, the grey wedge of race control at the pit-entry end of the old building, the 2026 section (a set-back glass floor under a thick roof slab) and the medical centre – its plan after OpenStreetMap's outline and aerial imagery, press and Wikimedia Commons photos compared by eye, nothing copied; published: boxes 17 × 7 × 4.2 m, four more boxes and a medical centre for 2026; the 2026 section's length (59 m) and every height estimated; no outside asset, no logo or lettering",
      "src/data/models/rbr_pit_upper_2025.glb – made for this app (2026-11-24): the same building as it stood up to 2025, before the extension – the 30 boxes and the wedge of race control, its east end a closed wall; the same sources; the old medical centre east of it (pulled down in autumn 2025) is not shown – no plan or photo of it was found; no outside asset, no logo or lettering",
      "src/data/models/rbr_pit_tents2026.glb – made for this app (2026-11-24): the four white marquees on the roof deck up to 2026 (aerial imagery, photos compared by eye); no outside asset",
      "src/data/models/rbr_pit_roof2027.glb – made for this app (2026-11-24): the roofed, fully glazed roof storey reported for the 2027 race (Kleine Zeitung via laola1.at 2026-09-30, leadersnet.at 2026-10-01, meinbezirk.at 2026-10-09: about 250 m, ready for 9–11 July 2027) – 231 m of glass under a flat white roof; its look is a guess, no picture is published; no outside asset",
      "https://www.nextroom.at/building.php?id=36412&inc=datenblatt – Domenig & Wallner 2011: Werkstättengebäude, EG boxes with lift gates to the pit lane, 1. OG VIP lounges with inclined glazing and loggias; aluminium-glass facade",
      "https://www.auto-motor-und-sport.de/formel-1/umbau-red-bull-ring-spielberg-boxengebaeude/ – 30 boxes (2025), extension east",
      "Photo: '2021 4 Hours of Red Bull Ring – Paddock' (United Autosports, Wikimedia Commons, CC BY-SA 2.0)",
    ],
    checked: "2026-11-26: trial (a model over the garages in every season – up to 2025 the building before its extension, from 2026 the lengthened one; heights and the 2026 section's length estimated, the 2027 roof storey a guess)",
    evidence: {
      confirmed: ["workshop boxes with lift gates, VIP lounges with inclined glazing (nextroom, 2011)", "30 boxes (auto motor und sport, 2025)", "four more boxes and a medical centre for 2026 (redbullring.com)", "a roofed, glazed roof storey for the 2027 race (press, autumn 2026)"],
      photo: ["~12 m to the roof, the glazing's lean, the roof's overhang (2021 photo, CC BY-SA 2.0)", "the 2026 section's pit-lane side (press photos of April 2026, compared only)"],
      map: ["the footprint: the map's two 'Box' records"],
      inferred: ["the 2026 section's length (59 m)", "every height of the model", "the 2027 roof storey's look"],
    },
  },
  {
    id: "red-bull-ring-start-gantry", name: "Red Bull Ring – the start gantry over the main straight", kind: "tower",
    venue: [19], loc: ["Spielberg"], years: [2011, null],
    status: "trial",
    // At its place in aerial imagery (2026 race): its leg on the pit side 1.8 m behind the track's edge – on the pit
    // wall's line –, the other 6.3 m beyond the far edge and 6.7 m before the Start-Ziel grandstand's wall; the track as
    // this app draws it (13.9 m) passes between them. Below the beam (6.6 m) only the lights' panel hangs lower, at 5.6 m.
    // `footprint`: its leg on the pit wall only – the beam lies over the track, and rain must fall under it.
    replaces: { names: /^\(no map record makes way\)$/ },
    // `lights`: its dark panel hangs under the beam on the side the cars drive away to; the lamps hang before it, under
    // the beam, looking back at the grid.
    model: { file: "rbr_gantry.glb", anchor: [47.220051, 14.76484], heading: 254.85, lights: { y: [5.6, 6.5], z: 0.35, face: -1 },
      footprint: [[47.2200564, 14.7648488], [47.2200494, 14.7648516], [47.2200456, 14.7648312], [47.2200526, 14.7648284]] },
    sources: [
      "src/data/models/rbr_gantry.glb – made for this app (2026-11-24): a plain white portal over the track west of the grid, 22.9 m between its legs, its underside 6.6 m up – its place after aerial imagery, its heights estimated; no lettering; no outside asset",
    ],
    checked: "2026-11-24: trial (place from aerial imagery; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["a white gantry over the main straight (aerial imagery and race photos, compared only)"],
      map: [],
      inferred: ["its heights (6.6 m under the beam)", "since when it stands"],
    },
  },
  {
    id: "yas-marina-pits", name: "Yas Marina Circuit – pit building", kind: "pit-building",
    venue: [70], loc: ["Yas Island", "Yas Marina", "Abu Dhabi"], years: [2009, null],
    status: "trial",
    // the map's pit building record (375 × 30 m, no name; height only guessed: 8 m) – the one at this point
    replaces: { near: [24.469576, 54.605952], within: 20 },
    builder: "pitBuilding",
    params: {
      // confirmed: 40 air-conditioned garages (published). seen in photos: garages under a canopy on the pit lane,
      // glazed floors above (2021); from the paddock, two floors of windows in light stone-coloured walls behind the
      // domed team buildings, a row of white peaked fabric canopies on the roof (2010).
      // estimated (photos): ~14 m to the roof, the canopies' size and spacing
      garages: 40, height: 14,
      balconies: [{ y: 5.4, depth: 4, rail: false, thick: 0.5 }],
      tents: { spacing: 25, peak: 9, lift: 1.5, cover: 0.9 },
      plate: 0.7, overhang: { pit: 1, paddock: 1, end: 1 },
      facade: { pit: "pitGlass", paddock: "yasPaddock" }, roofTop: "#c9c6bf", fascia: "fasciaWhite",
    },
    // (v0.60: the storeys over the garages as a model of their own – 374 × 36 m, a 12 m block down to the ground at each
    // end: no fill walls)
    upper: { file: "yas_pit_upper.glb", garageTop: 4.8, front: 18, length: 374, depth: 36, fill: false },
    sources: [
      "src/data/models/yas_pit_upper.glb – the storeys over the garages, made for this app (2026-11-17) from the figures below and the photos listed compared by eye: glazed floors over a canopy on the pit lane, an open terrace over the garages, stone-coloured walls, white peaked fabric canopies on the roof; no outside asset, no logo or lettering",
      "https://www.formula1.com/en/racing/2017/United_Arab_Emirates.html – 'the state-of-the-art pit building boasts 40 air-conditioned garages'",
      "https://en.wikipedia.org/wiki/Yas_Marina_Circuit – 'a team building behind the pit building, Media Center, Dragster Track and VIP Tower'",
      "https://www.cebarco.com.bh/project/yas-marina-circuit/ – pit building and paddock club, Tilke & Partners, December 2008",
      "Photos (for comparison only): Alexander Yee, Flickr 4531657341 / 4532275554 (CC BY-NC-ND 2.0, 2010); 'Asian Le Mans Series 2021 – Race 4 – Pitlane exit before start' (Wikimedia Commons, CC BY-SA 2.0)",
    ],
    checked: "2026-10-09: trial (height and the roof canopies estimated from photos); 2026-11-17: the upper storeys from the model file (v0.60)",
    evidence: {
      confirmed: ["40 air-conditioned garages (formula1.com)"],
      photo: ["~14 m to the roof; the roof canopies' size and spacing (2010 photos CC BY-NC-ND 2.0, compared only; 2021 photo CC BY-SA 2.0)"],
      map: ["the footprint: the pit building record at its position (375 × 30 m)"],
      inferred: [],
    },
  },
  {
    id: "yas-marina-tower", name: "Yas Marina Circuit – Shams control tower", kind: "tower",
    venue: [70], loc: ["Yas Island", "Yas Marina", "Abu Dhabi"], years: [2009, null],
    status: "trial",
    // the map's "Control Tower" (man_made = tower, 33 × 24 m) – its record at this point
    replaces: { near: [24.470409, 54.608769], within: 5 },
    // a white octagonal shaft under a glazed disc (photos); 63 m to the top – estimated
    model: { file: "yas_tower.glb", anchor: [24.470409, 54.608769], heading: 0 },
    sources: [
      "src/data/models/yas_tower.glb – made for this app (2026-11-17): a white octagonal shaft and a glazed disc, 63 m high (estimated), from Wikimedia Commons photos compared by eye; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building 'Control Tower' (man_made = tower) at its position",
    ],
    checked: "2026-11-17: trial (place from the map; the height and the disc's size estimated)",
    evidence: {
      confirmed: [],
      photo: ["the white shaft and the glazed disc (Wikimedia Commons, compared only)"],
      map: ["the place: the map's 'Control Tower' building"],
      inferred: ["the height (63 m)"],
    },
  },
  {
    id: "sakhir-tower", name: "Bahrain International Circuit – Sakhir Tower", kind: "tower",
    venue: [63], loc: ["Sakhir", "Bahrain"], years: [2004, null],
    status: "trial",
    // the map's "Sakhir Tower" (man_made = tower, about 38 m across) – its record at this point
    replaces: { near: [26.035443, 50.511542], within: 6 },
    // a drum of eight ringed storeys from the ground up, a roof terrace under a tent (photos); every height estimated
    model: { file: "bh_tower.glb", anchor: [26.035443, 50.511542], heading: 0 },
    sources: [
      "src/data/models/bh_tower.glb – made for this app (2026-11-18, first pass): a drum of eight storeys with ring balconies, a roof terrace at 33 m under a membrane tent, a mast to 53 m – from pre-opening figures (a nine-storey VIP tower) and Wikimedia Commons photos compared by eye; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building 'Sakhir Tower' (man_made = tower) at its position",
    ],
    checked: "2026-11-18: trial (place from the map; the heights and which way its entrance faces are estimates)",
    evidence: {
      confirmed: [],
      photo: ["the drum of ringed storeys and the tent on its roof (Wikimedia Commons, compared only)"],
      map: ["the place: the map's 'Sakhir Tower' building"],
      inferred: ["the heights (terrace 33 m, mast 53 m)", "the entrance's side"],
    },
  },
  {
    id: "singapore-esplanade", name: "Singapore – Esplanade, Theatres on the Bay", kind: "tower",
    venue: [61], loc: ["Marina Bay", "Singapore"], years: [2008, null],
    status: "trial",
    // on the map's own outlines (the podium and the two shells): they make way. The track's edge passes 6.6 m from the
    // podium's outline and 6.9 m from the Theatre shell's (measured against this app's track, v0.66)
    replaces: { names: /^Esplanade (Theatres on the Bay|Concert Hall|Theatre)$/ },
    model: { file: "sgp_esplanade.glb", anchor: [1.28953, 103.855824], heading: 180 },
    sources: [
      "src/data/models/sgp_esplanade.glb – made for this app (2026-11-20): the Concert Hall and Theatre shells (about 110 m across, 35 m high) with their triangular sun shades on a pink-brown podium, softly lit at night – its plan after OpenStreetMap's outlines, a Wikimedia Commons photo compared by eye, nothing copied; the shells' profile and the shades' size estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline and height tags (the model's plan and place)",
    ],
    checked: "2026-11-20: trial (plan and place from the map; look from photos, heights partly estimated)",
    evidence: {
      confirmed: [],
      photo: ["the two spiked shells on their podium (Wikimedia Commons, compared only)"],
      map: ["the plan and the place: the map's own outlines"],
      inferred: ["the shells' profile", "the size of the sun shades"],
    },
  },
  {
    id: "singapore-fullerton", name: "Singapore – The Fullerton Hotel", kind: "tower",
    venue: [61], loc: ["Marina Bay", "Singapore"], years: [2008, null],
    status: "trial",
    // on the map's own outline (three records under that name): they make way; 25 m from the track's edge
    replaces: { names: /^The Fullerton Hotel$/ },
    model: { file: "sgp_fullerton.glb", anchor: [1.286184, 103.853093], heading: 180 },
    sources: [
      "src/data/models/sgp_fullerton.glb – made for this app (2026-11-20): a grey granite block (25 m, 30 m at its middle, a roof pavilion to 36 m) with giant colonnades on its long fronts, base and cornice bands, rows of windows, lit at night – its plan after OpenStreetMap's outline, a Wikimedia Commons photo compared by eye, nothing copied; the numbers of columns and windows estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline and height tags (the model's plan and place)",
    ],
    checked: "2026-11-20: trial (plan and place from the map; look from photos, heights partly estimated)",
    evidence: {
      confirmed: [],
      photo: ["the granite fronts and their giant columns (Wikimedia Commons, compared only)"],
      map: ["the plan and the place: the map's own outlines"],
      inferred: ["the numbers of columns and windows"],
    },
  },
  {
    id: "singapore-national-gallery", name: "Singapore – National Gallery (the former Supreme Court and City Hall)", kind: "tower",
    venue: [61], loc: ["Marina Bay", "Singapore"], years: [2008, null],
    status: "trial",
    // on the map's own outlines ('Old Supreme Court' with its dome parts, 'Old City Hall'): they make way – not the new
    // 'Supreme Court of Singapore' behind; 14 m from the track's edge
    replaces: { names: /^(Old Supreme Court|Old City Hall)$/ },
    model: { file: "sgp_national_gallery.glb", anchor: [1.290025, 103.851506], heading: 180 },
    sources: [
      "src/data/models/sgp_national_gallery.glb – made for this app (2026-11-20): the former Supreme Court (portico, a ribbed dome with its lantern, 42 m) and the former City Hall (a long colonnade) in cream stone, lit at night – its plan after OpenStreetMap's outlines and height tags, Wikimedia Commons photos compared by eye, nothing copied; the dome's drum and the numbers of columns estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline and height tags (the model's plan and place)",
    ],
    checked: "2026-11-20: trial (plan and place from the map; look from photos, heights partly estimated)",
    evidence: {
      confirmed: [],
      photo: ["the portico and dome, City Hall's colonnade (Wikimedia Commons, compared only)"],
      map: ["the plan and the place: the map's own outlines"],
      inferred: ["the dome's drum", "the numbers of columns"],
    },
  },
  {
    id: "singapore-anderson-bridge", name: "Singapore – Anderson Bridge (1910): the steel trusses the track runs between", kind: "tower",
    venue: [61], loc: ["Marina Bay", "Singapore"], years: [2008, null],
    status: "trial",
    // Three bowstring trusses with no deck: this app's track is the road. The second version (2026-11-21) has the trusses
    // where the real ones stand (12.2 and 11.1 m apart); the track runs between the north-east and the middle one in a
    // corridor of its own, 9 m wide and straight (localwidth.js – the circuit's usual 12 m put the track's edges where
    // the trusses are): the trusses' inner faces are 1.2 m outside its edges, the end pylons 1.1 m.
    // The map has no building for the bridge: nothing makes way.
    // `footprint`: the middle truss only – the model's box lies across the track, and rain must fall between the trusses.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "sgp_anderson_bridge_v2.glb", anchor: [1.287275, 103.853017], heading: 218.8,
      footprint: [[1.28748, 103.8527737], [1.2870799, 103.8532681], [1.28707, 103.8532603], [1.2874701, 103.8527659]] },
    sources: [
      "src/data/models/sgp_anderson_bridge_v2.glb – made for this app (2026-11-21, second version: the trusses at their real spacing): three steel bowstring trusses 67 m long (7.1 m at the crown) tied overhead by five arched ribs, four rusticated stone pylons at the outer trusses' ends, the footway balustrade, lit at night – from aerial imagery and three Wikimedia Commons photos compared by eye, nothing copied; published: 70 m long, 28 m wide, opened 1910; the trusses' height, the number of panels and the pylons' size estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the bridge's carriageway and footways (the place); the trusses' places and spacing from aerial imagery (± 1.5 m)",
    ],
    checked: "2026-11-21: trial (place ± 1.5 m; the trusses at their real spacing, 1.2 m outside this app's 9 m track on the bridge)",
    evidence: {
      confirmed: ["the span and the year (published: 70 m, 1910)"],
      photo: ["three bowstring trusses with arched ribs overhead, stone pylons at the ends (Wikimedia Commons, compared only)"],
      map: ["the place: the road over the river"],
      inferred: ["the trusses' height", "the number of panels"],
    },
  },
  // Interlagos: seven white lattice towers on the infield lawn east of the Hospitality Center – one entry each, the same
  // model file. Their places are read off leaning aerial imagery (± 6 m), 165 m and more from the track; each stands on
  // the ground under it. Whether they stand on a race weekend is not confirmed (the lawn is the festival ground).
  ...[[-23.703293, -46.697117], [-23.703788, -46.697531], [-23.703914, -46.697266], [-23.704298, -46.697961], [-23.704424, -46.697696], [-23.704535, -46.697432], [-23.704651, -46.697167]].map((at, i) => ({
    id: "interlagos-lawn-tower-" + (i + 1), name: "Interlagos – a white lattice tower on the infield lawn (" + (i + 1) + " of 7)", kind: "tower",
    venue: [14], loc: ["São Paulo", "Sao Paulo"], years: [2025, null],
    status: "trial",
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "spo_tower.glb", anchor: at, heading: 0 },
    sources: [
      "src/data/models/spo_tower.glb – made for this app (2026-11-22): a white lattice tower shaped like an hourglass, 15 m – seen in aerial imagery of April 2025 only: its place is good to about 6 m, its height and lattice are estimated; no outside asset",
    ],
    checked: "2026-11-23: trial (place from aerial imagery, ± 6 m; height estimated; not confirmed for race weekends)",
    evidence: {
      confirmed: [],
      photo: ["seven white hourglass towers on the lawn (aerial imagery of April 2025, compared only)"],
      map: [],
      inferred: ["the height (15 m)", "the lattice", "that they stand during a race weekend"],
    },
  })),
  {
    id: "interlagos-hospitality-center", name: "Interlagos – the Hospitality Center (2025) in the infield, behind the paddock", kind: "tower",
    venue: [14], loc: ["São Paulo", "Sao Paulo"], years: [2025, null],
    status: "trial",
    // 116 m from the track, on the slope that falls from the paddock to the lake: the elevation model has the ground
    // under it falling 18 m along its 142 m (it is older than the building). `level: "mid"`: a terrace is cut and filled
    // at the middle height of the ground under it before the model is stood there. The map's blocks inside its plan make way
    // (`footprint`: the plan and the two small blocks the map has against its north-east end and its back).
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "spo_hospitality.glb", anchor: [-23.70333, -46.698134], heading: 137.23, level: "mid",
      footprint: [[-23.7035484, -46.6989101], [-23.7025818, -46.6977762], [-23.703013, -46.6973434], [-23.7039796, -46.6984772]] },
    sources: [
      "src/data/models/spo_hospitality.glb – made for this app (2026-11-22): three decks with thick white edges and glass rails round a dark glazed body with rounded corners (142.5 × 52 m), a white barrel-vault roof over the top deck (to 22 m), lit at night – its plan after OpenStreetMap's outline, aerial imagery and one Wikimedia Commons photo from the air compared by eye, nothing copied; published: three floors, 22 m, 22,000 m² (São Paulo city hall); deck heights estimated; the lettering on its roof is not shown; no outside asset",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-23: trial (plan and place from the map; look from one photo; heights estimated; the ground under it levelled)",
    evidence: {
      confirmed: ["three floors, 22 m high, opened for the 2025 race (published)"],
      photo: ["white deck edges round a dark glazed body under a white vault (Wikimedia Commons, compared only)"],
      map: ["the plan and the place: OpenStreetMap's outline"],
      inferred: ["the deck heights", "the column spacing", "the floor's level on the slope"],
    },
  },
  {
    id: "interlagos-footbridge", name: "Interlagos – the footbridge over the track and the pit exit at the south end of the main straight", kind: "tower",
    venue: [14], loc: ["São Paulo", "Sao Paulo"], years: [2018, null],
    status: "trial",
    // The map has its footway from sector M's front line to the pit building's south end. This app builds the pit
    // building about 10 m further from the track and 5 m further south than the map's outline (PIT_UPPERS 14): at the
    // map's place the bridge's east pier stood on the pit apron before the last garage and its deck in the membrane roof.
    // It stands beside the pit building as built (2025 race): its east pier 2.4 m south of the building's end and 9.3 m
    // behind the garage fronts, as in the map – 10.2 m east and 6.7 m south of the map's place. `drape`: the stairs' feet
    // on the ground at either end.
    // `footprint`: its west pier only – the span lies over the track and the pit lane, and rain must fall under it.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "spo_footbridge.glb", anchor: [-23.7061, -46.6993804], heading: 165.23, drape: true,
      footprint: [[-23.7060842, -46.6994001], [-23.7060801, -46.6993831], [-23.7061185, -46.6993721], [-23.7061227, -46.6993891]] },
    sources: [
      "src/data/models/spo_footbridge.glb – made for this app (2026-11-22): a white footbridge of one 48 m span, its deck 6.2 m over the ground, a pier and a stair at either end – its place after OpenStreetMap's footway and aerial imagery; seen from afar and from above only: its look and height are estimated, and whether a pier stands at the pit wall is not known (none is shown); no outside asset",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the footway across the track (the place)",
    ],
    checked: "2026-11-23: trial (place from the map; look and height estimated)",
    evidence: {
      confirmed: [],
      photo: ["a white footbridge across the straight's south end (aerial imagery, compared only)"],
      map: ["the place: OpenStreetMap's footway"],
      inferred: ["its look", "its height (6.2 m under the deck)", "no pier at the pit wall"],
    },
  },
  {
    id: "spa-start-gantry", name: "Spa-Francorchamps – the start lights' gantry over the pit straight", kind: "tower",
    venue: [7], loc: ["Spa-Francorchamps"], years: [2007, null],
    status: "trial",
    // A pale lattice across the track at the start line, from beyond the track's far edge to the platform behind the pit
    // wall, 22.7 m; its light panel hangs over the track on the side the grid looks at. SPA_GANTRY_PLACE
    // `footprint`: its outer leg only – the beam lies over the track, and rain must fall under it.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "spa_gantry.glb", anchor: [50.444189, 5.96487], heading: 150.07, lights: { y: [5.7, 7.0], z: 0.9, face: 1 },
      footprint: [[50.4441927, 5.9648602], [50.4441962, 5.96487], [50.4441838, 5.9648812], [50.4441802, 5.9648714]] },
    sources: [
      "src/data/models/spa_gantry.glb – made for this app (2026-11-26): a pale grey lattice girder on two legs, 22.7 m between them, its underside 6.6 m up, a blank light panel over the track – its place after aerial imagery (the track line's first point lies under it), its heights estimated; no lettering; no outside asset",
    ],
    checked: "2026-11-26: trial (place from aerial imagery; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["a pale lattice gantry at the start line (aerial imagery, compared only)"],
      map: [],
      inferred: ["its heights (6.6 m under the girder)", "since when it stands"],
    },
  },
  {
    id: "monza-hospitality", name: "Monza – the Hospitality Building at the pit exit", kind: "tower",
    venue: [39], loc: ["Monza"], years: [2018, null],
    status: "trial",
    // On the map's outline (90.5 × 28.4 m) north of the garages; its track face stands 4.2 m OUT from the door line, towards
    // the track (pit frame v +4.2 over u 244 … 334, its roof edge 5.55 m): the lane's working strip ends at the building
    // (the concrete band stops at u 238), the fast lane (7.5 … 11.5 m) runs on past it. The map's block, drawn with ribbon
    // glazing (landmarks.js), makes way.
    replaces: { names: /^hospitality building$/i },
    model: { file: "mza_hospitality.glb", anchor: [45.618827, 9.281646], heading: 276.13 },
    sources: [
      "src/data/models/mza_hospitality.glb – made for this app (2026-11-26): three glazed floors between white slab edges, a terrace, a thin wide white roof in three shallow ridges on slim columns (17.2–17.8 m) – its plan after OpenStreetMap's outline (way 194458105), its look after one photograph and aerial imagery compared by eye, nothing copied; floor heights and the roof estimated; no lettering, no outside asset",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-26: trial (plan and place from the map; look and heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["glazed floors under a thin white roof (one photograph and aerial imagery, compared only)"],
      map: ["the plan and the place: OpenStreetMap's outline"],
      inferred: ["the floor heights (4.6 / 9.0 / 13.4 m)", "the roof (17.2–17.8 m)", "since when it stands"],
    },
  },
  {
    id: "monza-centro-medico", name: "Monza – the Centro Medico south of the garages", kind: "tower",
    venue: [39], loc: ["Monza"], years: [2018, null],
    status: "trial",
    replaces: { names: /^centro medico$/i },
    model: { file: "mza_medical.glb", anchor: [45.615965, 9.281697], heading: 276.13 },
    sources: [
      "src/data/models/mza_medical.glb – made for this app (2026-11-26): two low white blocks (4.6 m) under a flat roof with a dark edge – its plan after OpenStreetMap's outline (way 194458108); its look an estimate; no lettering, no outside asset",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-26: trial (plan and place from the map; look estimated)",
    evidence: { confirmed: [], photo: [], map: ["the plan and the place: OpenStreetMap's outline"], inferred: ["its look and height (4.6 m)", "since when it stands"] },
  },
  {
    id: "monza-finish-gantry", name: "Monza – the gantry before the control line, over the track and the pit lane", kind: "tower",
    venue: [39], loc: ["Monza"], years: [2018, null],
    status: "trial",
    // A lattice from beyond the track's far edge across the track, the pit wall and the pit lane to the paddock side, 47 m,
    // on three legs, 20 m before the control (finish) line – which at Monza lies 310 m before the start line. Not the start
    // lights' gantry: the grid's lamps stay on this app's own gantry at the start line (no `lights`).
    // Moved 1 m along its beam towards the paddock from the surveyed place: there its leg on the pit wall stood 0.4 m from
    // this app's track edge (the track, drawn round the cars' line, lies 5 m nearer the pits here than the real tarmac);
    // now 1.4 m. MZA_FGANTRY_PLACE. `footprint`: its leg beyond the track only.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "mza_finish_gantry.glb", anchor: [45.616015, 9.2805557], heading: 186.13,
      footprint: [[45.6160249, 9.2805443], [45.616023, 9.2805698], [45.6160051, 9.2805671], [45.616007, 9.2805416]] },
    sources: [
      "src/data/models/mza_finish_gantry.glb – made for this app (2026-11-26): a lattice girder 2 m wide on three legs, 47 m, its underside 7.4 m up, a blank board over the track – its place and span after aerial imagery (corrected for the picture's lean), its heights and the board estimated; no lettering; no outside asset",
    ],
    checked: "2026-11-26: trial (place and span from aerial imagery; heights estimated)",
    evidence: { confirmed: [], photo: ["a lattice gantry across the track and the pit lane before the control line (aerial imagery, compared only)"], map: [], inferred: ["its heights (7.4 m under the girder)", "the board", "since when it stands"] },
  },
  {
    id: "monza-torre-sud", name: "Monza – Torre Sud, one of the two 1955 towers on the main straight", kind: "tower",
    venue: [39], loc: ["Monza"], years: [1955, null],
    status: "trial",
    // The map has a point only (node 2396630532); the model stands 4 m west of it – at the point its face met the track's verge. The tower built in code at the point (landmarks.js) makes way.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "mza_tower.glb", anchor: [45.616199, 9.28059], heading: 6.13 },
    sources: [
      "src/data/models/mza_tower.glb – made for this app (2026-11-26): a concrete core with an outside stair, a grey band, three floors of blue-green glass in a silver grid, a set-back top floor; 9 × 9 m with cut corners, 21 m – after this app's research note (docs/research/monza_buildings.md) and photographs compared by eye, nothing copied; no lettering, no outside asset",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the tower's point (the place; no outline is mapped)",
    ],
    checked: "2026-11-26: trial (place from a map point – low confidence; look from the research note)",
    evidence: { confirmed: [], photo: ["a square glazed tower with a set-back top floor (photographs, compared only)"], map: ["the place: OpenStreetMap's point"], inferred: ["its exact place and its turn", "its size (9 × 9 m, 21 m)"] },
  },
  {
    id: "monza-torre-nord", name: "Monza – Torre Nord, one of the two 1955 towers on the main straight", kind: "tower",
    venue: [39], loc: ["Monza"], years: [1955, null],
    status: "trial",
    // At the map's point (node 2396630508), 0.8 m from this app's track edge at its nearest; the tower built in code there (landmarks.js) makes way.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "mza_tower.glb", anchor: [45.621444, 9.281328], heading: 6.13 },
    sources: [
      "src/data/models/mza_tower.glb – made for this app (2026-11-26): a concrete core with an outside stair, a grey band, three floors of blue-green glass in a silver grid, a set-back top floor; 9 × 9 m with cut corners, 21 m – after this app's research note (docs/research/monza_buildings.md) and photographs compared by eye, nothing copied; no lettering, no outside asset",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the tower's point (the place; no outline is mapped)",
    ],
    checked: "2026-11-26: trial (place from a map point – low confidence; look from the research note)",
    evidence: { confirmed: [], photo: ["a square glazed tower with a set-back top floor (photographs, compared only)"], map: ["the place: OpenStreetMap's point"], inferred: ["its exact place and its turn", "its size (9 × 9 m, 21 m)"] },
  },
  {
    id: "zandvoort-start-gantry", name: "Zandvoort – the start lights' gantry over the main straight", kind: "tower",
    venue: [55], loc: ["Zandvoort"], years: [2020, null],
    status: "trial",
    // A dark lattice across the track 31 m past the start line, from beyond the track's far edge to the pit wall, 21.4 m;
    // its light panel hangs over the track on the grid's side – this app's five start lamps hang on it (`lights`).
    // At its surveyed place again (v0.70 had it 2.5 m nearer the pits: this app's track, drawn round the cars' line, lay
    // 3.7 m nearer the pits than the real tarmac, and the leg on the pit wall stood inside it). With the track's edges
    // surveyed (trackdata.js) that leg stands on the pit wall, 1.2 m outside the track's edge. ZAN_GANTRY_PLACE.
    // `footprint`: its leg beyond the track only.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "zan_gantry.glb", anchor: [52.389763, 4.541171], heading: 202.13, lights: { y: [5.9, 7.2], z: 0.9, face: 1 },
      footprint: [[52.3897747, 4.5411629], [52.3897679, 4.5411901], [52.3897513, 4.5411791], [52.3897581, 4.5411519]] },
    sources: [
      "src/data/models/zan_gantry.glb – made for this app (2026-11-26): a dark lattice girder on two legs, 21.4 m between them, its underside 6.8 m up, a blank light panel over the track – its place and span after the PDOK aerial picture (its shadow shows), its heights estimated; no lettering; no outside asset",
    ],
    checked: "2026-11-26: trial (place and span from the aerial picture; heights estimated)",
    evidence: { confirmed: [], photo: ["a gantry across the track past the start line, its shadow on the tarmac (aerial picture, compared only)"], map: [], inferred: ["its heights (6.8 m under the girder)", "since when it stands"] },
  },
  {
    id: "interlagos-start-gantry", name: "Interlagos – the start lights' gantry over the main straight", kind: "tower",
    venue: [14], loc: ["São Paulo", "Sao Paulo"], years: [2018, null],
    status: "trial",
    // A black truss across the track before the Pit Stop Club, 51 m south of the pit building's north end (aerial imagery:
    // the truss and its shadow). Along the track it stands where it really does; across it, on this app's own edges – the
    // track is drawn 2.3 m further west than the real one here: its leg on the pit side 1.5 m behind the track's edge,
    // the other 1.5 m beyond the far edge (the model is 17 m between its legs for this app's 14 m track; the real legs
    // stand 15.6 m apart). As placed (2025 race): 1.5 m outside either edge; below 6 m only its light panel hangs over the track.
    // `footprint`: its leg on the pit side only – the truss lies over the track, and rain must fall under it.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "spo_gantry.glb", anchor: [-23.7040078, -46.6998112], heading: 345.77, lights: { y: [5.7, 6.9], z: 0.8, face: 1 },
      footprint: [[-23.7040124, -46.6998069], [-23.7040137, -46.6998126], [-23.7040015, -46.699816], [-23.7040001, -46.6998103]] },
    sources: [
      "src/data/models/spo_gantry.glb – made for this app (2026-11-26): a black truss on two legs, 17 m between them, its underside 6.5 m up, a blank light panel over the track on the side the grid looks at – its place along the track after aerial imagery of April 2025 (a dark truss and its shadow) and photographs compared by eye; its heights and its length estimated; no lettering; no outside asset",
    ],
    checked: "2026-11-26: trial (place along the track from aerial imagery; across it on this app's edges; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["a black truss across the main straight near the Pit Stop Club (aerial imagery and race photos, compared only)"],
      map: [],
      inferred: ["its heights (6.5 m under the truss)", "its length (the real legs stand 15.6 m apart)", "since when it stands"],
    },
  },
  {
    id: "mexico-palacio-de-los-deportes", name: "Mexico City – Palacio de los Deportes (1968), the copper dome west of the stadium section", kind: "tower",
    venue: [65], loc: ["Mexico City"], years: [1968, null],
    status: "trial",
    // On the map's own outline (the named record makes way), 310 m from the track: a landmark behind the stadium section.
    // `level`: the elevation model has the dome itself as a mound 28 m high – the ground under the footprint is levelled
    // to the low ground round it before the model is stood there.
    replaces: { names: /^Palacio de los Deportes$/ },
    model: { file: "mex_palacio.glb", anchor: [19.405285, -99.099802], heading: 180, level: true,
      footprint: [[19.4058733, -99.1008035], [19.4063487, -99.1000752], [19.4062104, -99.0992041], [19.4055064, -99.0986443], [19.4047274, -99.0987786], [19.4042258, -99.0995611], [19.4043695, -99.1004265], [19.4049515, -99.1009235]] },
    sources: [
      "src/data/models/mex_palacio.glb – made for this app (2026-11-21): a rounded-square copper dome (134 × 136 m, 43.6 m at its crown) of pointed panels on an 11 × 11 grid of arches, glazing under its rim, forty pairs of white V struts, two red terraces after the mapped outline with its eight entrance arms, lit at night – its plan after OpenStreetMap's outlines, aerial imagery and Wikimedia Commons photos compared by eye, nothing copied; published: a copper dome, opened 1968; every height estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the dome's and the terraces' outlines (the model's plan and place)",
    ],
    checked: "2026-11-21: trial (plan and place from the map; look from photos; heights estimated)",
    evidence: {
      confirmed: ["a copper dome, opened 1968 (published)"],
      photo: ["the dome of pointed copper panels on white V struts (Wikimedia Commons, compared only)"],
      map: ["the plan and the place: the map's own outlines"],
      inferred: ["every height", "the number of panels"],
    },
  },
  {
    id: "mexico-harp-helu", name: "Mexico City – Estadio Alfredo Harp Helú (2019), the baseball stadium's trident roof beside turn 1", kind: "tower",
    venue: [65], loc: ["Mexico City"], years: [2019, null],
    status: "trial",
    // On the map's own outline of the roof. Against this app's track (2025 race): on the ground its nearest part – the end
    // of the ramp – is 16.6 m from the track's edge; the middle blade's point hangs 9.6 m from it in plan, 38 m up.
    // The map's seating outlines there are not built by this app (grandstands.json: not a circuit grandstand); its two
    // 'Rampa' blocks make way (the model has the ramp). `footprint`: the roof's own outline, not its box.
    // `level`: the elevation model has the stadium as bumps and hollows (−11 … +7 m round the anchor): levelled first.
    replaces: { names: /^Rampa$/, within: 45 },
    model: { file: "mex_harp_helu.glb", anchor: [19.4040532, -99.0856152], heading: 180, level: true,
      footprint: [[19.4038453, -99.0863902], [19.4048295, -99.0862997], [19.4050871, -99.0862216], [19.4050157, -99.0859494], [19.4046271, -99.0849907], [19.4037559, -99.0844823], [19.4036926, -99.0844756], [19.4029579, -99.0858123], [19.4030356, -99.0859198]] },
    sources: [
      "src/data/models/mex_harp_helu.glb – made for this app (2026-11-21): the white trident roof – seven gabled blades lying towards the north-north-west, the middle one 130 m long and rising to a point 38.7 m up, three lower ones either side – on leaning steel columns, six dark stepped pyramids at the side blades' ends, a stepped ramp under the middle blade, the stands a dark mass, lit at night – its plan after OpenStreetMap's outline of the roof, aerial imagery and Wikimedia Commons photos compared by eye, nothing copied; published: about 20,000 seats, a steel and PTFE roof, opened 2019; every height estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the roof's outline (the model's plan and place)",
    ],
    checked: "2026-11-21: trial (plan and place from the map; look from photos; heights estimated; 16.6 m from this app's track edge on the ground)",
    evidence: {
      confirmed: ["a steel and PTFE roof, opened 2019 (published)"],
      photo: ["the white trident roof on leaning columns, the stepped pyramids (Wikimedia Commons, compared only)"],
      map: ["the plan and the place: the map's own outline of the roof"],
      inferred: ["every height", "the stands under the roof (a plain mass)"],
    },
  },
  {
    id: "austin-main-grandstand", name: "Circuit of the Americas – Main Grandstand (the roofed building behind the front bleachers)", kind: "tower",
    venue: [9], loc: ["Austin"], years: [2012, null],
    status: "trial",
    // The Main Grandstand is two things: the low bleachers along the fence (grandstands.json 'Main Grandstand', a model of
    // their own) and this building 16 m behind the fence line. On the map's block of it (20 m high, unnamed): it makes
    // way. Its canopy tip is 25.6 m from the track's edge (measured against this app's track, v0.67).
    replaces: { near: [30.13258, -97.641625], within: 4 },
    model: { file: "cota_stand_main_c.glb", anchor: [30.13258, -97.641625], heading: 38.25 },
    sources: [
      "src/data/models/cota_stand_main_c.glb – made for this app (2026-11-20): 150.5 m long, a lower tier of 11 rows, a red band, a floor of suites, an upper tier of 9 rows (4,400 seats), white end blocks, a white fabric canopy in ten scallops on eleven white trusses with three red pipes over it, a tube canopy over the concessions behind – from the published figures (Miró Rivera Architects, Walter P Moore, Architectural Record) and Wikimedia Commons photos compared by eye, nothing copied; tier depths and heights estimated (the canopy tip, 23.4 m, from its shadow); no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the outlines the model's plan and place were read from",
    ],
    checked: "2026-11-20: trial (length and bays from aerial imagery; the place across the track ± 3 m; heights estimated)",
    evidence: {
      confirmed: ["a canopy of white fabric with red pipes running parallel to the track (the architects' description)"],
      photo: ["the two tiers with the suites between them, the white end blocks (Wikimedia Commons, compared only)"],
      map: ["the place: the map's block behind the front bleachers"],
      inferred: ["tier depths", "heights (canopy tip from its shadow)", "the rear canopy"],
    },
  },
  {
    id: "austin-tower", name: "Circuit of the Americas – Observation Tower and the amphitheatre stage canopy", kind: "tower",
    venue: [9], loc: ["Austin"], years: [2012, null],
    status: "trial",
    // Stands where the shaft's foot is in aerial imagery (± 4 m), 10 m from the middle of the map's tower block. Makes
    // way: the map's tower block and the low square beside it (a square traced along the tower as it lies in a leaning
    // satellite picture – not a building), and the map's stage ('… Amphiteater'): the model brings the stage.
    // (Until v0.66 the tower was drawn by landmarks.js: a round core in a cone of tubes – unlike the real one.)
    replaces: { near: [30.134285, -97.637969], within: 4, also: { names: /Amphit/i } },
    model: { file: "cota_tower.glb", anchor: [30.134285, -97.637969], heading: 180 },
    sources: [
      "src/data/models/cota_tower.glb – made for this app (2026-11-20): a white stair shaft 8.5 m square, 76.5 m high with its deck at 70.1 m (published), eighteen red tubes over the deck, down one side and out as a canopy 50 m long over the amphitheatre's stage (8.5 m wide at the tower, 28 m at its end), a clear roof between the tubes, white trusses on V legs, the stage and its back wall; the tubes glow red at night – from the published figures (Miró Rivera Architects, circuitoftheamericas.com) and Wikimedia Commons photos compared by eye, nothing copied; the canopy's plan estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the outlines the model's plan and place were read from",
    ],
    checked: "2026-11-20: trial (heights published; the place ± 4 m; the canopy's direction, bearing 327, between the stage's and the plaza pond's)",
    evidence: {
      confirmed: ["251 ft (76.5 m) high, the deck at 230 ft (70.1 m), a veil of 18 red steel tubes (published)"],
      photo: ["the shaft, the tubes down one side and out over the stage (Wikimedia Commons, compared only)"],
      map: ["the place: the tower's foot in aerial imagery, by the map's tower block and stage"],
      inferred: ["the canopy's plan", "the stage's size"],
    },
  },
  {
    id: "austin-amphitheatre", name: "Circuit of the Americas – the amphitheatre's seats", kind: "tower",
    venue: [9], loc: ["Austin"], years: [2013, null],
    status: "trial",
    // The same origin and heading as the tower. The real seats lie on a grass slope; here two flat rings (0.12 m a row).
    // This app's ground under them is not level (4.1 m lower to 1.9 m higher than at the tower's foot): `drape` – the seats
    // follow the ground, as the real ones lie on their slope; placed level, rows stood under the ground on one side.
    // By name nothing makes way; the two low unnamed blocks whose centres lie inside the model's box go with it.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "cota_amphitheatre.glb", anchor: [30.134285, -97.637969], heading: 180, drape: true },
    sources: [
      "src/data/models/cota_amphitheatre.glb – made for this app (2026-11-20): two rings of red seats round the stage front (21 and 17 rows, about 5,500 places – 5,240 fixed seats published), a mixing booth – from aerial imagery and a Wikimedia Commons photo taken from the tower, compared by eye, nothing copied; the rake estimated; no outside asset",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the outlines the model's plan and place were read from",
    ],
    checked: "2026-11-20: trial (plan from aerial imagery; the rake an estimate)",
    evidence: {
      confirmed: [],
      photo: ["two rings of red seats before the stage (Wikimedia Commons, compared only)"],
      map: ["the place: before the map's stage"],
      inferred: ["the rake", "the rows"],
    },
  },
  {
    id: "austin-pylon", name: "Circuit of the Americas – the scoring pylon at the pit exit", kind: "tower",
    venue: [9], loc: ["Austin"], years: [2012, null],
    status: "trial",
    // Where: the chat side's place (the foot of its shadow, ± 1.5 m) slid 0.65 m across, away from the track (bearing 38): this
    // app has no wall between the track and the pit exit lane there – tarmac runs through –, and at the given place the
    // board's end was 0.7 m from the track's edge. Now its middle is 3.05 m from the track's edge and 4.05 m from the
    // measured pit lane line: each end of the 3.4 m board 1.35 m clear of the track and of a car leaving the pits.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "cota_pylon.glb", anchor: [30.1314646, -97.6390528], heading: 308.25 },
    sources: [
      "src/data/models/cota_pylon.glb – made for this app (2026-11-20): a black board 3.4 × 1.1 m from 5 m to 23.5 m up on a column, positions 1 to 10 on both faces, lit at night – from Wikimedia Commons photos compared by eye, nothing copied; the height from its shadow in aerial imagery, the board's layout estimated; no outside asset, no logo or lettering",
      "the place: the foot of its shadow in aerial imagery (± 1.5 m), between the track and the pit exit lane – slid 0.65 m across to stand clear of both (this app's track edge and pit lane line)",
    ],
    checked: "2026-11-20: trial (place ± 1.5 m; height from its shadow)",
    evidence: {
      confirmed: [],
      photo: ["a tall black board showing the running order (Wikimedia Commons, compared only)"],
      map: [],
      inferred: ["the height (23.5 m)", "the board's layout"],
    },
  },
  {
    id: "baku-old-city-wall", name: "Baku – the Old City (İçərişəhər) wall with eight round towers, from turn 8 westwards", kind: "tower",
    venue: [144], loc: ["Baku"], years: [2004, null],
    status: "trial",
    // The second version (2026-11-21) is built on the map's own plan of the wall (two unnamed strips, OpenStreetMap ways
    // 1502989778 and 1502989779): 236 m, eight towers, the leg that turns away south-east at turn 8's corner tower.
    // Where: the anchor the first version stood at – the user: leave it there, don't slide it again. Against this app's
    // track the corner tower stands 0.5 m behind the track's left edge (its radius cut from 2.4 to 2.2 m for that), the
    // straight wall 1.3 m and more. Both of the map's strips make way: the one at the anchor and (`also`) the one that
    // runs on west of it. `footprint`: a band 4 m either side of the wall's line – the model's box would take in a
    // triangle of the Old City behind the wall, and every unnamed house in it would go.
    // The street climbs – this app's ground rises 17 m from the wall's east end to its west end. The third version
    // (2026-11-21) is stepped to it: made on this app's ground heights along the wall (2025 race), its height 0 the ground
    // at the anchor, each stretch between towers level on top and a step up at each tower, every piece reaching 1.5 m
    // under the ground. (The second version was level and followed the ground vertex by vertex – `drape`.)
    replaces: { near: [40.3687928, 49.8366402], within: 3, also: { near: [40.36859, 49.8351446], within: 3 } },
    model: { file: "bak_old_city_wall_stepped.glb", anchor: [40.3687928, 49.8366402], heading: 359,
      footprint: [[40.3686614, 49.8371107], [40.3687894, 49.8369044], [40.368813, 49.8368062], [40.3688096, 49.8357426], [40.3687447, 49.8354463], [40.3686236, 49.8351219], [40.3685031, 49.8348326], [40.3684075, 49.834537], [40.3683378, 49.8342741], [40.3682663, 49.8343066], [40.368337, 49.8345727], [40.368435, 49.8348756], [40.3685564, 49.8351672], [40.3686744, 49.8354827], [40.3687341, 49.8357489], [40.3687374, 49.8368047], [40.3687269, 49.8368486], [40.3686027, 49.8370484]] },
    sources: [
      "src/data/models/bak_old_city_wall_stepped.glb – made for this app (third version, 2026-11-21: stepped up the hill with the street): 236 m of wall (1.3–1.7 m thick, 9.5 m high under its merlons) with eight round towers 12.5 m high (one 14 m), two square buttresses, courses of large stone, lit at night – its plan after OpenStreetMap's two outlines of the wall, a Wikimedia Commons photo of the 2026 race compared by eye, nothing copied; every height estimated (no published figures found); no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the wall's two strips (the model's plan and place)",
    ],
    checked: "2026-11-21: trial (plan and place from the map; heights estimated; the corner tower 0.5 m behind this app's track edge)",
    evidence: {
      confirmed: [],
      photo: ["round towers of large stone right beside the track, merlons on top (Wikimedia Commons, compared only)"],
      map: ["the wall's plan and its eight towers: the map's own outlines"],
      inferred: ["every height", "the corner tower's radius (2.2 m, cut to stand clear of the track)"],
    },
  },
  {
    id: "baku-government-house", name: "Baku – Government House (Hökumət Evi) on Neftchilar Avenue", kind: "tower",
    venue: [144], loc: ["Baku"], years: [2004, null],
    status: "trial",
    // on the map's own outline of it ('Hökumət Evi', recorded twice): both records make way
    replaces: { names: /^Hökumət Evi$/ },
    model: { file: "bak_government_house.glb", anchor: [40.373795, 49.852659], heading: 156.8 },
    sources: [
      "src/data/models/bak_government_house.glb – made for this app (2026-11-19): on its map outline – a forecourt open to the avenue between four corner towers (arched loggias, stepped crowns, pinnacles, small green domes), the wings and the main range behind (rusticated base, a two-storey arcade, rows of square and round windows) in cream stone lit at night – Wikimedia Commons photos compared by eye, nothing copied; every height estimated (the map says 10 storeys); no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building 'Hökumət Evi' (the model's plan and place)",
    ],
    checked: "2026-11-19: trial (plan and place from the map; every height estimated)",
    evidence: {
      confirmed: [],
      photo: ["the corner towers, the arcade, the forecourt (Wikimedia Commons, compared only)"],
      map: ["the plan and the place: the map's 'Hökumət Evi'"],
      inferred: ["every height (main range 38 m, towers to 54 m)", "the numbers of windows and arches"],
    },
  },
  {
    id: "baku-maiden-tower", name: "Baku – the Maiden Tower (Qız Qalası) in the old town", kind: "tower",
    venue: [144], loc: ["Baku"], years: [2004, null],
    status: "trial",
    replaces: { names: /^Qız Qalası$/ },
    model: { file: "bak_maiden_tower.glb", anchor: [40.366148, 49.837215], heading: 206 },
    sources: [
      "src/data/models/bak_maiden_tower.glb – made for this app (2026-11-19): a stone cylinder 29.5 m high and 16.5 m across (published figures) with its buttress to the east, bands of darker stone, narrow windows, a flat top with a glass rail, lit at night – the buttress after OpenStreetMap's outline, its height an estimate; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building 'Qız Qalası' (the model's place and the buttress's plan)",
    ],
    checked: "2026-11-19: trial (sizes published, place from the map; the buttress's height estimated)",
    evidence: {
      confirmed: ["29.5 m high, 16.5 m across (published)"],
      photo: [],
      map: ["the place and the buttress's plan: the map's 'Qız Qalası'"],
      inferred: ["the buttress's height (28.6 m)", "the stone bands and windows"],
    },
  },
  {
    id: "madring-puerta-sur", name: "Madring – IFEMA's Puerta Sur building between the two permanent pit blocks", kind: "paddock",
    venue: [153], loc: ["Madrid"], years: [2026, null],
    status: "trial",
    // the map's block "Centro de Convenciones Sur" (the same building) makes way; the place is the chat side's reading of
    // aerial imagery (the patio's middle) – not moved with the pit buildings
    replaces: { names: /^Centro de Convenciones Sur$/ },
    model: { file: "mad_puerta_sur.glb", anchor: [40.465774, -3.616706], heading: 350 },
    sources: [
      "src/data/models/mad_puerta_sur.glb – made for this app (2026-11-19): a glass square of 88 m round a patio 46 m across (aerial imagery, looked at only), an entrance canopy on the track side – its height (20 m) and its outer walls are estimates; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building 'Centro de Convenciones Sur' at this place",
    ],
    checked: "2026-11-19: trial (plan from aerial imagery; height and walls estimated)",
    evidence: {
      confirmed: [],
      photo: ["a square of 88 m with a round patio (aerial imagery, looked at only)"],
      map: ["the place: the map's 'Centro de Convenciones Sur'"],
      inferred: ["the height (20 m)", "the glass walls and the canopy"],
    },
  },
  {
    id: "madring-flag", name: "Madring – the flag by turn 3 (a 54 m mast)", kind: "tower",
    venue: [153], loc: ["Madrid"], years: [2026, null],
    status: "trial",
    // Where: the official text only says 'between turn 3 and where the pit lane joins the track, on the west side'. Put
    // in the empty wedge inside turn 3: 24 m from the track's inner edge, 26 m from the pit exit lane's path (measured
    // against this app's track, v0.65) – 8 m north of the chat side's guess.
    replaces: { names: /^\(no map record makes way\)$/ },   // (nothing: no map building carries that name)
    model: { file: "mad_flag.glb", anchor: [40.464585, -3.620386], heading: 350 },
    sources: [
      "src/data/models/mad_flag.glb – made for this app (2026-11-19): a white mast 54 m high with a cloth of 16.66 × 25 m in red, yellow and red (official sizes; no coat of arms), lit at night, a red beacon on top; no outside asset",
      "the place: an estimate inside turn 3 (the official text gives no coordinates)",
    ],
    checked: "2026-11-19: trial (sizes official; the place an estimate)",
    evidence: {
      confirmed: ["a 54 m mast, a flag of 16.66 × 25 m, lit at night (official release, 2026-06-16)"],
      photo: [],
      map: [],
      inferred: ["the exact place inside turn 3"],
    },
  },
  {
    id: "monaco-pool", name: "Monaco – the Stade Nautique Rainier III (the pool the swimming-pool chicane runs round)", kind: "paddock",
    venue: [22], loc: ["Monte Carlo", "Monaco"], years: [2004, null],
    status: "trial",
    // Where: the middle of the water as read off aerial imagery (± 8 m) – the map's diving tower ('Plongeoir') stands at the
    // model's own tower, which bears the place out. The deck is cut back on the track side: 3.3 m clear of the track's
    // edge, the water 7.3 m (measured against this app's track, v0.64).
    replaces: { near: [43.734607, 7.422036], within: 30 },
    model: { file: "mon_pool.glb", anchor: [43.734607, 7.422036], heading: 261 },
    sources: [
      "src/data/models/mon_pool.glb – made for this app (2026-11-19, second pass): the 50 × 21 m pool, its deck (cut back on the track side), sun-bed rows, a white building across the north end, the diving tower at the deep south end – aerial imagery compared by eye, nothing copied; the deck's size from the imagery, heights estimated; no outside asset, no logo or lettering",
      "the place: read by the chat-side session off Esri World Imagery (looked at only), ± 8 m; OpenStreetMap (© OpenStreetMap contributors, ODbL) – the 'Plongeoir' at the deep end",
    ],
    checked: "2026-11-19: trial (place ± 8 m from aerial imagery, confirmed by the map's diving tower; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["the pool, its deck and the white building (aerial imagery, looked at only)"],
      map: ["the diving tower's place (the map's 'Plongeoir')"],
      inferred: ["every height", "the deck's exact edge on the track side (cut to keep clear of the track)"],
    },
  },
  {
    id: "monaco-casino", name: "Monaco – the Casino de Monte-Carlo with the opera", kind: "tower",
    venue: [22], loc: ["Monte Carlo", "Monaco"], years: [2004, null],
    status: "trial",
    // Where: on the map's two unnamed blocks that make up the casino and the opera – together 163 × 60 m, their long
    // sides at bearing 37° (the square side faces 307°). Both blocks make way. The corner towards the square at the
    // south-west end is cut off in the model: the track passes there, 2.3 m from the wall (measured, v0.64).
    replaces: { near: [43.739358, 7.428595], within: 8 },
    model: { file: "mon_casino.glb", anchor: [43.739358, 7.428595], heading: 307 },
    sources: [
      "src/data/models/mon_casino.glb – made for this app (2026-11-19, second pass): one block 163 × 46 m – the entrance front with its two square towers, clock and iron-and-glass canopy on the square side, tall windows and pilasters, four verdigris hipped roofs, a sea front with two smaller towers – from Wikimedia Commons photos and aerial imagery compared by eye, nothing copied; every height, the window spacing and the sea front's towers are estimates; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the two blocks' outlines at this place (the model's place, direction and length)",
    ],
    checked: "2026-11-19: trial (place, direction and length from the map's outlines; where the entrance is along the front and every height estimated)",
    evidence: {
      confirmed: [],
      photo: ["the entrance front, towers, canopy, roofs (Wikimedia Commons, compared only)"],
      map: ["the place, the direction and the size: two blocks, together 163 × 60 m"],
      inferred: ["every height", "the entrance's place along the square front", "the sea front's towers"],
    },
  },
  {
    id: "monaco-hotel-de-paris", name: "Monaco – the Hôtel de Paris on the casino square", kind: "tower",
    venue: [22], loc: ["Monte Carlo", "Monaco"], years: [2004, null],
    status: "trial",
    // Where: on the map's block of the hotel (111 × 75 m, unnamed), built to that outline: the front range on the square
    // (facing 36°), its front stepping back in three steps towards the south-east, the wings round the courtyard, the big
    // round end (the Rotonde). The whole stands 4 m behind the mapped front, because this app's track edge runs obliquely
    // within 1.2 m of it: so the front range is 2.5 m, the three steps 3.0–3.5 m and the round end 8.4 m from the track's
    // edge (measured, v0.65). The map's block makes way (it lies under the model).
    replaces: { names: /^\(no map record makes way\)$/ },   // (by name nothing – the block under the model's footprint goes with it)
    model: { file: "mon_hotel_paris.glb", anchor: [43.739129, 7.427126], heading: 36 },
    sources: [
      "src/data/models/mon_hotel_paris.glb – made for this app (2026-11-19, third pass: the whole block): the front range on the square (four storeys of windows over a tall ground floor, iron balconies, a dark slate roof with dormers, a short white awning), its three stepped bays to the south-east, the band and the two wings behind it round an open courtyard, the round end (the Rotonde) – its plan after OpenStreetMap's outline, Wikimedia Commons photos and aerial imagery compared by eye, nothing copied; every height behind the front estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the hotel's outline (the model's plan, place and direction)",
    ],
    checked: "2026-11-19: trial (plan, place and direction from the map's outline, set 4 m back from its front; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["the front on the square: balconies, slate roof; the round end (Wikimedia Commons and aerial imagery, compared only)"],
      map: ["the plan: the block's outline with its courtyard", "the direction of the front"],
      inferred: ["every height", "the windows' arrangement", "the 4 m it stands back from the mapped front"],
    },
  },
  {
    id: "montreal-casino", name: "Montréal – the Casino de Montréal, its main pavilion", kind: "tower",
    venue: [23], loc: ["Montréal", "Montreal"], years: [2004, null],
    status: "trial",
    // Where: the middle of the round main pavilion (the former French pavilion) as read off aerial imagery – the map's
    // building there makes way
    replaces: { near: [45.505538, -73.525898], within: 3 },
    model: { file: "mtl_casino.glb", anchor: [45.505538, -73.525898], heading: 0 },
    sources: [
      "src/data/models/mtl_casino.glb – made for this app (2026-11-19): the main pavilion only – a bowl widening upwards (40 to 72 m across, 30 m high), forty white fins, a crown and a mast – from one Wikimedia Commons photo compared by eye, nothing copied; its sizes are estimates (the roof ring is about 78 m across in aerial imagery); no outside asset, no logo or lettering",
      "the place: read by the chat-side session off Esri World Imagery (looked at only)",
    ],
    checked: "2026-11-19: trial (place from aerial imagery; shape from one photo, sizes estimated)",
    evidence: {
      confirmed: [],
      photo: ["the bowl shape and its white fins (Wikimedia Commons, compared only)"],
      map: ["the place (aerial imagery)"],
      inferred: ["every size (72 m across, 30 m high)"],
    },
  },
  {
    id: "barcelona-rooftop", name: "Circuit de Barcelona-Catalunya – the Circuit Rooftop (2024)", kind: "tower",
    venue: [15], loc: ["Barcelona"], years: [2024, null],
    status: "trial",
    // Where: read off aerial imagery (its red frame, 75 × 14 m) – a bridge building over the track between the stadium
    // section and the paddock; the track passes under it between its piers
    replaces: { names: /^VIP Rooftop$/ },   // (the map's own block of it, drawn across the track)
    model: { file: "cat_rooftop.glb", anchor: [41.57226, 2.260705], heading: 239 },
    sources: [
      "src/data/models/cat_rooftop.glb – made for this app (2026-11-19): a red steel truss bridge 75 × 14 m with a glazed hall in it (floor 8 m up), a terrace under a white canopy on top, a pier at the north end and a 30 m tower at the south end – from the published facts (circuitcat.com: opened June 2024, 600 t of steel, 900 m², a 30 m South Tower) and its plan in aerial imagery; its side view is an estimate (no photo from the side found); no outside asset, no logo or lettering",
      "the place: read by the chat-side session off Esri World Imagery (looked at only)",
    ],
    checked: "2026-11-19: trial (place and plan from aerial imagery; the side view estimated)",
    evidence: {
      confirmed: ["opened June 2024, a 30 m South Tower, 900 m² (circuitcat.com)"],
      photo: [],
      map: ["its plan: 75 × 14 m, the red frame (aerial imagery)"],
      inferred: ["its whole side view: the truss, the hall, the canopy"],
    },
  },
  {
    id: "montreal-biosphere", name: "Montréal – the Biosphère on Île Sainte-Hélène", kind: "tower",
    venue: [23], loc: ["Montréal", "Montreal"], years: [2004, null],
    status: "trial",
    // the map's building "Biosphère" (76 × 76 m) – its record at this point makes way for the sphere
    replaces: { near: [45.514093, -73.531427], within: 5 },
    model: { file: "mtl_biosphere.glb", anchor: [45.514093, -73.531427], heading: 0 },
    sources: [
      "src/data/models/mtl_biosphere.glb – made for this app (2026-11-19): a faceted sphere 76 m across and 62 m high (published figures) – the real one is an open lattice, here an opaque shell; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building 'Biosphère' at its position",
    ],
    checked: "2026-11-19: trial (place from the map, size published; drawn as an opaque shell)",
    evidence: {
      confirmed: ["76 m across, 62 m high (published)"],
      photo: [],
      map: ["the place: the map's 'Biosphère' building"],
      inferred: ["an opaque shell instead of the open lattice"],
    },
  },
  {
    id: "miami-paddock-club-extension", name: "Miami International Autodrome – the Paddock Club extension towards turn 1 (2027)", kind: "paddock",
    venue: [151], loc: ["Miami", "Miami Gardens"], years: [2027, null],
    status: "trial",
    // Where: at the Paddock Club's turn-1 end on the garage front line (the club's roof strip in aerial imagery ± 4 m) –
    // announced for the 2027 race; its place, length and width are estimates (the published floor area over three floors)
    replaces: { near: [25.958632, -80.23696], within: 3 },
    model: { file: "mia_pit_ext.glb", anchor: [25.958632, -80.23696], heading: 210.9 },
    sources: [
      "src/data/models/mia_pit_ext.glb – made for this app (2026-11-19): a white building 107 m long with a round end towards turn 1, a ground-floor terrace, two glazed floors behind deep curved balconies, a roof terrace under an oval roof slab – from hok.com's project page ('115,000-sq.-ft. expansion overlooking Turn 1, opening for the 2027 race') and its two renderings compared by eye, nothing copied; length, width and every height estimated; no outside asset, no logo or lettering",
      "the place: the Paddock Club's turn-1 end read by the chat-side session off Esri World Imagery (looked at only), ± 4 m",
    ],
    checked: "2026-11-19: trial (announced building; place and size estimated – confidence low)",
    evidence: {
      confirmed: ["an extension of the Paddock Club overlooking turn 1, opening for the 2027 race, 115,000 sq ft (hok.com)"],
      photo: ["a white building, three tiers of deep balconies, a round end, an oval roof (the architect's renderings, looked at only)"],
      map: ["the club's end it joins (aerial imagery)"],
      inferred: ["its length (107 m) and width (36 m)", "every height", "what becomes of the footbridge that lands there today"],
    },
  },
  {
    id: "jeddah-team-building", name: "Jeddah Corniche Circuit – the team building across the paddock street", kind: "paddock",
    venue: [149], loc: ["Jeddah"], years: [2021, null],
    status: "trial",
    // Where: by the pit building as this app builds it (its upper storeys' origin at 21.631716, 39.104456, its paddock
    // side facing 250.9°): the middle 70 m behind the garage fronts and 16 m towards turn 1 along the building, turned
    // half round – its box blocks to the street and the pit building, its balconies to the sea (aerial imagery ± 5 m;
    // the mirrored arrangement read off one rendering)
    replaces: { near: [21.631693, 39.103912], within: 3 },
    model: { file: "jed_team.glb", anchor: [21.631693, 39.103912], heading: 70.9 },
    sources: [
      "src/data/models/jed_team.glb – made for this app (2026-11-19): a 217 × 27 m building like the pit building – three storeys, a glazed ground floor without garages, five pergolas on the roof terrace, six cream box blocks – from the promoter's 2021 renderings (formula1.com, looked at only) and aerial imagery compared by eye, nothing copied; every height estimated; no outside asset, no logo or lettering",
      "the place: worked out from the chat-side session's reading of aerial imagery (70 m behind the pit building's garage fronts, 16 m towards turn 1, ± 5 m) and this app's own pit building",
    ],
    checked: "2026-11-19: trial (place ± 5 m from aerial imagery; that it mirrors the pit building is read off one rendering; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["a second long building behind the pit building, cream blocks, green squares on its roof (aerial imagery and the 2021 renderings, looked at only)"],
      map: [],
      inferred: ["its place to ± 5 m", "that it is the pit building's mirror image", "every height"],
    },
  },
  {
    id: "suzuka-wheel", name: "Suzuka Circuit – the amusement park's Ferris wheel by the final corner", kind: "tower",
    venue: [46], loc: ["Suzuka"], years: [2018, null],
    status: "trial",
    // Where: the white lattice wheel seen in aerial imagery (± 15 m – a tall structure leans in the picture), about 85 m
    // behind the main stand's final-corner end. It shows there as a strip running north-west – south-east (about 148°):
    // the wheel's plane lies almost along the main straight, so its circle is seen from across the track and its edge
    // along the straight (heading: the axle, 148 − 90). The map's outline tagged attraction = big_wheel (also
    // grandstand = yes, name "S", 40 m to the west) is the S stand – the tag sits on the wrong outline.
    replaces: { near: [34.846, 136.53889], within: 3 },
    model: { file: "suz_wheel.glb", anchor: [34.846, 136.53889], heading: 58 },
    sources: [
      "src/data/models/suz_wheel.glb – made for this app (2026-11-19, first pass): a 50 m wheel, its axle 29 m up, 32 gondolas (their colours not checked), a rim lit at night – sizes estimated (the 50 m agree with the strip seen from above); no outside asset, no logo or lettering",
      "the place and the way it faces: read by the chat-side session off Esri World Imagery (about 0.5 m per pixel, looked at only) – one blurred picture, confidence medium at best",
    ],
    checked: "2026-11-19: trial (place ± 15 m and facing from one aerial picture; size estimated)",
    evidence: {
      confirmed: [],
      photo: ["the white lattice wheel's place and its strip-like footprint (aerial imagery, looked at only)"],
      map: [],
      inferred: ["its size (50 m across)", "the gondolas' colours"],
    },
  },
  {
    id: "shanghai-wing-east", name: "Shanghai International Circuit – the east wing over the main straight (the press centre, turn 16 end)", kind: "tower",
    venue: [49], loc: ["Shanghai"], years: [2004, null],
    status: "trial",
    // (the wing's own origin is on the grandstand's front line; what makes way is a map building where its round tower stands)
    replaces: { near: [31.338023, 121.22241], within: 14 },
    model: { file: "sha_wing.glb", anchor: [31.337537, 121.222531], heading: 347.9 },
    sources: [
      "src/data/models/sha_wing.glb – made for this app (2026-11-19, first pass): a 140 × 38 m lens-shaped wing across the straight, its axis 38.4 m up (published), a round glass tower of eight storeys under it on the pit side, two red drums behind the grandstand – from the published figures (docs/research/pitbuildings.md) and Wikimedia Commons photos and a 2018 satellite picture compared by eye, nothing copied; the wing's thickness, the tower's radius and storeys are estimates; no logo or lettering",
      "the place: worked out by the chat-side session from this app's traced outline of Grandstand A (20 m beyond the stand's end), ± a few metres",
    ],
    checked: "2026-11-19: trial (place from the grandstand's outline; one height published, the rest estimated)",
    evidence: {
      confirmed: ["the wing's axis 38.4 m up; a nine-storey tower at each end of the main grandstand (published figures)"],
      photo: ["the lens shape seen from the side, the round glass tower, the glazed band, the red drums (Wikimedia Commons, compared only)"],
      map: [],
      inferred: ["the wing's thickness (13.3 m at its middle)", "the tower's radius and storey height", "two red drums (one is seen in the photo)"],
    },
  },
  {
    id: "shanghai-wing-west", name: "Shanghai International Circuit – the west wing over the main straight (the sky restaurant, turn 1 end)", kind: "tower",
    venue: [49], loc: ["Shanghai"], years: [2004, null],
    status: "trial",
    // (the wing's own origin is on the grandstand's front line; what makes way is a map building where its round tower stands)
    replaces: { near: [31.337325, 121.218636], within: 14 },
    model: { file: "sha_wing.glb", anchor: [31.336839, 121.218758], heading: 347.9 },
    sources: [
      "src/data/models/sha_wing.glb – made for this app (2026-11-19, first pass): a 140 × 38 m lens-shaped wing across the straight, its axis 38.4 m up (published), a round glass tower of eight storeys under it on the pit side, two red drums behind the grandstand – from the published figures (docs/research/pitbuildings.md) and Wikimedia Commons photos and a 2018 satellite picture compared by eye, nothing copied; the wing's thickness, the tower's radius and storeys are estimates; no logo or lettering",
      "the place: worked out by the chat-side session from this app's traced outline of Grandstand A (20 m beyond the stand's end), ± a few metres",
    ],
    checked: "2026-11-19: trial (place from the grandstand's outline; one height published, the rest estimated)",
    evidence: {
      confirmed: ["the wing's axis 38.4 m up; a nine-storey tower at each end of the main grandstand (published figures)"],
      photo: ["the lens shape seen from the side, the round glass tower, the glazed band, the red drums (Wikimedia Commons, compared only)"],
      map: [],
      inferred: ["the wing's thickness (13.3 m at its middle)", "the tower's radius and storey height", "two red drums (one is seen in the photo)"],
    },
  },
  // The canopy rows over Shanghai's Grandstands H and K: thirteen round white membrane canopies in a row over each (26 in
  // all – the published number), one model for a whole row at the row's middle; the stands under them are built without
  // a roof of their own (grandstands.json)
  ...[["h", "Grandstand H", [31.337114, 121.22731], 236.0], ["k", "Grandstand K", [31.336487, 121.226256], 234.3]].map(([key, over, at, heading]) => ({
    id: `shanghai-canopies-${key}`, name: `Shanghai International Circuit – the canopy row over ${over}`, kind: "roof",
    venue: [49], loc: ["Shanghai"], years: [2004, null],
    status: "trial",
    replaces: { near: at, within: 1 },   // (nothing: the stand under it is a grandstand, never taken away)
    model: { file: "sha_lotus_row.glb", anchor: at, heading },
    sources: [
      "src/data/models/sha_lotus_row.glb – made for this app (2026-11-19): a row of thirteen round membrane canopies 317 m long, each about 28 m across on one column, every other one 1.6 m higher – the number (26 over the two stands, published) and the diameter from aerial imagery (looked at only); the heights and the shallow funnel shape are estimates; no outside asset, no logo or lettering",
      "the rows' places: read by the chat-side session off Esri World Imagery (looked at only), ± 3 m – on this app's H and K map outlines",
    ],
    checked: "2026-11-19: trial (places ± 3 m from aerial imagery; number and diameter known, heights and shape estimated)",
    evidence: {
      confirmed: ["26 membrane canopies over the two stands (published)"],
      photo: ["thirteen round white canopies in a row over each stand, about 28 m across (aerial imagery, looked at only)"],
      map: ["the rows' places on the H and K outlines"],
      inferred: ["the height (edges 21.9 / 23.5 m)", "the funnel shape, eight ribs"],
    },
  })),
  // The team pavilions on the lake behind Shanghai's pit building: 26 of them (published), each a 15 m room under a low
  // hipped roof on posts in the water – the same model at each centre read off a 2018 satellite picture (± 5 m); the real
  // ones are each turned a little, here all face the pit building
  ...[[31.339179, 121.220486], [31.339162, 121.220944], [31.339124, 121.221319], [31.338894, 121.219995], [31.338856, 121.220315], [31.33886, 121.220922], [31.338802, 121.221243], [31.33881, 121.221562], [31.338674, 121.219565], [31.338725, 121.220628], [31.338525, 121.219867], [31.338576, 121.2201], [31.33856, 121.221431], [31.338556, 121.221697], [31.338361, 121.219074], [31.338377, 121.219371], [31.338279, 121.220332], [31.338379, 121.220723], [31.338357, 121.220979], [31.338463, 121.221211], [31.338204, 121.219802], [31.338164, 121.22009], [31.338022, 121.21903], [31.338037, 121.219296], [31.338106, 121.219571], [31.337898, 121.218799]].map((at, k) => ({
    id: `shanghai-pavilion-${k + 1}`, name: `Shanghai International Circuit – team pavilion ${k + 1} of 26`, kind: "paddock",
    venue: [49], loc: ["Shanghai"], years: [2004, null],
    status: "trial",
    replaces: { near: at, within: 9 },
    model: { file: "sha_pavilion.glb", anchor: at, heading: 347.9 },
    sources: [
      "src/data/models/sha_pavilion.glb – made for this app (2026-11-19, first pass): a 15 m square room under a low hipped roof, red corner posts, on posts in the water – from the published count (26 team pavilions on the lake) and Wikimedia Commons pictures compared by eye, nothing copied; every dimension an estimate; no logo or lettering",
      "the 26 centres: read by the chat-side session off the Wikimedia Commons SkySat picture of 2018-04-07 (about 1 m per pixel, looked at only), ± 5 m",
    ],
    checked: "2026-11-19: trial (places from a satellite picture; sizes estimated; one heading for all)",
    evidence: {
      confirmed: ["26 team pavilions on the lake (published)"],
      photo: ["white roofs on the lake, the red posts (Wikimedia Commons, compared only)"],
      map: ["the places (a satellite picture, ± 5 m)"],
      inferred: ["the size (15 m square, 8.2 m to the top)", "the heading"],
    },
  })),
  {
    id: "hungaroring-paddock-2025", name: "Hungaroring – paddock building (2025)", kind: "pit-building",
    venue: [4], loc: ["Budapest"], years: [2025, null],
    status: "trial",
    // the map's record of it: OSM's unnamed outline along the pit lane (311.5 × 18.3 m; no height – guessed), at
    // this point; the new main grandstand across the track is a separate record (kept).
    // Why 311.5 m against the published "more than 340 m" (checked 2026-10-14 in the OSM history of way 123905481): the
    // outline is the old pit building's – its nodes were last moved in 2014–2017; it was tagged demolished in Nov 2024 and
    // re-tagged a building in July 2025 without being redrawn. The new building's own footprint isn't mapped, and which end
    // it grew at isn't published either, so the old outline is used as it is (not stretched to 340 m).
    replaces: { near: [47.57949, 19.24803], within: 10 },
    builder: "pitBuilding",
    params: {
      // confirmed (DVM Group): a five-storey paddock building, more than 340 m long, 25,000 m², pit boxes and
      // technical garages; handed over June 2025 (in use from the 2025 Hungarian GP, 1–3 August 2025).
      // seen in the builder's photos (Hungaroring Media, © DVM – compared only): garages on the ground floor with
      // numbered doors, a glazed floor over them under a continuous white cantilevered band, a glazed upper floor set
      // back, a white flat roof (solar panels, red rooftop boxes).
      // estimated (photos): ~19 m to the roof (five storeys: ~5.5 m garages + ~3.4 m floors), the band's depth, the
      // garages' pitch (~10 m) – the number of garages isn't published
      height: 19, garagePitch: 10,
      balconies: [{ y: 5.6, depth: 3.2 }, { y: 12.4, depth: 1.4 }],
      plate: 0.9, overhang: { pit: 2.5, paddock: 1.2, end: 1.5 },
      facade: { pit: "pitGlass", paddock: "paddockPanels" }, roofTop: "#dfe2e4", fascia: "fasciaWhite",
    },
    // the storeys over the garages as a model of their own (made for this app from the published figures and the
    // builder's photos compared by eye – f1kr-work/carpilot/venue, 2026-11-12; nothing copied): 345 × 26 m, the real
    // building's published length, on the garages this entry's builder lays along the map's (older, 311.5 m) outline –
    // the model's ends and back reach past them over plain ground-floor walls. garageTop: the height in the model of
    // the first slab's underside; front: its garage front, metres from the origin towards the track.
    // (v0.57: the model's second version has the closed ground-floor walls – doors, windows – where the built garages end:
    // its ends, 17.3 m each, and the strip behind them; no fill walls of the app's own any more)
    upper: { file: "hun_pit_upper_v2.glb", garageTop: 5.0, front: 13, length: 345, depth: 26, fill: false },
    sources: [
      "https://www.dvmgroup.com/en/references/projects/hungaroring – 'Hungaroring Renewal (Paddock and Main Grandstand)': paddock 25,000 m², more than 340 m, five storeys, pit boxes and technical garages; handed over June 2025; DVM Group Kft. and S.A.M.O. Építésziroda Kft.",
      "Photos on that page ('Photos: Hungaroring Media', © 2026 DVM, all rights reserved) – compared only, nothing shipped",
      "src/data/models/hun_pit_upper_v2.glb – the upper storeys and the ground floor's closed ends, made for this app (2026-11-12 / 13) from the figures above and those photos compared by eye: no outside asset, no logo or lettering",
    ],
    checked: "2026-10-14: trial (length, floors and use published; height, band depth and garage pitch estimated from photos); 2026-11-13: the upper storeys from the model file (v0.56)",
    evidence: {
      confirmed: ["five storeys, more than 340 m, 25,000 m², pit boxes and technical garages; handed over June 2025 (DVM Group)"],
      photo: ["~19 m to the roof; the cantilevered white band over the garages; the set-back upper floor; the garages' pitch ~10 m (estimates)"],
      map: ["the footprint: OSM's outline along the pit lane (311.5 × 18.3 m; its height not tagged)"],
      inferred: [],
    },
  },
  {
    id: "lusail-pit-building", name: "Lusail International Circuit – pit building (2023)", kind: "pit-building",
    venue: [150], loc: ["Lusail"], years: [2023, null],
    status: "trial",
    // the map's record of it: the unnamed building along the pit lane (404.5 m – the published 402 m), at this point
    replaces: { near: [25.48872, 51.45058], within: 15 },
    builder: "pitBuilding",
    params: {
      // confirmed (Tilke; Guinness World Records): 402 m along the pit lane – the longest pit building –, fifty team
      // garages on the ground floor, the race control tower at its southern end, the Paddock Club at its northern end;
      // rebuilt 2022–23 for the 2023 Qatar GP. seen in Tilke's photos (compared only, no licence stated): light stone
      // cladding, white ceiling edges over the ground and first floors as horizontal bands, glass balustrades.
      // estimated (photos): ~15 m to the roof (ground floor and two upper levels), the bands' depth
      garages: 50, height: 15,
      // (v0.60: the map's outline has a 14 m wide wing reaching 62 m back from the body's middle into the paddock – the
      // team villas stand there, a model each (lusail-villas-*): the building no deeper than its body, 27.8 … 32.8 m)
      maxDepth: 33,
      balconies: [{ y: 6.0, depth: 2.4, rail: true }, { y: 10.6, depth: 1.6, rail: true }],
      plate: 0.8, overhang: { pit: 1.6, paddock: 1.6, end: 1 },
      facade: { pit: "pitGlass", paddock: "yasPaddock" }, roofTop: "#d9d2c4", fascia: "fasciaWhite",
    },
    // (v0.59: the storeys over the garages as a model of their own – 402 × 27.6 m, the race control tower at its southern
    // end and the Paddock Club's terrace at its northern one down to the ground: no fill walls)
    upper: { file: "lus_pit_upper.glb", garageTop: 5.2, front: 13.8, length: 402, depth: 27.6, fill: false },
    sources: [
      "src/data/models/lus_pit_upper.glb – the storeys over the garages, made for this app (2026-11-13) from the figures below and Tilke's published text and photos compared by eye: no outside asset, no logo or lettering",
      "https://tilke.de/portfolio/lusail-race-track-qatar/ – pit building 402 m (Guinness World Record), fifty team garages on the ground floor, race control tower at the southern end, Paddock Club at the northern end; white ceiling edges as horizontal bands; 2022–2023",
      "https://marhaba.qa/lusail-international-circuit-sets-new-guinness-world-records-for-longest-motorsport-pitlane-building/ – 402.1 m",
      "Photos on Tilke's page – compared only (no licence stated), nothing shipped",
    ],
    checked: "2026-10-14: trial (length and garages published; height and bands estimated from photos)",
    evidence: {
      confirmed: ["402 m long, fifty garages on the ground floor, race control tower at the south end (Tilke; Guinness)"],
      photo: ["~15 m to the roof; white bands over the ground and first floors; stone cladding (estimates)"],
      map: ["the footprint: the map's unnamed building along the pit lane (404.5 m)"],
      inferred: [],
    },
  },
  // The team villas behind Lusail's pit building: sixteen in four groups of four (Tilke), the map's four unnamed buildings
  // of about 71 × 25 m 14–18 m behind the pit building – the same model at each, its round fronts to the paddock street
  // and the pit building (heading: the pit building's axis, 150.9°, turned to face it)
  ...[[25.489684, 51.450264], [25.489069, 51.45064], [25.488325, 51.451118], [25.487689, 51.451501]].map((at, k) => ({
    id: `lusail-villas-${k + 1}`, name: `Lusail International Circuit – team villas, group ${k + 1} of 4`, kind: "paddock",
    venue: [150], loc: ["Lusail"], years: [2023, null],
    status: "trial",
    replaces: { near: at, within: 5 },
    model: { file: "lus_villas.glb", anchor: at, heading: 240.9 },
    sources: [
      "src/data/models/lus_villas.glb – made for this app (2026-11-17): four villas with round fronts and a plain screen over the ground floor, two tree-shaped canopies in front, from Tilke's published text and photos compared by eye; no outside asset, no logo or lettering",
      "https://tilke.de/portfolio/lusail-race-track-qatar/ – sixteen team hospitality villas in four groups, round fronts, LED screens, tree-shaped metal canopies",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the four unnamed buildings behind the pit building",
    ],
    checked: "2026-11-17: trial (places from the map; heights and the fronts' depth estimated)",
    evidence: {
      confirmed: ["sixteen villas in four groups (Tilke)"],
      photo: ["round fronts, screens, tree-shaped canopies (Tilke's photos, compared only)"],
      map: ["the four buildings' places and sizes"],
      inferred: ["the height (9.5 m)"],
    },
  })),
  {
    id: "silverstone-wing", name: "Silverstone Wing", kind: "pit-building",
    venue: [2], loc: ["Silverstone"], years: [2011, null],
    status: "permanent",
    // the map's records of the building: Overture's 21 building parts named so (from OSM), with their heights
    replaces: { names: /^Silverstone Wing$/i },
    builder: "pitBuilding",
    params: {
      garages: 41,                    // pit garages along the pit lane (BRDC, Motor Sport)
      // the "blade" at the Club end: a 16.5 m fin jutting out at 40°, its tip 30 m above the ground, from four
      // 2.18 m deep trusses (New Steel Construction, 2011)
      blade: { length: 16.5, angle: 40, tip: 30, depth: 2.18 },
      plate: 1.6, overhang: { pit: 3, paddock: 2, end: 2 },
      facade: { pit: "pitGlass", paddock: "paddockPanels" },
      roofTop: "#565b61", fascia: "fasciaRedWhite",
      // the pit wall at the track's edge (data); a raised walkway behind it with a railing to the pit lane and the
      // catch fence over the wall (photo 2011, geograph 2542970); the walkway ~8 m wide (the mapped footway band,
      // 26.6–36 m out from the Wing's axis). Heights estimated from the photo.
      pitWall: { height: 1.1, thick: 0.5, fence: 3.0, walk: 8, deck: 1.0 },
      // (with the setting "정밀 시설 모델" on, everything above the garages is the model – `upper` below; the blade, the
      // roofline and the facades here are what stands with it off, or when the file cannot be read)
      // the paddock at the 2026 British GP (photos 3 July 2026): black awnings along the garages' back, two-storey
      // hospitality units across the paddock street. Their sizes and spacing are estimates; which team's is where isn't
      // known, so they're neutral.
      paddock: { years: [2026, 2026], margin: 6, street: 20, awning: { d: 4, h: 3.6 }, unit: { w: 18, d: 14, h: 8.5, gap: 4 },
        basis: { kind: "photo estimate", seen: "2026-07-03", event: "British Grand Prix 2026", licence: "CC BY-SA 4.0",
          sources: ["Flickr 55383877828", "Flickr 55382810457", "Flickr 55382810427"],
          uncertain: "the units' size, spacing and count are read off photos (±30 %); which team's unit is where isn't known (drawn neutral); no team's vehicles, motorhomes, equipment or logos are reproduced" } },
    },
    // The storeys over the garages as a model (a trial on a verified entry – `trial`): the white terrace band over the pit
    // lane, the hall floor behind glass leaning out to the eaves, the roof in four planes, the five cores, the mast, and at
    // the Club end the blade, the leaning fin and the podium terrace. Made with its +Z to the pit lane (`turned`). The
    // map's outline ends, on the pit lane, at the terrace's and the eaves' edge; the builder puts its garage fronts on
    // that edge, so the model's terrace edge (z +15.0) stands on the built front line (`front`) – the doors it was made
    // with are 2.5 m behind it and are not used: the garages are the builder's, after the FIA drawing. As built (2026
    // race): its origin 0.6 m towards Club and 0.2 m towards the track from the place it was made for, its long axis 0.4°
    // off that place's – the map outline's edge as this app reads it: about a metre at either end. The terrace edge is
    // 20 m from the track's edge at the middle of the building, 14 m at the Abbey end and 28 m at the blade (the track
    // runs 2.5° off the Wing); the feed's pit-lane line lies 0.9 m before it – the cars are drawn in the lane, as before.
    // `flat`: the map has this building as 21 parts with their heights – under the model each stops at the garages' top,
    // and the builder's own blade is left out. `fill: false`: the model's ends stand over the built ground floor.
    // `alongFronts`: the builder's own axis – through all 21 parts, the blade's among them – lies off the outline's long
    // edge; the model stands along the garages' fronts instead. `maxDepth`: the garage level ends at the model's paddock
    // face (the map's outline is 1.1 m deeper: a ledge at the garages' height ran along the back).
    upper: { file: "sil_wing_upper.glb", garageTop: 4.7, front: 15.0, length: 375.9, depth: 25, maxDepth: 27.5, turned: true, flat: true, fill: false, trial: true, alongFronts: true },
    sources: [
      "src/data/models/sil_wing_upper.glb – made for this app (2026-11-24): the Wing above the garage level – the white terrace band over the pit lane, a glass floor, the tall hall floor behind glass that leans out to the eaves, a dark roof in four planes with thick white fascias and a red line under the eaves, solar panels, the five cores, the lattice mast with a blank screen, and at the Club end the blade (30 m at its tip), the dark body under it with the glass box of race control, the leaning dark fin and the podium terrace – its plan after OpenStreetMap's outline and its parts with heights, aerial imagery, three Wikimedia Commons photographs compared by eye, nothing copied; published: 390 m long, the blade's tip 30 m, 41 garages, four blocks between the cores; the roof's planes, the door line and nearly every height estimated; no outside asset, no logo or lettering",
      "New Steel Construction, 'Wing heralds new era for famous circuit' (2011): 390 m long; blade 16.5 m at 40°, tip 30 m; 41 garages",
      "Motor Sport magazine, August 2011, 'A Wing-win situation': 390 m long, 30 m high",
      "WikiArquitectura, Silverstone Wing: garages on the ground floor, hospitality and media on the two floors above, glass facade",
      "Photos (Wikimedia Commons): Ian S, geograph 4590068 (CC BY-SA 2.0); Supermac1961 (CC BY 2.0); 'Endurance Legends in front of the Wing' (CC BY 2.0)",
      "Pit wall: 'View of the new pits at Silverstone from the pit wall' (geograph 2542970, CC BY-SA 2.0, 2011)",
      "Paddock 2026: 'F1 Paddock at British Grand Prix 2026 Silverstone' (Flickr 55383877828, 55382810457, 55382810427 via Wikimedia Commons, CC BY-SA 4.0, 3 July 2026)",
    ],
    // compared with the real building: the footprint and heights are the map's (21 parts, 377 × 29 m against a
    // published 390 m); the blade's 30 m tip, 40° and 16.5 m from the published figures; the roofline (blade, a low
    // stretch, the peak about 40 % along, the long low end) and the facades match photos 1–3 from the same viewpoints;
    // the map's parts drew it as blocks of different heights with office windows and a black wedge
    checked: "2026-10-08: permanent (the builder's building); 2026-11-26: the storeys over the garages from the model file – a trial (the roof's planes and nearly every height estimated)",
    evidence: {
      confirmed: ["390 m long, 30 m high; the blade 16.5 m at 40°, its tip 30 m; 41 garages (New Steel Construction 2011, Motor Sport 2011)"],
      photo: ["the roofline and facades (photos 1–3)", "the pit wall's and walkway's heights (2011 photo)", "the 2026 paddock: awnings and hospitality units – sizes, spacing and count (3 July 2026 photos)"],
      map: ["the footprint and the parts' heights (the map's 21 'Silverstone Wing' parts)", "the walkway's width (the mapped footway band)"],
      inferred: ["the pit wall's line, from the track's measured edge in the session's position data", "the model's roof planes, its door line and nearly every height"],
    },
  },
  {
    id: "silverstone-hotel", name: "Silverstone – the Hilton Garden Inn across the Hamilton Straight from the Wing", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2022, null],
    status: "trial",
    // On the map's outline (122 × 20 m), its long side to the track; the stand before it (Hamilton Straight B) and the sky
    // bridge are entries of their own. Its track face stands 30 m from the track's edge (2026 race).
    // `level: "mid"`: the elevation data has 1.5 m of fall along its 122 m – a terrace at the middle height is laid first.
    replaces: { near: [52.069527, -1.022819], within: 3 },
    model: { file: "sil_hotel.glb", anchor: [52.069527, -1.022819], heading: 129.0, level: "mid",
      footprint: [[52.0691558, -1.0234951], [52.0700114, -1.0223699], [52.0698982, -1.0221429], [52.0690426, -1.0232681]] },
    sources: [
      "src/data/models/sil_hotel.glb – made for this app (2026-11-24): a glazed ground floor on white V columns on the entrance side, a charcoal band, three floors of rooms with balconies to the track, a dark stair core, a plant screen and the roof bar under white sails at the Club end – its plan after OpenStreetMap's outline (122 × 20 m), photographs compared by eye, nothing copied; published: 197 rooms on five storeys; the track face (balconies) is assumed – few photographs show it; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-26: trial (plan and place from the map; the entrance side from photographs, the track face assumed; heights estimated)",
    evidence: {
      confirmed: ["197 rooms on five storeys (Hilton)"],
      photo: ["the entrance side: white V columns, sand-coloured panels, a dark stair core (compared only)"],
      map: ["the plan and the place: OpenStreetMap's outline"],
      inferred: ["the track face (balconies)", "the heights (roof 18.1 m, sails 22.3 m)", "open since 2022, with the sky bridge"],
    },
  },
  {
    id: "silverstone-skybridge", name: "Silverstone – the sky bridge from the hotel over the Hamilton Straight to the Wing (2022)", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2022, null],
    status: "trial",
    // From the hotel's track face 69.6 m across the track and the pit lane to the Wing's eaves, its deck 10 m up; its V pier
    // stands in the grass strip between the track and the pit lane. As placed (2026 race) the pier stands 6.1 m beyond
    // the track's pit-side edge – on this app's walkway behind the pit wall, before the Wing's big core where no team has
    // its stand – and the bridge ends on the Wing's terrace edge. The map has the bridge between 14.5 and 18.5 m up; the
    // model's deck is at 10 m (its legs and pier are made for that height): kept as made, said to its maker.
    // `replaces`: the map's own record of the bridge, a raised building across the track, makes way.
    // `footprint`: its legs by the hotel only – the span lies over the track and the pit lane, and rain must fall under it.
    replaces: { near: [52.0692549, -1.0223217], within: 4 },
    model: { file: "sil_skybridge.glb", anchor: [52.069447, -1.022745], heading: 216.39,
      footprint: [[52.0694367, -1.0226484], [52.0693833, -1.0225309], [52.0693399, -1.0225829], [52.0693933, -1.0227004]] },
    sources: [
      "src/data/models/sil_skybridge.glb – made for this app (2026-11-24): an enclosed footbridge, a white deck and roof with glazed sides, two pairs of raking legs by the hotel and a V pier in the grass strip – its line after OpenStreetMap and aerial imagery; published: opened 2022, about 80 m, 'from the hotel's fourth floor'; heights estimated (deck 10.0 m, top 13.9 m); no banners; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the bridge's line",
    ],
    checked: "2026-11-26: trial (line from the map and aerial imagery; heights estimated)",
    evidence: {
      confirmed: ["opened 2022, from the hotel to the Wing (Silverstone)"],
      photo: ["a glazed white bridge on raking legs (compared only)"],
      map: ["its line: OpenStreetMap"],
      inferred: ["the heights (deck 10 m)", "the pier's place in the grass strip"],
    },
  },
  {
    id: "silverstone-start-gantry", name: "Silverstone – the start lights' gantry over the Hamilton Straight", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2011, null],
    status: "trial",
    // Just beyond the sky bridge: a dark lattice across the track, 37.3 m in this model; its light panel hangs over the
    // track on the side the grid looks at. It stands 8.9 m towards the hotel from the place first read in aerial
    // imagery: there its pit-side leg stood in this app's pit lane, 5.9 m before the garage fronts.
    // Since the track is surveyed (2026-12-02, tools/track/silverstone.json – 14.5 m between the white lines here): the
    // pit-side leg stands 6.4 m beyond the pit-side line, between the pit wall and the pit lane; the other 16.4 m beyond
    // the far line, 2.4 m before the front of the stand there; the panel within a metre of the track's middle.
    // NOT its real size yet: measured again on the survey's two pictures (August 2022 aerial, June 2025 satellite) the
    // girder is about 28 m – from just outside the far white line (8.3 m from the track's middle) to the pit lane's
    // kerb (19.5 m on the pit side). The first reading took in the girder's shadow on the hotel side. The model is to be
    // made again at that length and then set on those two points; a 37.3 m girder cannot stand on both.
    // `footprint`: its leg on the hotel side only – the beam lies over the track, and rain must fall under it.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "sil_gantry.glb", anchor: [52.0694701, -1.0224063], heading: 215.14, lights: { y: [6.1, 7.4], z: 0.9, face: 1 },
      footprint: [[52.0694781, -1.0224044], [52.0694739, -1.0223948], [52.0694621, -1.0224082], [52.0694663, -1.0224178]] },
    sources: [
      "src/data/models/sil_gantry.glb – made for this app (2026-11-24): a dark lattice box girder on two legs, 37.3 m between them, its underside 7.0 m up, a blank light panel over the track – its place after aerial imagery, its heights estimated; no lettering; no outside asset",
    ],
    checked: "2026-11-26: trial (place from aerial imagery; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["a dark lattice gantry over the grid (aerial imagery and race photos, compared only)"],
      map: [],
      inferred: ["its heights (7.0 m under the girder)", "since when it stands"],
    },
  },
  {
    id: "silverstone-brdc", name: "Silverstone – the BRDC clubhouse at Brooklands / Woodcote", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2011, null],
    status: "trial",
    // On the map's outline (37 × 17 m), its terraces to Brooklands and Luffield; the Jim Clark stand beside it is a listed stand.
    replaces: { near: [52.077827, -1.019162], within: 3 },
    model: { file: "sil_brdc.glb", anchor: [52.077827, -1.019162], heading: 223.5,
      footprint: [[52.0779982, -1.0192747], [52.0777667, -1.0188783], [52.0776558, -1.0190493], [52.0778873, -1.0194457]] },
    sources: [
      "src/data/models/sil_brdc.glb – made for this app (2026-11-24): three white floors, each set back behind a terrace, white sails over the roof terrace (14.9 m) – its plan after OpenStreetMap's outline (37.4 × 17 m), 2026 photographs compared by eye, nothing copied; heights estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-26: trial (plan and place from the map; look from 2026 photographs; heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["three white floors with terraces, sails on the roof (2026 photographs, compared only)"],
      map: ["the plan and the place: OpenStreetMap's outline"],
      inferred: ["the heights (14.9 m)"],
    },
  },
  {
    id: "silverstone-national-pits-west", name: "Silverstone – the National pits, the west garage block", kind: "paddock",
    venue: [2], loc: ["Silverstone"], years: [2011, null],
    status: "trial",
    // The old pits on the National Pits Straight – on the map's outline, their doors to the old pit lane. Their look is taken
    // from one photograph: the number of bays and the heights are estimates.
    // `ground: "lowest"`: beside the track the ground follows the track's own height and falls up to 1.2 m along a
    // block – it stands on the lowest ground under it, a little dug in at its other end, never in the air.
    replaces: { near: [52.078476, -1.016011], within: 3 },
    model: { file: "sil_national_pits_w.glb", anchor: [52.078476, -1.016011], heading: 354.5, ground: "lowest",
      footprint: [[52.0784424, -1.0151375], [52.0783404, -1.016858], [52.0785096, -1.0168845], [52.0786116, -1.015164]] },
    sources: [
      "src/data/models/sil_national_pits_w.glb – made for this app (2026-11-24): a row of garage doors under a glazed floor with a terrace over the pit lane (4.5 m), the roof at 7.9 m (118.3 × 18.9 m, 19 bays) – its plan after OpenStreetMap's outline, one 2026 photograph of the old pits compared by eye, nothing copied; the number of bays and the look are estimates; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-26: trial (plan and place from the map; look from one photograph – bays and heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["garage doors under a glazed floor with a terrace (one 2026 photograph, compared only)"],
      map: ["the plan and the place: OpenStreetMap's outline"],
      inferred: ["the number of bays", "the heights (7.9 m)"],
    },
  },
  {
    id: "silverstone-national-pits-east", name: "Silverstone – the National pits, the east garage block", kind: "paddock",
    venue: [2], loc: ["Silverstone"], years: [2011, null],
    status: "trial",
    // The old pits on the National Pits Straight – on the map's outline, their doors to the old pit lane. Their look is taken
    // from one photograph: the number of bays and the heights are estimates.
    // `ground: "lowest"`: beside the track the ground follows the track's own height and falls up to 1.2 m along a
    // block – it stands on the lowest ground under it, a little dug in at its other end, never in the air.
    replaces: { near: [52.078585, -1.013825], within: 3 },
    model: { file: "sil_national_pits_e.glb", anchor: [52.078585, -1.013825], heading: 355.5, ground: "lowest",
      footprint: [[52.0785479, -1.0129233], [52.0784616, -1.0147062], [52.0786221, -1.0147267], [52.0787084, -1.0129438]] },
    sources: [
      "src/data/models/sil_national_pits_e.glb – made for this app (2026-11-24): a row of garage doors under a glazed floor with a terrace over the pit lane (4.5 m), the roof at 7.9 m (122.4 × 17.9 m, 20 bays) – its plan after OpenStreetMap's outline, one 2026 photograph of the old pits compared by eye, nothing copied; the number of bays and the look are estimates; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-26: trial (plan and place from the map; look from one photograph – bays and heights estimated)",
    evidence: {
      confirmed: [],
      photo: ["garage doors under a glazed floor with a terrace (one 2026 photograph, compared only)"],
      map: ["the plan and the place: OpenStreetMap's outline"],
      inferred: ["the number of bays", "the heights (7.9 m)"],
    },
  },
  // Silverstone: the Escapade trackside residences (2024) on the bund outside Maggotts and Becketts – one entry each, the
  // same model file, each on the map's own outline of its unit, its glazed end to the track. Published: 15 units – the map
  // has 14.
  ...[[[52.076413, -1.009684], 318.5], [[52.076139, -1.009603], 287.0], [[52.07589, -1.009594], 299.0], [[52.075681, -1.009567], 284.0], [[52.07544, -1.009549], 286.0], [[52.075212, -1.009537], 284.5], [[52.074985, -1.009535], 278.5], [[52.074754, -1.00953], 269.5], [[52.074532, -1.009487], 271.0], [[52.0743, -1.009399], 280.0], [[52.074124, -1.009258], 257.0], [[52.073916, -1.009069], 259.0], [[52.073752, -1.008888], 249.0], [[52.073377, -1.0085], 265.0]].map(([at, heading], i) => ({
    id: "silverstone-escapade-" + (i + 1), name: "Silverstone – an Escapade trackside residence (" + (i + 1) + " of 14)", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2024, null],
    status: "trial",
    replaces: { near: at, within: 2 },
    model: { file: "sil_escapade_unit.glb", anchor: at, heading },
    sources: [
      "src/data/models/sil_escapade_unit.glb – made for this app (2026-11-24): one unit: a concrete garage box set in the bund, the long timber-clad upper floor (12.8 × 28.5 m, 7 m) turned 8° on it and out over the bank, a glazed end with a terrace to the track – the places after OpenStreetMap's 14 outlines, the look after the published description (RIBA Journal 2024: two-storey blocks, the upper one turned and cantilevered over a bund, timber-clad), nothing copied; heights estimated; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the units' outlines (their places)",
    ],
    checked: "2026-11-26: trial (places from the map; look from the published description; heights estimated)",
    evidence: {
      confirmed: ["two-storey timber-clad blocks, the upper one turned and cantilevered over a bund (RIBA Journal, 2024)"],
      photo: [],
      map: ["the places: OpenStreetMap's 14 outlines"],
      inferred: ["the heights (7 m)", "the 8° turn", "the fifteenth unit's place (published: 15; the map has 14)"],
    },
  })),
  {
    id: "silverstone-escapade-clubhouse", name: "Silverstone – the Escapade clubhouse beside the Becketts stand", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2024, null],
    status: "trial",
    // On the map's outline (30 × 26 m). Its look is a guess from the published description of the scheme.
    replaces: { near: [52.073134, -1.008407], within: 3 },
    model: { file: "sil_escapade_club.glb", anchor: [52.073134, -1.008407], heading: 262.0 },
    sources: [
      "src/data/models/sil_escapade_club.glb – made for this app (2026-11-24): a glazed ground floor under a wide roof terrace, a smaller timber floor on top (30.3 × 25.9 m, 9.2 m) – its plan after OpenStreetMap's outline; its look is a guess, no photograph was compared; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the building's outline (the model's plan and place)",
    ],
    checked: "2026-11-26: trial (plan and place from the map; the look a guess)",
    evidence: {
      confirmed: [],
      photo: [],
      map: ["the plan and the place: OpenStreetMap's outline"],
      inferred: ["its look", "its heights"],
    },
  },
  {
    id: "silverstone-wellington-bridge", name: "Silverstone – the service road bridge over the Wellington Straight", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2011, null],
    status: "trial",
    // A plain concrete deck with solid parapets, 26.2 m between its abutments, its underside 5.4 m over the ground; the
    // map has the road on it as a bridge, no building. At its place on the map (2026 race) its abutments stand 3.0 m and
    // 12.2 m from the track's edges – the track passes nearer its north-east end; the ground is level under it.
    // `footprint`: one abutment only – the deck lies over the track, and rain must fall under it.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "sil_bridge_wellington.glb", anchor: [52.075147, -1.015497], heading: 132.35,
      footprint: [[52.0751561, -1.0155784], [52.0751761, -1.0155488], [52.0751179, -1.0154452], [52.075098, -1.0154747]] },
    sources: [
      "src/data/models/sil_bridge_wellington.glb – made for this app (2026-11-24): a plain concrete deck 9 m wide with solid parapets on two abutments, 26.2 m across the Wellington Straight, its underside 5.4 m up – its place after OpenStreetMap's road; its look and its heights are estimates; blank: no advertising; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the road over the track (the place)",
    ],
    checked: "2026-11-26: trial (place from the map; look and heights estimated)",
    evidence: {
      confirmed: [],
      photo: [],
      map: ["the place: OpenStreetMap's road bridge"],
      inferred: ["its look", "its heights (5.4 m under the deck)"],
    },
  },
  {
    id: "silverstone-hangar-bridge", name: "Silverstone – the service road bridge over the Hangar Straight", kind: "tower",
    venue: [2], loc: ["Silverstone"], years: [2011, null],
    status: "trial",
    // A plain concrete deck with solid parapets, 48.0 m between its abutments, its underside 5.4 m over the ground; the
    // map has the road on it as a bridge, no building. At its place on the map (2026 race) its abutments stand 19.4 m and
    // 17.7 m from the track's edges; the track under it lies 0.4 m below the ground at its ends.
    // `footprint`: one abutment only – the deck lies over the track, and rain must fall under it.
    replaces: { names: /^\(no map record makes way\)$/ },
    model: { file: "sil_bridge_hangar.glb", anchor: [52.067574, -1.013553], heading: 208.39,
      footprint: [[52.0676248, -1.0135582], [52.067612, -1.0135197], [52.067536, -1.0135863], [52.0675488, -1.0136249]] },
    sources: [
      "src/data/models/sil_bridge_hangar.glb – made for this app (2026-11-24): a plain concrete deck 9 m wide with solid parapets on two abutments, 48.0 m across the Hangar Straight, its underside 5.4 m up – its place after OpenStreetMap's road; its look and its heights are estimates; blank: no advertising; no outside asset, no logo or lettering",
      "OpenStreetMap (© OpenStreetMap contributors, ODbL) – the road over the track (the place)",
    ],
    checked: "2026-11-26: trial (place from the map; look and heights estimated)",
    evidence: {
      confirmed: [],
      photo: [],
      map: ["the place: OpenStreetMap's road bridge"],
      inferred: ["its look", "its heights (5.4 m under the deck)"],
    },
  },
];

// Model files (GLB) are read through the main process (geo:model) from src/data/models. Conventions for an entry
// with `model`: { file: "name.glb", anchor: [lat, lon] (where the model's origin stands), heading: degrees from north
// (clockwise) that the model's +Z axis points to, units: "m" | "cm" | "mm" | "ft", scale: 1, origin: "base-centre"
// (the origin is on the ground at the model's centre) | "bbox" (place the bounding box's bottom centre at the anchor),
// ground: "anchor" (terrain height at the anchor) | "lowest" (lowest terrain under the footprint), lift: metres,
// drape: true (a long model on sloping ground: each vertex follows the terrain under it – drapeModel; { along: [[x, z] …] }:
// the terrain read along that line of the model's own instead),
// footprint: [[lat, lon] …] (its outline on the ground where the model's box is not it),
// level: true (with footprint: the ground under it is levelled first – a building the elevation model shows as a hill) }.
// The model is never tilted to the terrain. `replaces` then also needs `within` (metres around the anchor) so only
// map buildings at the model's spot go.
const UNITS = { m: 1, cm: 0.01, mm: 0.001, ft: 0.3048 };

// ---------- small geometry helpers ----------
const polyArea = (pts) => { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return a / 2; };
export function inPoly(x, y, pts) { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r; } return r; }
const centroid = (pts) => { let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length]; };
const ring = (b, gf) => { let pts = b.pts.map(gf.xz); if (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts = pts.slice(0, -1); return pts; };

// Principal axes of a point set: { c, u, v } (u along the longest spread)
export function axes(pts) {
  const [cx, cz] = centroid(pts);
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of pts) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), u = [Math.cos(th), Math.sin(th)];
  return { c: [cx, cz], u, v: [-u[1], u[0]] };
}
// The span [vmin, vmax] of polygon `uv` (points in axis coordinates) across the line u = const, or null
function slice(uv, u) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0, j = uv.length - 1; i < uv.length; j = i++) {
    const [ua, va] = uv[j], [ub, vb] = uv[i];
    if ((ua <= u && ub >= u) || (ub <= u && ua >= u)) {
      if (ua === ub) { lo = Math.min(lo, va, vb); hi = Math.max(hi, va, vb); continue; }
      const v = va + ((u - ua) / (ub - ua)) * (vb - va); lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
  }
  return lo <= hi ? [lo, hi] : null;
}

// Roof profile along a building from its parts' heights. Each stretch of the top layer is flat at its height, or –
// for a skillion part (roof height rh) – a slope between h − rh and h; which way each slope runs isn't in the data,
// so the directions are chosen to make the roofline as continuous as possible (fewest metres of steps), as on a
// folded-plate roof. runs: [{ u0, u1, h, rh }] sorted along u; start: the height the profile must meet at u0 of the
// first run (or null). Returns points [[u, y]] (with ±3 m blends at the remaining steps).
export function foldedProfile(runs, start = null) {
  if (!runs.length) return [];
  const opts = runs.map((r) => (r.rh > 0.3 ? [[r.h - r.rh, r.h], [r.h, r.h - r.rh]] : [[r.h, r.h]]));
  // DP over the choices: cost = sum of |end of one − start of the next|
  let best = opts[0].map((o) => ({ cost: start == null ? 0 : Math.abs(o[0] - start), path: [o] }));
  for (let i = 1; i < runs.length; i++) {
    best = opts[i].map((o) => {
      let m = null;
      for (const b of best) { const c = b.cost + Math.abs(b.path[b.path.length - 1][1] - o[0]); if (!m || c < m.cost - 1e-9) m = { cost: c, path: [...b.path, o] }; }
      return m;
    });
  }
  const path = best.reduce((a, b) => (b.cost < a.cost - 1e-9 ? b : a)).path;
  const out = [];
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i], [a, b] = path[i], len = r.u1 - r.u0;
    const prevEnd = i > 0 ? path[i - 1][1] : start;   // (the first run blends into the start height too)
    const blendL = prevEnd != null && Math.abs(prevEnd - a) > 0.05 ? Math.min(3, len * 0.25) : 0;
    const blendR = i < runs.length - 1 && Math.abs(path[i + 1][0] - b) > 0.05 ? Math.min(3, len * 0.25) : 0;
    const y = (u) => a + ((u - r.u0) / (len || 1)) * (b - a);
    if (blendL) out.push([r.u0, i > 0 ? (a + prevEnd) / 2 : prevEnd]); else out.push([r.u0, a]);
    if (blendL) out.push([r.u0 + blendL, y(r.u0 + blendL)]);
    if (blendR) out.push([r.u1 - blendR, y(r.u1 - blendR)]);
    if (blendR) out.push([r.u1, (b + path[i + 1][0]) / 2]); else out.push([r.u1, b]);
  }
  // drop duplicates at shared boundaries
  return out.filter((p, i) => i === 0 || Math.abs(p[0] - out[i - 1][0]) > 1e-6 || Math.abs(p[1] - out[i - 1][1]) > 1e-6);
}
const lerpProfile = (prof, u) => {
  if (!prof.length) return 0;
  if (u <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) if (u <= prof[i][0]) { const [ua, ya] = prof[i - 1], [ub, yb] = prof[i]; return ub === ua ? yb : ya + ((u - ua) / (ub - ua)) * (yb - ya); }
  return prof[prof.length - 1][1];
};

// Collects flat faces per material into one BufferGeometry each.
class Faces {
  constructor() { this.m = new Map(); }
  arr(key) { if (!this.m.has(key)) this.m.set(key, { pos: [], uv: [] }); return this.m.get(key); }
  // a planar polygon (3+ points, [x, y, z]) with uvs; `out`: a direction the face must face (front side)
  poly(key, vs, uvs, out) {
    const A = this.arr(key);
    const e1 = new THREE.Vector3().subVectors(new THREE.Vector3(...vs[1]), new THREE.Vector3(...vs[0]));
    const e2 = new THREE.Vector3().subVectors(new THREE.Vector3(...vs[2]), new THREE.Vector3(...vs[0]));
    const n = new THREE.Vector3().crossVectors(e1, e2);
    let order = vs.map((_, i) => i);
    if (out && n.x * out[0] + n.y * out[1] + n.z * out[2] < 0) order = order.reverse();
    for (let i = 1; i < order.length - 1; i++) for (const k of [order[0], order[i], order[i + 1]]) { A.pos.push(...vs[k]); A.uv.push(...(uvs ? uvs[k] : [0, 0])); }
  }
  meshes(materials) {
    const out = [];
    for (const [key, A] of this.m) {
      if (!A.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(A.pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(A.uv, 2));
      g.computeVertexNormals(); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, materials(key)); mesh.name = key; mesh.castShadow = true; mesh.receiveShadow = true;
      out.push(mesh);
    }
    return out;
  }
}

// ---------- textures (drawn once, shared by every model that uses them) ----------
// Each facade texture is one bay wide and 30 m high (v = height above the ground / 30): bands sit at real heights.
const TEX = new Map();
const H_TEX = 30;
function canvasTex(key, w, h, draw, opts = {}) {
  if (TEX.has(key)) return TEX.get(key);
  if (typeof document === "undefined") return null;   // (tests: no canvas; materials go without maps)
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.shared = true;
  TEX.set(key, t);
  return t;
}
// y in metres (from the ground) → canvas row
const yPx = (h, y) => h - (y / H_TEX) * h;
function glassBand(g, w, h, y0, y1, col, mull, transom, lit) {
  const a = yPx(h, y1), b = yPx(h, y0);
  const gr = g.createLinearGradient(0, a, 0, b); gr.addColorStop(0, lit ? "#ffe2a8" : col[0]); gr.addColorStop(1, lit ? "#f3c780" : col[1]);
  g.fillStyle = gr; g.fillRect(0, a, w, b - a);
  if (lit) {
    // (at night: the panes between the mullions, a floor to a transom – some rooms dark, the same ones every time;
    // v0.35 lit the whole band as one slab: a 20 m pit building's paddock side became two glowing stripes)
    const rows = transom ? Math.max(1, Math.round((y1 - y0) / transom)) : 1, cols = Math.max(1, Math.round(w / mull));
    g.fillStyle = "rgba(20,16,10,0.78)";
    const dark = (i, j) => ((Math.imul(i + 1, 73856093) ^ Math.imul(j + 1, 19349663) ^ Math.imul(Math.round(y0 * 10) + 1, 83492791)) >>> 0) % 100 < 30;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (dark(i, j)) {
      const ya = yPx(h, y0 + ((j + 1) * (y1 - y0)) / rows), yb = yPx(h, y0 + (j * (y1 - y0)) / rows);
      g.fillRect((i * w) / cols, ya, w / cols, yb - ya);
    }
    g.fillStyle = "#000";
    for (let x = 0; x <= w; x += mull) g.fillRect(x - 2, a, 4, b - a);
    if (transom) for (let y = y0 + transom; y < y1 - 0.2; y += transom) g.fillRect(0, yPx(h, y) - 2, w, 4);
    return;
  }
  g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(0, a, w, (b - a) * 0.18);   // sky reflection
  g.fillStyle = "#2a2f33";
  for (let x = 0; x <= w; x += mull) g.fillRect(x - 2, a, 4, b - a);
  if (transom) for (let y = y0 + transom; y < y1 - 0.2; y += transom) g.fillRect(0, yPx(h, y) - 2, w, 4);
}
const FACADES = {
  // pit-lane side: garages, a glazed hospitality band, the media / hospitality floors fully glazed above
  pitGlass: { width: (p) => p.pitch, draw(g, w, h, lit) {
    g.fillStyle = lit ? "#000" : "#a9afb5"; g.fillRect(0, 0, w, h);
    if (!lit) {
      // garage: a dark frame and a roller door (horizontal slats), name board above it
      g.fillStyle = "#2f3438"; g.fillRect(0, yPx(h, 4.8), w, yPx(h, 0) - yPx(h, 4.8));
      g.fillStyle = "#6d747b"; g.fillRect(w * 0.08, yPx(h, 4.2), w * 0.84, yPx(h, 0) - yPx(h, 4.2));
      g.fillStyle = "rgba(0,0,0,0.18)"; for (let y = 0.2; y < 4.2; y += 0.25) g.fillRect(w * 0.08, yPx(h, y), w * 0.84, 2);
      g.fillStyle = "#e9eaeb"; g.fillRect(w * 0.2, yPx(h, 4.65), w * 0.6, yPx(h, 4.3) - yPx(h, 4.65));
      g.fillStyle = "#c9cdd1"; g.fillRect(0, yPx(h, 6.2), w, yPx(h, 4.8) - yPx(h, 6.2));
      g.fillStyle = "#f2f3f3"; g.fillRect(0, yPx(h, 6.2), w, 5);
    }
    glassBand(g, w, h, 6.2, 9.4, ["#3d5966", "#22343e"], w / 4, 0, lit);
    if (!lit) { g.fillStyle = "#b7bcc1"; g.fillRect(0, yPx(h, 11.5), w, yPx(h, 9.4) - yPx(h, 11.5)); }
    glassBand(g, w, h, 11.5, H_TEX, ["#5a7b8a", "#2c4552"], w / 6, 3.75, lit);
  } },
  // paddock side: garage doors, light grey rainscreen panels with a strip of windows on the first floor (photo of
  // the low end), the upper floors glazed where the building rises above them (photo from the paddock side)
  paddockPanels: { width: () => 6, draw(g, w, h, lit) {
    g.fillStyle = lit ? "#000" : "#cfd3d6"; g.fillRect(0, 0, w, h);
    if (!lit) {
      g.fillStyle = "#3a3f44"; g.fillRect(0, yPx(h, 4.8), w, yPx(h, 0) - yPx(h, 4.8));
      g.fillStyle = "#5d646a"; g.fillRect(w * 0.06, yPx(h, 4.3), w * 0.88, yPx(h, 0) - yPx(h, 4.3));
      g.fillStyle = "rgba(0,0,0,0.16)"; for (let y = 0.2; y < 4.3; y += 0.25) g.fillRect(w * 0.06, yPx(h, y), w * 0.88, 2);
      // panel joints: 1.5 m wide, 3 m high panels
      g.fillStyle = "rgba(60,64,68,0.45)";
      for (let x = 0; x <= w; x += w / 4) g.fillRect(x - 1, 0, 3, yPx(h, 4.8));
      for (let y = 4.8; y < H_TEX; y += 3) g.fillRect(0, yPx(h, y) - 1, w, 3);
    }
    glassBand(g, w, h, 7.4, 9.6, ["#4f6b79", "#253743"], w / 4, 0, lit);
    glassBand(g, w, h, 11.8, H_TEX, ["#5a7b8a", "#2c4552"], w / 4, 3.75, lit);
  } },
};
// Suzuka: garages, a sponsor band, two floors of open balcony seating (seat rows in the shade, a glass balustrade)
FACADES.pitStand = { width: (p) => p.garagePitch || 9, draw(g, w, h, lit) {
  g.fillStyle = lit ? "#000" : "#e9ebec"; g.fillRect(0, 0, w, h);
  const band = (y0, y1, col) => { g.fillStyle = col; g.fillRect(0, yPx(h, y1), w, yPx(h, y0) - yPx(h, y1)); };
  if (!lit) {
    band(0, 5.6, "#d9dcdf"); g.fillStyle = "#7d858c"; g.fillRect(w * 0.07, yPx(h, 4.6), w * 0.86, yPx(h, 0) - yPx(h, 4.6));
    g.fillStyle = "rgba(0,0,0,0.16)"; for (let y = 0.2; y < 4.6; y += 0.25) g.fillRect(w * 0.07, yPx(h, y), w * 0.86, 2);
    // the sponsor boards over the garages
    band(5.6, 6.8, "#f6f6f4"); const cols = ["#c8102e", "#1d4f91", "#f2f2f2", "#0b7a3e", "#e8b100"];
    g.fillStyle = cols[Math.floor((w * 7.3) % cols.length)]; g.fillRect(w * 0.12, yPx(h, 6.6), w * 0.5, yPx(h, 5.8) - yPx(h, 6.6));
  }
  // the two seating floors: dark under their ceilings, seat rows rising to the back, people's colours here and there
  for (const [y0, y1] of [[6.8, 10.6], [11.4, 15.6]]) {
    if (lit) { band(y0 + 1.6, y1 - 0.4, "#ffe2b0"); continue; }
    band(y0, y1, "#3a4046");
    g.fillStyle = "#6a737b"; for (let y = y0 + 0.5; y < y1 - 0.6; y += 0.45) g.fillRect(0, yPx(h, y), w, 3);
    band(y1 - 0.3, y1, "#f2f3f3");
  }
  if (!lit) band(10.6, 11.4, "#f2f3f3");
} };
// Imola: dark grey garage block, red doors, a red / white band above them (photo, 2018)
FACADES.imolaBox = { width: (p) => p.garagePitch || 6.6, draw(g, w, h, lit) {
  g.fillStyle = lit ? "#000" : "#4b5056"; g.fillRect(0, 0, w, h);
  if (lit) return;
  const band = (y0, y1, col) => { g.fillStyle = col; g.fillRect(0, yPx(h, y1), w, yPx(h, y0) - yPx(h, y1)); };
  g.fillStyle = "#c8102e"; g.fillRect(w * 0.14, yPx(h, 4.2), w * 0.72, yPx(h, 0) - yPx(h, 4.2));
  g.fillStyle = "rgba(0,0,0,0.18)"; for (let y = 0.2; y < 4.2; y += 0.3) g.fillRect(w * 0.14, yPx(h, y), w * 0.72, 2);
  band(4.6, 5.5, "#2f3337"); band(4.85, 5.0, "#c8102e"); band(5.05, 5.2, "#f2f2f2");
  g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(0, yPx(h, 4.6), 3, yPx(h, 0) - yPx(h, 4.6));
} };
// Yas Marina, paddock side: light stone-coloured walls with rows of windows (photo, 2010)
FACADES.yasPaddock = { width: () => 7.5, draw(g, w, h, lit) {
  g.fillStyle = lit ? "#000" : "#ddd2bd"; g.fillRect(0, 0, w, h);
  if (!lit) { g.fillStyle = "#5a5f63"; g.fillRect(w * 0.1, yPx(h, 4.4), w * 0.8, yPx(h, 0) - yPx(h, 4.4)); }
  for (const [y0, y1] of [[6.6, 8.6], [10.6, 12.6]]) glassBand(g, w, h, y0, y1, ["#4c6170", "#2a3842"], w / 2, 0, lit);
  if (!lit) { g.fillStyle = "#ddd2bd"; g.fillRect(0, yPx(h, 12.6), w * 0.08, yPx(h, 6.6) - yPx(h, 12.6)); g.fillRect(w * 0.92, yPx(h, 12.6), w * 0.08, yPx(h, 6.6) - yPx(h, 12.6)); }
} };
// height of the garage band (openings, their frames) in each pit-side facade texture
// Monaco (v0.53): the teams' temporary modules – a low garage storey, the glazed first floor (the teams' pit wall room,
// built as geometry: pitBuilding's upperRoom) and a glazed second floor behind a balcony under a white canopy band (CC0
// photos 2022-05-23, Commons "Circuit de Monaco - Pit Lane"; heights estimated from them – docs/research/monaco_pitwall.md).
// The texture's bands where no room is built in front of it (past the garages' run): the garage storey's cladding, the
// first floor's glazing, the second floor's glazing, the band under the roof.
FACADES.monacoPit = { width: (p) => p.garagePitch || 5.5, draw(g, w, h, lit) {
  g.fillStyle = lit ? "#000" : "#e6e8ea"; g.fillRect(0, 0, w, h);
  if (!lit) { g.fillStyle = "#2f3438"; g.fillRect(0, yPx(h, 4.0), w, yPx(h, 0) - yPx(h, 4.0)); g.fillStyle = "#f2f3f3"; g.fillRect(0, yPx(h, 4.3), w, yPx(h, 4.0) - yPx(h, 4.3)); }
  glassBand(g, w, h, 4.3, 7.0, ["#3d5966", "#22343e"], w / 4, 0, lit);
  if (!lit) { g.fillStyle = "#f2f3f3"; g.fillRect(0, yPx(h, 7.3), w, yPx(h, 7.0) - yPx(h, 7.3)); }
  glassBand(g, w, h, 7.3, 10.0, ["#4f6b79", "#253743"], w / 4, 0, lit);
} };
const GARAGE_TOP = { pitGlass: 4.8, pitStand: 5.6, imolaBox: 4.6, monacoPit: 4.0 };
// a garage's pillars (each 0.5 m along the front, between two openings) and the least opening a bay is built with
const FW = 0.5, MIN_OPEN = 0.5;
function facadeTex(name, p, lit) {
  const F = FACADES[name];
  return canvasTex(`${name}:${lit ? "lit" : "day"}`, 256, 1024, (g, w, h) => F.draw(g, w, h, lit));
}
// the roof's edge: a white band, a red line under it, the dark soffit edge (as in the photos)
const fasciaTex = () => canvasTex("fasciaRedWhite", 8, 64, (g, w, h) => { g.fillStyle = "#f5f5f3"; g.fillRect(0, 0, w, h); g.fillStyle = "#c8102e"; g.fillRect(0, h * 0.72, w, h * 0.13); g.fillStyle = "#3a3e42"; g.fillRect(0, h * 0.85, w, h * 0.15); });
const fasciaWhiteTex = () => canvasTex("fasciaWhite", 8, 64, (g, w, h) => { g.fillStyle = "#f6f6f4"; g.fillRect(0, 0, w, h); g.fillStyle = "#c9cccd"; g.fillRect(0, h * 0.85, w, h * 0.15); });
const roofTex = () => canvasTex("roofSeams", 64, 64, (g, w, h) => { g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(0,0,0,0.10)"; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1, h); });
const checkerTex = () => canvasTex("darkChecker", 128, 128, (g, w, h) => {
  g.fillStyle = "#2b2f33"; g.fillRect(0, 0, w, h); g.fillStyle = "#3c4247";
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) g.fillRect((i * w) / 4, (j * h) / 4, w / 4, h / 4);
});
// a slab's edge in black and white squares, two rows (Monaco's modules – photos): one repeat 0.6 m along
const checkerBandTex = () => canvasTex("checkerBand", 64, 16, (g, w, h) => {
  g.fillStyle = "#f4f4f2"; g.fillRect(0, 0, w, h); g.fillStyle = "#16181a";
  for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) if ((i + j) % 2) g.fillRect((i * w) / 8, (j * h) / 2, w / 8, h / 2);
});
const panelTex = () => canvasTex("greyPanels", 128, 128, (g, w, h) => {
  g.fillStyle = "#d4d7da"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(60,64,68,0.35)";
  for (let x = 0; x < w; x += w / 2) g.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += h / 4) g.fillRect(0, y, w, 2);
});

// emissive strength by day / night (switched in map3d.applyLighting, as for the landmarks)
const lit = (m, day, night) => { m.userData.nightE = [day, night]; m.emissiveIntensity = day; return m; };

// ---------- builders ----------
// A long pit building from its map parts. From the data: the footprint along its length, the ground it stands on
// (followed along its length: a long building on a slope steps with the ground), the parts' heights as the roofline
// (folded where they're skillions, see foldedProfile), which side the track is on and which way the cars run. From
// the facility's published facts (p): the garages, a height where the data only guessed one (p.height, metres to
// the roof), the facades seen in photos, the roof plate and how far it overhangs, balconies, columns, a blade at
// the high end (Silverstone), a pod at one end (Suzuka).
// ctx: { parts (building records), gf, groundAt, toTrack, alongTrack }. Returns { meshes, footprint, top, info }.
function pitBuilding(ctx, p) {
  const recs = ctx.parts.map((b) => ({ b, pts: ring(b, ctx.gf) })).filter((r) => r.pts.length >= 3);
  if (!recs.length) throw new Error("no parts");
  const all = recs.flatMap((r) => r.pts);
  const ax = axes(all);
  let u = ax.u, v = ax.v;
  const toUV = ([x, z]) => [(x - ax.c[0]) * u[0] + (z - ax.c[1]) * u[1], (x - ax.c[0]) * v[0] + (z - ax.c[1]) * v[1]];
  // heights: the data's, except where it only guessed one and the facility's height is known
  // (a height worked out from a number of floors – levels × 3.2 m in scene.js – is no measured height either)
  const fromLevels = (b) => b.lv != null && Math.abs(b.h - b.lv * 3.2) < 0.06;
  let parts = recs.map((r) => {
    // (p.heightOverMap: the map's height is known to include something drawn separately – Monza's GP canopies, PIT_LOOKS)
    const guessed = (!!p.heightOverMap || !!r.b.est || fromLevels(r.b)) && p.height;
    return { ...r, uv: r.pts.map(toUV), min: r.b.min || 0, h: guessed ? p.height : r.b.h, rh: !guessed && r.b.roof && r.b.roof !== "flat" ? r.b.rh || 0 : 0, guessed };
  });
  const flip = () => { u = [-u[0], -u[1]]; v = [-v[0], -v[1]]; parts = parts.map((q) => ({ ...q, uv: q.uv.map(([a, b]) => [-a, -b]) })); };
  const meanU = (sel) => { const xs = sel.flatMap((q) => q.uv.map((w) => w[0])); return xs.reduce((a, b) => a + b, 0) / xs.length; };
  // u runs the way the cars do (the upstream end at u < 0); with a blade, the blade's end (the tallest parts) first
  const [dx, dz] = ctx.alongTrack ? ctx.alongTrack(ax.c[0], ax.c[1]) : [u[0], u[1]];
  if (p.blade) { const top = Math.max(...parts.map((q) => q.h)); if (meanU(parts.filter((q) => q.h >= top - 0.5)) > meanU(parts)) flip(); }
  else if (dx * u[0] + dz * u[1] < 0) flip();
  const upstreamFirst = dx * u[0] + dz * u[1] >= 0;
  const [tx, tz] = ctx.toTrack(ax.c[0], ax.c[1]);
  const vTrack = tx * v[0] + tz * v[1] >= 0 ? 1 : -1;
  const P = (uu, vv) => [ax.c[0] + u[0] * uu + v[0] * vv, ax.c[1] + u[1] * uu + v[1] * vv];
  const uMin = Math.min(...parts.flatMap((q) => q.uv.map((w) => w[0]))), uMax = Math.max(...parts.flatMap((q) => q.uv.map((w) => w[0])));

  // blade zone: parts standing well above the ground at the high end (the data's blade block)
  const bl = p.blade;
  let uRoot = uMin, uTip = uMin, rootH = null;
  const bladeParts = bl ? parts.filter((q) => q.min >= 14 && Math.max(...q.uv.map((w) => w[0])) < uMin + (uMax - uMin) * 0.15) : [];
  if (bl) {
    const run = bl.length * Math.cos((bl.angle * Math.PI) / 180), rise = bl.length * Math.sin((bl.angle * Math.PI) / 180);
    uRoot = bladeParts.length ? Math.max(...bladeParts.flatMap((q) => q.uv.map((w) => w[0]))) : uMin + run;
    uTip = uRoot - run; rootH = bl.tip - rise;
  }
  const inBlade = (q) => bladeParts.includes(q);
  // a dark slab: a part coloured (near) black at the high end (the data's dark element under the blade)
  const darkParts = bl ? parts.filter((q) => !inBlade(q) && /^#[0-2][0-9a-f][0-2][0-9a-f][0-2][0-9a-f]$/i.test(q.b.colour || "") && Math.max(...q.uv.map((w) => w[0])) < uRoot + 1) : [];
  // (p.flat – under a model that is the whole building over the garages, Silverstone's Wing: the map knows that building
  // part by part with measured heights, so p.height alone does not stop it at the garages' top. Once the building's
  // direction is read off the parts – the blade's end first –, every part stops at p.height; the blade and the dark slab
  // under it are the model's, none is built here)
  if (p.flat && p.height) { for (const q of parts) { q.h = p.height; q.rh = 0; } if (bl) rootH = p.height; }

  // stations along the building: the footprint's span, the ground, the base block's height and the top layer
  const STEP = 1.5, stations = [];
  for (let s = uMin; s <= uMax + 1e-6; s += STEP) {
    const spans = [], tops = [];
    let baseTop = 0;
    for (const q of parts) {
      if (darkParts.includes(q)) continue;
      const sp = slice(q.uv, s); if (!sp) continue;
      if (q.min < 1) { spans.push([sp[0], sp[1], !!q.b?.synthetic]); baseTop = Math.max(baseTop, inBlade(q) ? 0 : q.h); }
      if (!inBlade(q)) tops.push(q);
    }
    if (!spans.length) continue;
    spans.sort((a, b) => a[0] - b[0]);
    let cur = [...spans[0]], best = [...cur];
    for (const sp of spans.slice(1)) { if (sp[0] <= cur[1] + 1) { cur[1] = Math.max(cur[1], sp[1]); cur[2] = cur[2] || sp[2]; } else cur = [...sp]; if (cur[1] - cur[0] > best[1] - best[0]) best = [...cur]; }
    // (p.maxDepth: no deeper than that from its pit-lane side – an outline drawn together with a wing behind it, Lusail)
    if (p.maxDepth && best[1] - best[0] > p.maxDepth) { if (vTrack > 0) best[0] = best[1] - p.maxDepth; else best[1] = best[0] + p.maxDepth; }
    const t = tops.reduce((a, q) => (!a || q.h > a.h ? q : a), null);
    // the ground: the lowest of a few points across the span
    let g = Infinity; for (let k = 0; k <= 4; k++) { const [x, z] = P(s, best[0] + ((best[1] - best[0]) * k) / 4); g = Math.min(g, ctx.groundAt(x, z)); }
    stations.push({ u: s, v0: best[0], v1: best[1], syn: best[2], g, baseTop: baseTop || (t ? t.h : 0), top: t ? t.h : baseTop, rh: t ? t.rh : 0 });
  }
  if (stations.length < 4) throw new Error("no footprint");
  if (!stations.every((st) => Number.isFinite(st.g))) throw new Error("no ground");
  // the ground along the building, smoothed over ±12 m (a floor steps gently, it doesn't follow every bump)
  const gs = stations.map((st, i) => { let a = 0, n = 0; for (const o of stations) if (Math.abs(o.u - st.u) <= 12) { a += o.g; n++; } return a / n; });
  const baseAt = (uu) => {
    if (uu <= stations[0].u) return gs[0];
    for (let i = 1; i < stations.length; i++) if (uu <= stations[i].u) { const f = (uu - stations[i - 1].u) / (stations[i].u - stations[i - 1].u); return gs[i - 1] + (gs[i] - gs[i - 1]) * f; }
    return gs[gs.length - 1];
  };
  // the top layer as runs (beyond the blade root), then the folded roofline
  const runs = [];
  for (const st of stations) {
    if (st.u < uRoot) continue;
    const last = runs[runs.length - 1];
    if (last && Math.abs(last.h - st.top) < 0.05 && Math.abs(last.rh - st.rh) < 0.05) last.u1 = st.u;
    else runs.push({ u0: st.u, u1: st.u, h: st.top, rh: st.rh });
  }
  for (let i = 0; i < runs.length - 1; i++) runs[i].u1 = runs[i + 1].u0;
  const merged = runs.filter((r) => r.u1 - r.u0 >= 3 || runs.length === 1);
  const prof = foldedProfile(merged, rootH);
  if (bl && prof.length) prof.unshift([uRoot, rootH]);
  const roofAt = (uu) => baseAt(uu) + lerpProfile(prof, uu);

  const F = new Faces(), t = p.plate, ov = p.overhang;
  // side +1: the pit-lane (track) side, −1: the paddock side
  const sideV = (st, side) => ((side > 0) === (vTrack > 0) ? st.v1 : st.v0);
  const outV = (side) => [v[0] * side * vTrack, 0, v[1] * side * vTrack];
  const pitch = p.garages ? Math.max(5, (uMax - Math.max(uMin, uRoot)) / p.garages) : p.garagePitch || 9;
  const facadeKey = (side) => "facade:" + (side > 0 ? p.facade.pit : p.facade.paddock);
  const facW = (side) => (side > 0 ? pitch : FACADES[p.facade.paddock].width(p));
  const wallTop = (st) => (st.u >= uRoot ? roofAt(st.u) - t : baseAt(st.u) + st.baseTop);
  // The garages: a run along the pit side, one bay every `gp` m (the published count over the building's length,
  // else the facility's pitch). Each has a real opening – pillars, a lintel, the rolled-up shutter – and an inside as
  // deep as can be seen from the pit lane (floor, walls, ceiling and its lights), its floor level with the pit lane
  // (ctx.surfaceAt: the tarmac's height there), so a car stopping at its box stands on the same surface.
  // (p.garageRange: two scene points – the run's ends where the teams' boxes are, genericPitSpec –: garages only between
  // them; the rest of a long outline is building without openings (Sakhir: a 400 m outline curving away from the lane))
  let gStart = Math.max(uMin, uRoot), gEnd = uMax;
  if (p.garageRange) { const [ra, rb] = p.garageRange.map(([x, z]) => toUV([x, z])[0]); gStart = Math.max(gStart, Math.min(ra, rb)); gEnd = Math.min(gEnd, Math.max(ra, rb)); if (gEnd - gStart < 20) { gStart = Math.max(uMin, uRoot); gEnd = uMax; } }
  const G = p.garageBay !== false ? (GARAGE_TOP[p.facade.pit] || 4.8) : 0;
  let nGar = Math.max(1, Math.round((gEnd - gStart) / pitch)), gp = (gEnd - gStart) / nGar;
  // The F1 garages as the FIA's drawing numbers them (p.bays: garageplans.js layoutFor – each garage's ends as two scene
  // points along the pit path, placed by the measured boxes): one bay for each, gaps where the drawing has them. Bays
  // falling off the building (its map outline shorter than the drawing's garages) aren't built (said in info). A
  // facility with its own garage count (not a building picked for the session) keeps bays beyond the drawing's at its
  // ends, at the drawing's width – garages the F1 drawing doesn't allocate (other series, the circuit) are still
  // garages: never cut to the F1 count.
  let plan = null, planInfo = null;
  if (p.bays?.list?.length) {
    const list = p.bays.list.map((q) => { const a = toUV(q.a)[0], b = toUV(q.b)[0]; return { u0: Math.min(a, b), u1: Math.max(a, b), bay: q.bay }; }).sort((x, y) => x.u0 - y.u0);
    // (v0.49: a bay whose opening between its pillars would be under MIN_OPEN isn't built – said in info.blocked with its
    // length; the cause is upstream – scenery.js places the bays on the measured path with its fold-backs taken out,
    // pitlane.js unfoldPath –, this only keeps a garage with no room between its pillars out of the world)
    const blocked = [];
    for (let i = list.length - 1; i >= 0; i--) { const q = list[i]; if (q.u1 - q.u0 - FW < MIN_OPEN) { blocked.push({ n: q.bay?.n ?? null, label: q.bay?.label ?? null, length: +(q.u1 - q.u0).toFixed(2), why: "its ends project within " + (FW + MIN_OPEN) + " m of each other on the building's axis" }); list.splice(i, 1); } }
    const lo = Math.max(uMin, uRoot) - 1, hi = uMax + 1, inside = list.filter((q) => q.u0 >= lo && q.u1 <= hi);
    if (inside.length >= list.length * 0.8) {
      const w = list.reduce((a, q) => a + q.u1 - q.u0, 0) / list.length;
      plan = inside.map((q) => ({ ...q }));
      if (!p.garageRange) {
        for (let u1 = plan[0].u0; u1 - w >= Math.max(uMin, uRoot) - 0.5; u1 -= w) plan.unshift({ u0: u1 - w, u1, bay: null });
        for (let u0 = plan[plan.length - 1].u1; u0 + w <= uMax + 0.5; u0 += w) plan.push({ u0, u1: u0 + w, bay: null });
      }
      gStart = plan[0].u0; gEnd = plan[plan.length - 1].u1; nGar = plan.length; gp = w;
      planInfo = { drawing: list.length + blocked.length, built: inside.length, extra: plan.length - inside.length, width: +w.toFixed(2), src: p.bays.src, blocked: blocked.length ? blocked : null };
    } else planInfo = { drawing: list.length, built: 0, why: `the drawing's garages run off the building (${inside.length} of ${list.length} on it): equal bays instead` };
  }
  const stationAt = (uu) => { let i = 0; while (i + 1 < stations.length && stations[i + 1].u < uu) i++; const a = stations[i], b = stations[Math.min(i + 1, stations.length - 1)]; const f = b.u > a.u ? Math.max(0, Math.min(1, (uu - a.u) / (b.u - a.u))) : 0; return [a, b, f]; };
  const frontRaw = (uu) => { const [a, b, f] = stationAt(uu); return sideV(a, 1) + (sideV(b, 1) - sideV(a, 1)) * f; };
  // (p.frontEnds: the garages' run – laid out from the session's pit boxes – may reach a metre or two past the end of the
  // outline's own front, where the outline turns into its end wall: read there, the "front" lies the building's depth
  // back. Spa 2025 with the surveyed track's fit: the 42nd garage ends 2.3 m past the face, the front read 12.7 m back
  // over its last 2.5 m – the lane's cross section there was taken from it and every car leaving the lane was thrown 7 m
  // towards the building. Where the front within 8 m of a run's end stands more than 6 m off the front 8 m inside, the
  // front is carried on straight from the last place it stands within a metre of that.)
  const frontEnd = (g, dir) => { const ref = frontRaw(g - dir * 8); if (Math.abs(frontRaw(g) - ref) < 6) return g; for (let k = 1; k <= 16; k++) { const uu = g - dir * k * 0.5; if (Math.abs(frontRaw(uu) - ref) < 1) return uu; } return g - dir * 8; };
  const fLo = p.frontEnds ? frontEnd(gStart, -1) : -Infinity, fHi = p.frontEnds ? frontEnd(gEnd, 1) : Infinity;
  const frontV = p.frontEnds ? (uu) => frontRaw(Math.max(fLo, Math.min(fHi, uu))) : frontRaw;
  const floorAt = (uu) => { const g = baseAt(uu); if (!ctx.surfaceAt) return g; const [x, z] = P(uu, frontV(uu) + vTrack * 1.5), [x1, z1] = P(uu, frontV(uu) + vTrack * 2.5); const sy = ctx.surfaceAt(x, z, [x1 - x, z1 - z]); return Number.isFinite(sy) ? Math.max(g, sy) : g; };
  const inGarages = (uu) => G > 0 && uu >= gStart - 1e-6 && uu <= gEnd + 1e-6;
  // A first-floor room over the garages, glazed to the pit lane (p.upperRoom – Monaco: the teams' pit wall is "built inside,
  // directly above the garage", Red Bull 2021; the first floor "shared with the pit wall gantry", Williams 2023): its floor
  // slab on the garages' front (the top of their openings, G) and cantilevered `front` m out over the lane, its glazing at
  // that edge, its back wall `deep` m behind the garages' front, its ceiling the second floor's slab, which runs on out to
  // a balcony with a railing. Heights from the garages' floor (floorAt – the same reference as the openings, the facade
  // over them and the teams' stands: wallAt). Sizes: estimates from photos (docs/research/monaco_pitwall.md).
  const UR = p.upperRoom && G > 0 ? { ...p.upperRoom } : null;
  if (UR) { UR.floor = G + UR.slab; UR.ceil = UR.floor + UR.h; UR.top = UR.ceil + UR.slab; }
  // walls along both long sides, station to station
  for (let i = 0; i + 1 < stations.length; i++) {
    const a = stations[i], b = stations[i + 1], ga = baseAt(a.u), gb = baseAt(b.u);
    for (const side of [1, -1]) {
      const [x0, z0] = P(a.u, sideV(a, side)), [x1, z1] = P(b.u, sideV(b, side)), ya = wallTop(a), yb = wallTop(b);
      const block = a.u < uRoot, key = block ? "panels" : facadeKey(side), w = block ? 6 : facW(side), u0 = (a.u - uRoot) / w, u1 = (b.u - uRoot) / w, H = block ? 6 : H_TEX;
      if (side > 0 && !block && inGarages(a.u) && inGarages(b.u)) {
        // over the garages: the facade from the top of their openings (its texture's bands kept at their heights over
        // the garage floor); under the floor, the plinth
        // (a first-floor room built over them – Monaco, upperRoom below: the facade from its ceiling's slab up; the room's
        // own back wall, floor and glazing stand under it)
        const fa = floorAt(a.u), fb = floorAt(b.u), y0 = UR ? UR.top : G;
        F.poly(key, [[x0, fa + y0, z0], [x1, fb + y0, z1], [x1, yb, z1], [x0, ya, z0]], [[u0, y0 / H], [u1, y0 / H], [u1, (yb - fb) / H], [u0, (ya - fa) / H]], outV(side));
        if (fa > ga + 0.02 || fb > gb + 0.02) F.poly("panels", [[x0, ga, z0], [x1, gb, z1], [x1, fb, z1], [x0, fa, z0]], null, outV(side));
        continue;
      }
      // (the pit side beyond the garages: the facade over the garages' height, plain cladding under it – v0.38 drew the
      // facade texture's painted roller doors there, a row of fake garages carrying on past the real ones at either end)
      if (side > 0 && !block && G > 0) {
        F.poly(key, [[x0, ga + G, z0], [x1, gb + G, z1], [x1, yb, z1], [x0, ya, z0]], [[u0, G / H], [u1, G / H], [u1, (yb - gb) / H], [u0, (ya - ga) / H]], outV(side));
        F.poly("panels", [[x0, ga, z0], [x1, gb, z1], [x1, gb + G, z1], [x0, ga + G, z0]], [[a.u / 6, 0], [b.u / 6, 0], [b.u / 6, G / 6], [a.u / 6, G / 6]], outV(side));
        continue;
      }
      F.poly(key, [[x0, ga, z0], [x1, gb, z1], [x1, yb, z1], [x0, ya, z0]], [[u0, 0], [u1, 0], [u1, (yb - gb) / H], [u0, (ya - ga) / H]], outV(side));
    }
  }
  // the first-floor room over the garages (UR, above), along the garages' run: at the stations (the front is straight
  // between them – frontV – so its edges follow the garages' front and the facade over it exactly) and the run's ends
  if (UR) {
    const us = [gStart, ...stations.map((st) => st.u).filter((uu) => uu > gStart + 0.05 && uu < gEnd - 0.05), gEnd];
    const Q = (uu, d, y) => { const [x, z] = P(uu, frontV(uu) + vTrack * d); return [x, floorAt(uu) + y, z]; };
    const o = outV(1), up = [0, 1, 0], dn = [0, -1, 0], f = UR.front, bk = -UR.deep, bal = UR.balcony;
    for (let i = 0; i + 1 < us.length; i++) {
      const a = us[i], b = us[i + 1], L = b - a, q = (d0, d1, y) => [Q(a, d0, y), Q(b, d0, y), Q(b, d1, y), Q(a, d1, y)];
      F.poly("slab", q(f, 0, G), null, dn);                                                        // the floor slab's soffit over the lane
      F.poly("checkerBand", [Q(a, f, G), Q(b, f, G), Q(b, f, UR.floor), Q(a, f, UR.floor)], [[a / 0.6, 0], [b / 0.6, 0], [b / 0.6, 1], [a / 0.6, 1]], o);   // its edge (the checkered band – photos)
      F.poly("garFloor", q(bk, f, UR.floor + 0.01), [[0, 0], [L / 3, 0], [L / 3, (f - bk) / 3], [0, (f - bk) / 3]], up);   // the room's floor
      F.poly("roomGlass", [Q(a, f, UR.floor), Q(b, f, UR.floor), Q(b, f, UR.ceil), Q(a, f, UR.ceil)], null, o);     // its glazing
      F.poly("garPanel", [Q(a, bk, UR.floor), Q(b, bk, UR.floor), Q(b, bk, UR.ceil), Q(a, bk, UR.ceil)], [[a / 1.2, 0], [b / 1.2, 0], [b / 1.2, 1], [a / 1.2, 1]], o);   // its back wall
      F.poly("garCeil", q(f, bk, UR.ceil), null, dn);                                              // its ceiling
      // the second floor's slab: over the room and on out to the balcony's edge – its top, soffit beyond the glass, edge, railing
      F.poly("slab", q(0, bal.depth, UR.top), null, up);
      F.poly("slab", q(bal.depth, f, UR.ceil), null, dn);
      F.poly("checkerBand", [Q(a, bal.depth, UR.ceil), Q(b, bal.depth, UR.ceil), Q(b, bal.depth, UR.top), Q(a, bal.depth, UR.top)], [[a / 0.6, 0], [b / 0.6, 0], [b / 0.6, 1], [a / 0.6, 1]], o);
      F.poly("rail", [Q(a, bal.depth, UR.top), Q(b, bal.depth, UR.top), Q(b, bal.depth, UR.top + bal.rail), Q(a, bal.depth, UR.top + bal.rail)], [[0, 0], [1, 0], [1, 1], [0, 1]], o);
    }
    // the glazing's mullions, one every quarter of a garage's pitch (on its outer face)
    const mull = (gEnd - gStart) / Math.max(1, Math.round((gEnd - gStart) / (gp / 4)));
    for (let uu = gStart; uu <= gEnd + 1e-6; uu += mull) { const a = Math.max(gStart, uu - 0.04), b = Math.min(gEnd, uu + 0.04); F.poly("garFrame", [Q(a, f + 0.02, UR.floor), Q(b, f + 0.02, UR.floor), Q(b, f + 0.02, UR.ceil), Q(a, f + 0.02, UR.ceil)], null, o); }
    // the run's ends: the room closed (glass), the slabs' and the balcony's ends
    for (const [uu, dir] of [[gStart, -1], [gEnd, 1]]) {
      const n = [u[0] * dir, 0, u[1] * dir];
      F.poly("roomGlass", [Q(uu, bk, UR.floor), Q(uu, f, UR.floor), Q(uu, f, UR.ceil), Q(uu, bk, UR.ceil)], null, n);
      F.poly("slab", [Q(uu, 0, G), Q(uu, f, G), Q(uu, f, UR.floor), Q(uu, 0, UR.floor)], null, n);
      F.poly("slab", [Q(uu, 0, UR.ceil), Q(uu, bal.depth, UR.ceil), Q(uu, bal.depth, UR.top), Q(uu, 0, UR.top)], null, n);
      F.poly("rail", [Q(uu, 0, UR.top), Q(uu, bal.depth, UR.top), Q(uu, bal.depth, UR.top + bal.rail), Q(uu, 0, UR.top + bal.rail)], [[0, 0], [1, 0], [1, 1], [0, 1]], n);
    }
  }
  // end walls
  for (const [st, dir] of [[stations[0], -1], [stations[stations.length - 1], 1]]) {
    const g = baseAt(st.u), y = wallTop(st), [x0, z0] = P(st.u, st.v0), [x1, z1] = P(st.u, st.v1), L = st.v1 - st.v0;
    F.poly("panels", [[x0, g, z0], [x1, g, z1], [x1, y, z1], [x0, y, z0]], [[0, 0], [L / 6, 0], [L / 6, (y - g) / 6], [0, (y - g) / 6]], [u[0] * dir, 0, u[1] * dir]);
  }
  // flat roof of the base block under / beyond the blade
  for (let i = 0; i + 1 < stations.length; i++) {
    const a = stations[i], b = stations[i + 1];
    if (a.u >= uRoot) break;
    const y = baseAt(a.u) + a.baseTop + 0.02;
    F.poly("roofFlat", [P(a.u, a.v0), P(b.u, b.v0), P(b.u, b.v1), P(a.u, a.v1)].map(([x, z]) => [x, y, z]), null, [0, 1, 0]);
  }
  // roof plate: top, underside, fascia round its edge (overhanging the facades)
  const roofSt = stations.filter((st) => st.u >= uRoot);
  const ext = (st, side) => sideV(st, side) + side * vTrack * (side > 0 ? ov.pit : ov.paddock);
  const R = roofSt.map((st) => ({ u: st.u, a: ext(st, 1), b: ext(st, -1) }));
  R.push({ u: roofSt[roofSt.length - 1].u + ov.end, a: R[R.length - 1].a, b: R[R.length - 1].b });
  if (!bl && ov.end) R.unshift({ u: roofSt[0].u - ov.end, a: R[0].a, b: R[0].b });
  const roofY = (uu) => roofAt(Math.max(uMin, Math.min(uMax, uu)));
  for (let i = 0; i + 1 < R.length; i++) {
    const a = R[i], b = R[i + 1], ya = roofY(a.u), yb = roofY(b.u);
    const A1 = P(a.u, a.a), A2 = P(a.u, a.b), B1 = P(b.u, b.a), B2 = P(b.u, b.b);
    F.poly("roofTop", [[A1[0], ya, A1[1]], [B1[0], yb, B1[1]], [B2[0], yb, B2[1]], [A2[0], ya, A2[1]]], [[0, a.u / 8], [0, b.u / 8], [4, b.u / 8], [4, a.u / 8]], [0, 1, 0]);
    F.poly("underside", [[A1[0], ya - t, A1[1]], [B1[0], yb - t, B1[1]], [B2[0], yb - t, B2[1]], [A2[0], ya - t, A2[1]]], null, [0, -1, 0]);
    for (const [Pa, Pb, side] of [[A1, B1, 1], [A2, B2, -1]]) {
      const len = Math.hypot(Pb[0] - Pa[0], Pb[1] - Pa[1]);
      F.poly("fascia", [[Pa[0], ya - t, Pa[1]], [Pb[0], yb - t, Pb[1]], [Pb[0], yb, Pb[1]], [Pa[0], ya, Pa[1]]], [[0, 0], [len, 0], [len, 1], [0, 1]], outV(side));
    }
  }
  for (const [e, dir] of [[R[R.length - 1], 1], ...(bl ? [] : [[R[0], -1]])]) {   // the ends' fascia
    const y = roofY(e.u), A = P(e.u, e.a), B = P(e.u, e.b);
    F.poly("fascia", [[A[0], y - t, A[1]], [B[0], y - t, B[1]], [B[0], y, B[1]], [A[0], y, A[1]]], [[0, 0], [1, 0], [1, 1], [0, 1]], [u[0] * dir, 0, u[1] * dir]);
  }
  // balconies / canopies: slabs projecting from a facade (side "pit", the default, or "paddock"), with a balustrade
  // along their edge unless rail: false (a canopy)
  for (const bc of p.balconies || []) {
    const side = bc.side === "paddock" ? -1 : 1, sv = side * vTrack;
    for (let i = 0; i + 1 < roofSt.length; i++) {
      const a = roofSt[i], b = roofSt[i + 1], ya = baseAt(a.u) + bc.y, yb = baseAt(b.u) + bc.y;
      const va = sideV(a, side), vb = sideV(b, side), fa = va + sv * bc.depth, fb = vb + sv * bc.depth;
      const A0 = P(a.u, va), B0 = P(b.u, vb), A1 = P(a.u, fa), B1 = P(b.u, fb), th = bc.thick || 0.35;
      F.poly("slab", [[A0[0], ya, A0[1]], [B0[0], yb, B0[1]], [B1[0], yb, B1[1]], [A1[0], ya, A1[1]]], null, [0, 1, 0]);
      F.poly("slab", [[A0[0], ya - th, A0[1]], [B0[0], yb - th, B0[1]], [B1[0], yb - th, B1[1]], [A1[0], ya - th, A1[1]]], null, [0, -1, 0]);
      if (bc.rail === false) F.poly("slab", [[A1[0], ya - th, A1[1]], [B1[0], yb - th, B1[1]], [B1[0], yb, B1[1]], [A1[0], ya, A1[1]]], null, outV(side));
      else F.poly("rail", [[A1[0], ya - th, A1[1]], [B1[0], yb - th, B1[1]], [B1[0], yb + 1.1, B1[1]], [A1[0], ya + 1.1, A1[1]]], [[0, 0], [1, 0], [1, 1], [0, 1]], outV(side));
    }
  }
  // a railing round the roof's edge (a roof terrace)
  if (p.roofRail) {
    for (let i = 0; i + 1 < roofSt.length; i++) {
      const a = roofSt[i], b = roofSt[i + 1];
      for (const side of [1, -1]) {
        const ex = side > 0 ? ov.pit : ov.paddock, A = P(a.u, sideV(a, side) + side * vTrack * ex), B = P(b.u, sideV(b, side) + side * vTrack * ex), ya = roofAt(a.u), yb = roofAt(b.u);
        F.poly("rail", [[A[0], ya, A[1]], [B[0], yb, B[1]], [B[0], yb + p.roofRail, B[1]], [A[0], ya + p.roofRail, A[1]]], [[0, 0], [1, 0], [1, 1], [0, 1]], outV(side));
      }
    }
  }
  // glazing leaning out over the pit lane (Red Bull Ring: the VIP lounges' inclined glass), y0 → y1, `lean` m out
  if (p.slopedGlass) {
    const sg = p.slopedGlass;
    for (let i = 0; i + 1 < roofSt.length; i++) {
      const a = roofSt[i], b = roofSt[i + 1], va = sideV(a, 1), vb = sideV(b, 1);
      const A0 = P(a.u, va), B0 = P(b.u, vb), A1 = P(a.u, va + vTrack * sg.lean), B1 = P(b.u, vb + vTrack * sg.lean);
      const ga = baseAt(a.u), gb = baseAt(b.u), u0 = (a.u - uRoot) / pitch, u1 = (b.u - uRoot) / pitch;
      F.poly("slopedGlass", [[A0[0], ga + sg.y0, A0[1]], [B0[0], gb + sg.y0, B0[1]], [B1[0], gb + sg.y1, B1[1]], [A1[0], ga + sg.y1, A1[1]]], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], [v[0] * vTrack, 0.6, v[1] * vTrack]);
      F.poly("slab", [[A1[0], ga + sg.y1, A1[1]], [B1[0], gb + sg.y1, B1[1]], [B0[0], gb + sg.y1, B0[1]], [A0[0], ga + sg.y1, A0[1]]], null, [0, 1, 0]);
    }
  }
  // peaked fabric canopies along the roof (Yas Marina): four-sided tents, one every `spacing` m
  if (p.tents) {
    const tn = p.tents, run = (roofSt[roofSt.length - 1].u - roofSt[0].u), n = Math.max(1, Math.round(run / tn.spacing)), w = run / n;
    for (let k = 0; k < n; k++) {
      const uc = roofSt[0].u + w * (k + 0.5), st = roofSt.reduce((a, s2) => (Math.abs(s2.u - uc) < Math.abs(a.u - uc) ? s2 : a));
      const v0 = st.v0 + (st.v1 - st.v0) * (1 - (tn.cover || 0.9)) / 2, v1 = st.v1 - (st.v1 - st.v0) * (1 - (tn.cover || 0.9)) / 2, vc = (v0 + v1) / 2;
      const y0 = roofAt(uc) + (tn.lift || 2.5), apex = [...P(uc, vc)], top = [apex[0], y0 + tn.peak, apex[1]];
      const C = [P(uc - w / 2 + 0.3, v0), P(uc + w / 2 - 0.3, v0), P(uc + w / 2 - 0.3, v1), P(uc - w / 2 + 0.3, v1)].map(([x, z]) => [x, y0, z]);
      for (let e = 0; e < 4; e++) { const A = C[e], B = C[(e + 1) % 4], mx = (A[0] + B[0]) / 2 - apex[0], mz = (A[2] + B[2]) / 2 - apex[1]; F.poly("tent", [A, B, top], [[0, 0], [1, 0], [0.5, 1]], [mx, 1, mz]); }   // (fabric: double-sided)
      // its mast
      const [mx0, mz0] = P(uc, vc); F.poly("column", [[mx0 - 0.2, roofAt(uc), mz0], [mx0 + 0.2, roofAt(uc), mz0], [mx0 + 0.2, top[1], mz0], [mx0 - 0.2, top[1], mz0]], null, [u[0], 0, u[1]]);
    }
  }
  // columns under the roof's pit-side edge (from the top of the garages up)
  if (p.columns) {
    const c = p.columns, r = (c.size || 0.45) / 2;
    for (let uu = Math.max(uMin, uRoot) + c.spacing / 2; uu < uMax; uu += c.spacing) {
      const st = roofSt.reduce((a, s2) => (Math.abs(s2.u - uu) < Math.abs(a.u - uu) ? s2 : a));
      const vv = sideV(st, 1) + vTrack * (ov.pit - 0.8), y0 = baseAt(uu) + (c.from || 0), y1 = roofAt(uu) - t;
      for (const [du, dv] of [[-r, -r], [r, -r], [r, r], [-r, r]].map((q, k, A) => [q, A[(k + 1) % 4]])) {
        const [ax0, az0] = P(uu + du[0], vv + du[1]), [ax1, az1] = P(uu + dv[0], vv + dv[1]);
        F.poly("column", [[ax0, y0, az0], [ax1, y0, az1], [ax1, y1, az1], [ax0, y1, az0]], null, [u[0] * (du[0] + dv[0]) + v[0] * (du[1] + dv[1]), 0, u[1] * (du[0] + dv[0]) + v[1] * (du[1] + dv[1])]);
      }
    }
  }
  // the blade: its top rising at the given angle from the roof to the tip; under it, clad down to the base block
  if (bl && !p.flat) {
    const st0 = stations.reduce((a, s2) => (Math.abs(s2.u - uRoot) < Math.abs(a.u - uRoot) ? s2 : a)), lo = st0.v0 - 0.5, hi = st0.v1 + 0.5;
    const g0 = baseAt(uRoot), baseB = g0 + (stations.find((s2) => s2.u >= uTip)?.baseTop || 11.5);
    const yRoot = g0 + rootH, yTip = g0 + bl.tip, d = bl.depth, run = uRoot - uTip;
    const S = (uu, vv, y) => { const [x, z] = P(uu, vv); return [x, y, z]; };
    F.poly("bladeTop", [S(uRoot, lo, yRoot), S(uTip, lo, yTip), S(uTip, hi, yTip), S(uRoot, hi, yRoot)], [[0, 0], [1, 0], [1, 4], [0, 4]], [0, 1, 0]);
    for (const vv of [lo, hi]) {
      const side = vv === lo ? -1 : 1, out = [v[0] * side, 0, v[1] * side];
      F.poly("fascia", [S(uRoot, vv, yRoot - t), S(uTip, vv, yTip - d), S(uTip, vv, yTip), S(uRoot, vv, yRoot)], [[0, 0], [bl.length, 0], [bl.length, 1], [0, 1]], out);
      F.poly("bladeSide", [S(uRoot, vv, baseB), S(uTip, vv, baseB), S(uTip, vv, yTip - d), S(uRoot, vv, yRoot - t)],
        [[run / 6, 0], [0, 0], [0, (yTip - d - baseB) / 6], [run / 6, (yRoot - t - baseB) / 6]], out);
    }
    F.poly("checker", [S(uTip, lo, baseB), S(uTip, hi, baseB), S(uTip, hi, yTip), S(uTip, lo, yTip)], [[0, 0], [(hi - lo) / 6, 0], [(hi - lo) / 6, (yTip - baseB) / 6], [0, (yTip - baseB) / 6]], [-u[0], 0, -u[1]]);
  }
  // the dark slab(s) from the data: a wedge (its roof slopes down away from the blade), checkered cladding
  for (const q of p.flat ? [] : darkParts) {
    const us = q.uv.map((w) => w[0]), vs = q.uv.map((w) => w[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    const g = baseAt(u0), yHi = g + q.h, yLo = g + Math.max(q.min + 4, q.h - (q.rh || 0) * 0.5);
    const S = (uu, vv, y) => { const [x, z] = P(uu, vv); return [x, y, z]; };
    const y = (uu) => yLo + ((uu - u0) / (u1 - u0 || 1)) * (yHi - yLo);
    const wall = (pa, pb, ua, ub, out, L) => F.poly("checker", [S(...pa, g), S(...pb, g), S(...pb, y(ub)), S(...pa, y(ua))], [[0, 0], [L / 6, 0], [L / 6, (y(ub) - g) / 6], [0, (y(ua) - g) / 6]], out);
    wall([u0, v0], [u1, v0], u0, u1, [-v[0], 0, -v[1]], u1 - u0); wall([u0, v1], [u1, v1], u0, u1, [v[0], 0, v[1]], u1 - u0);
    wall([u0, v0], [u0, v1], u0, u0, [-u[0], 0, -u[1]], v1 - v0); wall([u1, v0], [u1, v1], u1, u1, [u[0], 0, u[1]], v1 - v0);
    F.poly("roofTop", [S(u0, v0, y(u0)), S(u1, v0, y(u1)), S(u1, v1, y(u1)), S(u0, v1, y(u0))], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0]);
  }
  // the garages themselves: openings in front (with the facade), their insides apart (seen only from close by)
  // Each bay's depth from the building behind it (v0.49): the footprint from the garages' front to its back at the stations
  // over the bay – the narrowest of them, so nothing stands outside the building – less its back wall; of that the race
  // bay a car is worked in (garagespace.js bayDepths: built and seen from the lane), the rest the back area behind its
  // partition (not built: nothing of it is seen from the lane, and what is in it varies from race to race). v0.48 gave
  // every bay of a building 0.45 of its narrowest cross-section anywhere, at least 4 m – 4.0 m at all three circuits
  // measured, 1.7 m shorter than the car. depthFrom: "map footprint" (the map's own outline) or "made-up outline" (no
  // building on the map there – genericPitSpec's estimate, Monaco's PIT_LAYOUTS depth: an assumption).
  const bayFoot = (u0, u1) => {
    let sel = stations.filter((st) => st.u >= u0 - 1e-6 && st.u <= u1 + 1e-6);
    if (!sel.length) { const [a, b] = stationAt((u0 + u1) / 2); sel = [a, b]; }
    // (a station on the outline's very end slices it at a corner: no width – not the building's depth)
    if (sel.some((st) => st.v1 - st.v0 > 0.5)) sel = sel.filter((st) => st.v1 - st.v0 > 0.5);
    return { building: Math.min(...sel.map((st) => st.v1 - st.v0)), syn: sel.some((st) => st.syn) };
  };
  const FI = new Faces(), slots = [], inward = [-v[0] * vTrack, -v[1] * vTrack];
  let depth = 0;
  if (G > 0) {
    const fw = FW, hO = G - 0.55, ceil = hO + 0.35, out = outV(1), inv = [inward[0], 0, inward[1]];
    const at = (uu, d, y) => { const [x, z] = P(uu, frontV(uu) - vTrack * d); return [x, y, z]; };
    for (let k = 0; k < nGar; k++) {
      const u0 = plan ? plan[k].u0 : gStart + k * gp, u1 = plan ? plan[k].u1 : u0 + gp, a0 = u0 + fw / 2, a1 = u1 - fw / 2, fl = floorAt((u0 + u1) / 2);
      const foot = bayFoot(u0, u1), bd = p.garageDepth ? { inner: p.garageDepth, depth: p.garageDepth, back: 0, fits: null } : bayDepths(foot.building), depth = bd.depth;
      // front: the pillar at its start (and the last one at the run's end, or before a gap – the gap walled up to the top
      // of the openings), the lintel over the opening
      const next = plan ? plan[k + 1] : null, gapTo = next && next.u0 > u1 + 0.05 ? next.u0 : null;
      for (const [b0, b1] of k === nGar - 1 || gapTo != null ? [[u0 - fw / 2, a0], [a1, (gapTo ?? u1 + fw) - fw / 2]] : [[u0 - fw / 2, a0]]) F.poly("garFrame", [at(b0, 0, fl), at(b1, 0, fl), at(b1, 0, fl + G), at(b0, 0, fl + G)], null, out);
      F.poly("garFrame", [at(a0, 0, fl + hO), at(a1, 0, fl + hO), at(a1, 0, fl + G), at(a0, 0, fl + G)], null, out);
      F.poly("garFrame", [at(a0, 0, fl + hO), at(a1, 0, fl + hO), at(a1, 0.6, fl + hO), at(a0, 0.6, fl + hO)], null, [0, -1, 0]);
      // the rolled-up shutter in its box under the lintel
      F.poly("garShutter", [at(a0, 0.6, fl + hO - 0.4), at(a1, 0.6, fl + hO - 0.4), at(a1, 0.6, fl + hO), at(a0, 0.6, fl + hO)], null, out);
      F.poly("garShutter", [at(a0, 0.25, fl + hO - 0.4), at(a1, 0.25, fl + hO - 0.4), at(a1, 0.6, fl + hO - 0.4), at(a0, 0.6, fl + hO - 0.4)], null, [0, -1, 0]);
      // inside: floor, side walls, back wall, ceiling with two light strips
      FI.poly("garFloor", [at(a0, 0, fl + 0.01), at(a1, 0, fl + 0.01), at(a1, depth, fl + 0.01), at(a0, depth, fl + 0.01)], [[0, 0], [1, 0], [1, depth / 3], [0, depth / 3]], [0, 1, 0]);
      FI.poly("garWall", [at(a0, 0, fl), at(a0, depth, fl), at(a0, depth, fl + ceil), at(a0, 0, fl + ceil)], null, [u[0], 0, u[1]]);
      FI.poly("garWall", [at(a1, 0, fl), at(a1, depth, fl), at(a1, depth, fl + ceil), at(a1, 0, fl + ceil)], null, [-u[0], 0, -u[1]]);
      FI.poly("garBack", [at(a0, depth, fl), at(a1, depth, fl), at(a1, depth, fl + ceil), at(a0, depth, fl + ceil)], null, out);
      FI.poly("garCeil", [at(a0, 0.6, fl + ceil), at(a1, 0.6, fl + ceil), at(a1, depth, fl + ceil), at(a0, depth, fl + ceil)], null, [0, -1, 0]);
      // the fittings any F1 garage has, whoever's it is (a team's panels and equipment are the team layer's, garages.js,
      // in front of these): service panels along the back wall and a dark kick panel along the side walls up to
      // 1.2 m, steel beams across the ceiling. No equipment: which garages are in use isn't known
      FI.poly("garPanel", [at(a0, depth - 0.01, fl + 0.15), at(a1, depth - 0.01, fl + 0.15), at(a1, depth - 0.01, fl + 2.6), at(a0, depth - 0.01, fl + 2.6)], [[0, 0], [(a1 - a0) / 1.2, 0], [(a1 - a0) / 1.2, 1], [0, 1]], out);
      for (const [x, n] of [[a0 + 0.01, [u[0], 0, u[1]]], [a1 - 0.01, [-u[0], 0, -u[1]]]]) FI.poly("garKick", [at(x, 0.3, fl), at(x, depth - 0.02, fl), at(x, depth - 0.02, fl + 1.2), at(x, 0.3, fl + 1.2)], null, n);
      for (const d of [depth * 0.35, depth * 0.72]) FI.poly("garBeam", [at(a0, d - 0.15, fl + ceil - 0.02), at(a1, d - 0.15, fl + ceil - 0.02), at(a1, d + 0.15, fl + ceil - 0.02), at(a0, d + 0.15, fl + ceil - 0.02)], null, [0, -1, 0]);
      for (const q of [0.3, 0.7]) { const c0 = a0 + (a1 - a0) * q - 0.25, c1 = c0 + 0.5; FI.poly("garLight", [at(c0, 1.2, fl + ceil - 0.03), at(c1, 1.2, fl + ceil - 0.03), at(c1, depth - 0.8, fl + ceil - 0.03), at(c0, depth - 0.8, fl + ceil - 0.03)], null, [0, -1, 0]); }
      const [fx, fz] = P((u0 + u1) / 2, frontV((u0 + u1) / 2));
      slots.push({ k, u0, u1, uc: (u0 + u1) / 2, floor: fl, front: [fx, fz], along: [u[0], u[1]], inward, width: a1 - a0, height: hO, ceil, depth, bay: plan ? plan[k].bay : null,
        building: +foot.building.toFixed(2), inner: +bd.inner.toFixed(2), back: +bd.back.toFixed(2), depthFrom: p.garageDepth ? "facility" : foot.syn ? "made-up outline" : "map footprint" });
    }
    // (how far in the built garages reach – the race bays, to their back partition: scenery.js lowers the terrain under
    // them to that; the back areas behind aren't built, the building's own walls close them)
    depth = Math.max(0, ...slots.map((sl) => sl.depth));
  }
  // The pit wall (p.pitWall): along the garages, where the track's measured edge is (ctx.trackEdge: metres from a
  // point to the edge of the tarmac) – a concrete wall with the catch fence over it on the track side, and behind it a
  // raised walkway with a railing on the pit lane side (the mapped footway band; photo). Stands for the teams on it are
  // added with the teams (garages.js: wallAt) – on the pit lane's side of the wall, against it, open to the lane: the
  // railing is opened in front of each (openRail). (FIA Appendix O 2026 §7.9: the pit lane "separated by a pit wall and
  // signalling platform" from the straight; Autosport 2024-03-19: the stands "built along the top of the chemin de ronde
  // (wall-walk), against the fence between the pitlane and the main straight" – H.)
  let wallAt = null, wallDbg = null, wallFace = null, wallOut = null, wallFrom = null, railU = [], railBase = 0;
  const occupancy = [];   // what the wall and the paddock stand on (scene x, z): trees keep off it – it isn't the building replaced
  if (p.pitWall && ctx.trackEdge && G > 0) {
    const pw = p.pitWall, W = [];
    for (let uu = gStart; uu <= gEnd + 1e-6; uu += 3) {
      // out from the garages towards the track until the tarmac's edge – or a wall the map has before it (that is the
      // pit wall: Suzuka's mapped wall stands 2.5 m short of the edge; a second one drawn at the edge had stood behind it)
      let d = 4;
      // (a layout's own wall: along the fast lane's far side, `at` m out – Monaco – not at the track)
      if (pw.at) d = pw.at;
      else { while (d < 60) { const [x, z] = P(uu, frontV(uu) + vTrack * d); if (ctx.trackEdge(x, z) <= 0.3) break; d += 0.5; } if (d >= 60) continue; }
      const [x0, z0] = P(uu, frontV(uu)), [x1, z1] = P(uu, frontV(uu) + vTrack), db = ctx.barrierRay && !pw.at ? ctx.barrierRay(x0, z0, x1 - x0, z1 - z0, d) : Infinity;
      // (no wall mapped, but a fence just short of the tarmac – within 2 m: the pit wall's debris fence, which stands on
      // the wall (Autosport 2024-03-19: the stands "against the fence between the pitlane and the main straight"): our
      // wall's track face under it. v0.46: Interlagos' mapped fence ran 0.5–0.8 m short of the wall drawn at the edge,
      // through the stands' consoles – run/pitwall)
      const df = ctx.barrierRay && !pw.at && !(db > 5 && db < d - 0.5) ? ctx.barrierRay(x0, z0, x1 - x0, z1 - z0, d, "fence") : Infinity;
      W.push(db > 5 && db < d - 0.5 ? { u: uu, d: db - pw.thick / 2, mapped: true, edge: d } : df >= d - 2 && df < d - 0.2 ? { u: uu, d: df - 0.05, edge: d, fence: true } : { u: uu, d, edge: d });
    }
    // (mapped along most of the run: the map's wall is the pit wall – none is drawn over it; the lane's model and the
    // teams' stands use it)
    // (v0.46: wherever the map has it – four stations, 12 m, or more –, ours only across its gaps and past its ends (below):
    // Monza 2026's wall, mapped along ~13 % of the longer run (not 40 % as commit fc99e0f said), stood through three teams'
    // stands while ours was drawn at the edge beyond it – run/pitwall)
    const nMapped = W.filter((w) => w.mapped).length, mappedWall = W.length > 3 && nMapped >= 4;
    // (where the map's wall has a gap or stops short of the garages' ends – Silverstone 2024–25: the last team's stand had
    // no wall before the tarmac, v0.46 run/pitwall – ours, the same way out from the tarmac as the map's nearest station
    // has it: an estimate, said so in wallFrom)
    let own = 0, openings = 0;
    if (mappedWall) for (const w of W) if (!w.mapped) {
      const m = W.filter((q) => q.mapped).reduce((a, q) => (Math.abs(q.u - w.u) < Math.abs(a.u - w.u) ? q : a));
      w.d = w.edge - (m.edge - m.d); w.own = true; own++;
    }
    // (an opening in the map's wall narrower than the 3 m between stations – both ends mapped, the map's line missing
    // between them, looked for every 0.5 m: ours across it. Mexico City 2025: one at a team's stand, nothing between it
    // and the tarmac – run/pitwall)
    if (mappedWall && ctx.barrierRay) for (let i = 0; i + 1 < W.length; i++) {
      const a = W[i], b = W[i + 1]; if (!a.mapped || !b.mapped || b.u - a.u > 3.5) continue;
      for (let uu = a.u + 0.5; uu < b.u - 0.25; uu += 0.5) {
        const f = (uu - a.u) / (b.u - a.u), want = a.d + (b.d - a.d) * f + pw.thick / 2, [x0, z0] = P(uu, frontV(uu)), [x1, z1] = P(uu, frontV(uu) + vTrack);
        const db = ctx.barrierRay(x0, z0, x1 - x0, z1 - z0, want + 1.5);
        if (!(Math.abs(db - want) <= 1)) { a.openAfter = true; openings++; break; }
      }
    }
    // (the map's wall stands on the ground by the track – scenery.js barriersMesh: 0.9–1.4 m high from the track's
    // height (surfaceAt) –, the lane is laid level at the garages' floor: where the map's wall's top would be under
    // 0.9 m over the lane, ours on top of the lane's level along it. Mexico City 2025: at the Mercedes stand the track
    // lies so far under the lane that nothing stood between the seated people and the tarmac – run/pitwall)
    let low = 0;
    if (mappedWall && ctx.surfaceAt) for (const w of W) if (w.mapped) {
      const [x, z] = P(w.u, frontV(w.u) + vTrack * (w.d + pw.thick / 2)), top = ctx.surfaceAt(x, z) + 0.9;
      if (Number.isFinite(top) && top < floorAt(w.u) + 0.9) { w.low = true; low++; }
    }
    // (the walkway behind a mapped wall – the stands' platform – is the plain one: the map gives the wall, not what is
    // behind it. v0.45 drew none there and put the stands on the wall's track side, between it and the tarmac, the
    // wall between them and the pit lane – Silverstone, Suzuka, Melbourne…: v0.46 run/pitwall)
    // (1.7 m: a stand's 1.6 m deck – garages.js pitWallStand – and a little room either side of it, against the map's
    // wall wobbling about the line fitted to it; the plain walkway is 1.5 m and its stand stands 0.05 m over its edge)
    // (pw.beyond: a platform that deep BEYOND a mapped wall, on its track side – Spa: the lane reaches the wall itself, behind
    // it a concrete platform of 2 m and a second wall, then 3 m of grass and the track (the lap survey and the pit-lane
    // survey of 2026-11-27). The walkway on the lane's side of that wall – every other mapped wall's – ended the lane 1.7 m
    // short of it, 1.1 … 1.5 m inside the surveyed fast lane. Only where the platform and its wall stay short of the tarmac
    // all along; else the walkway as everywhere.)
    let beyond = mappedWall && pw.beyond > 0 ? pw.beyond : 0;
    if (beyond) for (const w of W) { const [x, z] = P(w.u, frontV(w.u) + vTrack * (w.d + 2 * pw.thick + beyond)); if (!(ctx.trackEdge(x, z) > 0.3)) { beyond = 0; break; } }
    const base = beyond ? -(pw.thick + beyond) : mappedWall ? 0 : pw.thick, walk = beyond || (mappedWall ? 1.7 : pw.walk), deckH = mappedWall ? PLAIN_PIT_WALL.deck : pw.deck;
    // (where the lane ends: the walkway's edge; with a platform beyond the wall, 0.1 m before the wall's own face)
    const laneEnd = beyond ? 0.1 : base + walk;
    if (W.length > 3) {
      // the wall's line smoothed (a wall is straight where the edge wobbles in the data), as a line across the lane – the
      // building's front plus the distance –, not the distance alone: where the front steps in or out, the wall doesn't
      // (a local straight-line fit, outliers dropped – pitlane.js fitLine: an earlier median with a bend limit dragged the
      // wall 6 m into the lane where the track runs at an angle to the building – Barcelona)
      const vS = fitLine(W.map((w) => [w.u, frontV(w.u) + vTrack * w.d]));
      const ptAt = (i, dd, y) => { const [x, z] = P(W[i].u, vS[i] - vTrack * dd); return [x, floorAt(W[i].u) + y, z]; };
      wallDbg = W.filter((_, i) => i % 8 === 0).map((w, k) => { const i = k * 8; return [Math.round(w.u), w.d, +((vS[i] - frontV(w.u)) * vTrack).toFixed(1)]; });
      // (the walkway's railing shares its mesh with the building's balustrades – balconies, a roof terrace – laid out
      // before it: openRail counts its pieces from here. v0.46 counted from the mesh's first quad: wherever the building
      // has balustrades – Suzuka, Silverstone – the opening fell that many pieces along the walkway and the last ones
      // weren't drawn at all; v0.47 run/stands)
      railBase = F.arr("rail").pos.length / 18;
      for (let i = 0; i + 1 < W.length; i++) {
        const o = [v[0] * vTrack, 0, v[1] * vTrack], io = [-o[0], 0, -o[2]];
        // wall (track face, top, pit face), fence above it – none over the map's own (a mapped station's d is its wall's
        // pit face: ours, where the map has none, stands out from there)
        // (… and the second wall, behind a platform beyond the map's: on the platform's track side)
        if (beyond || !mappedWall || W[i].own || W[i + 1].own || W[i].openAfter || W[i].low || W[i + 1].low) {
          const t0 = beyond ? -(2 * pw.thick + beyond) : mappedWall ? -pw.thick : 0;
          F.poly("pitWall", [ptAt(i, t0, 0), ptAt(i + 1, t0, 0), ptAt(i + 1, t0, pw.height), ptAt(i, t0, pw.height)], null, o);
          F.poly("pitWall", [ptAt(i, t0, pw.height), ptAt(i + 1, t0, pw.height), ptAt(i + 1, t0 + pw.thick, pw.height), ptAt(i, t0 + pw.thick, pw.height)], null, [0, 1, 0]);
          F.poly("fence", [ptAt(i, t0 + 0.05, pw.height), ptAt(i + 1, t0 + 0.05, pw.height), ptAt(i + 1, t0 + 0.05, pw.height + pw.fence), ptAt(i, t0 + 0.05, pw.height + pw.fence)], [[W[i].u / 2, 0], [W[i + 1].u / 2, 0], [W[i + 1].u / 2, pw.fence / 2], [W[i].u / 2, pw.fence / 2]], o);
        }
        // the walkway: deck, its edge to the pit lane, the railing (one quad a segment, in order: openRail)
        const w0 = base, w1 = base + walk;
        F.poly("walkway", [ptAt(i, w0, deckH), ptAt(i + 1, w0, deckH), ptAt(i + 1, w1, deckH), ptAt(i, w1, deckH)], null, [0, 1, 0]);
        F.poly("pitWall", [ptAt(i, w1, 0), ptAt(i + 1, w1, 0), ptAt(i + 1, w1, deckH), ptAt(i, w1, deckH)], null, io);
        // (in pieces of 0.5 m at most, each its share of the segment's texture: openRail leaves out whole pieces, and whole
        // 3 m segments had left the railing open up to 3.1 m past a stand's end with nothing in front – v0.47, Madrid
        // 2026, run/stands)
        const nR = Math.max(1, Math.ceil((W[i + 1].u - W[i].u) / 0.5)), a0 = ptAt(i, w1, deckH), a1 = ptAt(i + 1, w1, deckH), lerp = (f, y) => [a0[0] + (a1[0] - a0[0]) * f, a0[1] + (a1[1] - a0[1]) * f + y, a0[2] + (a1[2] - a0[2]) * f];
        for (let j = 0; j < nR; j++) {
          const f0 = j / nR, f1 = (j + 1) / nR;
          F.poly("rail", [lerp(f0, 0), lerp(f1, 0), lerp(f1, 1.1), lerp(f0, 1.1)], [[f0, 0], [f1, 0], [f1, 1], [f0, 1]], io);
          railU.push([W[i].u + (W[i + 1].u - W[i].u) * f0, W[i].u + (W[i + 1].u - W[i].u) * f1]);
        }
      }
      // the walkway's centre at u (for the teams' stands): [x, y, z], facing the pit lane – between two samples, between
      // their points (a team's box is anywhere along the wall, not only every 3 m)
      // (the face to the pit lane: thick + walk in from the track side; a mapped wall: the walkway in from its pit face)
      wallFace = (uu) => {
        let i = 0; while (i + 2 < W.length && W[i + 1].u < uu) i++;
        // (the line interpolated, then measured from the front here: the fronts step from one garage to the next, the
        // wall doesn't – v0.46, between two stations either side of a step the lane's end read up to 2 m off: Silverstone)
        const f = Math.max(0, Math.min(1, (uu - W[i].u) / (W[i + 1].u - W[i].u))), at = (k) => vS[k] - vTrack * laneEnd;
        return (at(i) + (at(i + 1) - at(i)) * f - frontV(uu)) * vTrack;
      };
      // (its face to the track – the map's wall: its pit face –, the same way: nothing generated stands between the
      // garages and it – map3d.js, the generated walls)
      wallOut = (uu) => {
        let i = 0; while (i + 2 < W.length && W[i + 1].u < uu) i++;
        const f = Math.max(0, Math.min(1, (uu - W[i].u) / (W[i + 1].u - W[i].u)));
        return (vS[i] + (vS[i + 1] - vS[i]) * f - frontV(uu)) * vTrack + (beyond ? 2 * pw.thick + beyond : 0);
      };
      wallAt = pw.stands === "upper" ? (uu, half = 0) => {
        // (the teams' stands upstairs – Monaco: in the first-floor room over the garages (UR), on its floor, against its
        // glazing, the people facing the lane. v0.36–v0.52 put a free deck 3.4 m up, 0.05–1.65 m out from the garages'
        // front with nothing under or behind it: in front of the openings' tops, under the building's first floor (G
        // 4.8 m) – floating, the user's report. Without a room (no upperRoom), none: there is nothing to stand on.)
        if (!UR) return null;
        // (with its half length: inside the room end to end)
        const q = gEnd - gStart > 2 * half + 0.2 ? Math.max(gStart + half + 0.1, Math.min(gEnd - half - 0.1, uu)) : (gStart + gEnd) / 2;
        // (straight along the glazing's chord over its length, not the building's axis: the garages' front – and the
        // glazing on it – bends a little from one garage to the next (the measured lane); on the axis a 5.4 m stand stood
        // up to 0.45 m out through the glass at one end and 0.5 m short of it at the other – Monaco 2025, Map3D.upperCheck.
        // And sloping with the floor along it – the lane's fall, ±0.035 m over a stand)
        const gl = (qq) => { const [x, z] = P(qq, frontV(qq) + vTrack * (UR.front - 0.05)); return [x, floorAt(qq) + UR.floor, z]; };
        const h = Math.max(half, 0.5), A = gl(q - h), B = gl(q + h), len = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, al = [(B[0] - A[0]) / len, (B[2] - A[2]) / len];
        let n = [-al[1], al[0]]; if (n[0] * v[0] * vTrack + n[1] * v[1] * vTrack < 0) n = [-n[0], -n[1]];   // (n: towards the lane)
        const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
        // (where the glass bends in behind the chord, the stand moves in by as much: its lane side never past the glass)
        let shift = 0; for (let t = -h; t <= h + 1e-6; t += 0.25) { const g = gl(q + t), dv = (g[0] - m[0]) * n[0] + (g[2] - m[2]) * n[1]; shift = Math.max(shift, -dv); }
        return { p: [m[0] - n[0] * shift, m[1], m[2] - n[1] * shift], out: [-n[0], -n[1]], along: al, slope: (B[1] - A[1]) / len, upper: true,
          room: { glass: 0.05 + shift, back: UR.front + UR.deep - shift, ceil: UR.h, balcony: UR.balcony.depth - UR.front + 0.05 + shift, balconyY: UR.top - UR.floor, rail: UR.balcony.rail } };
      } : (uu, half = 0) => {
        // (on the walkway, the pit lane's side of the wall – a mapped one too: v0.45 put it on that wall's track side,
        // between it and the tarmac, where 2.4 m were left, else none)
        const back = base + walk / 2;
        const walkAt = (q) => { let i = 0; while (i + 2 < W.length && W[i + 1].u < q) i++; const f = Math.max(0, Math.min(1, (q - W[i].u) / (W[i + 1].u - W[i].u))), a = ptAt(i, back, deckH), b = ptAt(i + 1, back, deckH); return { p: a.map((x, k) => x + (b[k] - x) * f), d: [b[0] - a[0], b[2] - a[2]] }; };
        const o0 = [-v[0] * vTrack, -v[1] * vTrack], C = walkAt(uu);
        // (along the wall there, not the building's axis: where the wall bends, a straight stand on the axis stood 0.2–0.4 m
        // into the lane at one end – Imola's run's end. With its half length: along the walkway's chord over its length,
        // halfway between that chord and the walkway's middle – where the wall kinks a stand along the line between two
        // stations still stood 0.38 m into the lane at one end: Madrid 2026, Cadillac, the track turning away at the run's
        // end; v0.46 run/pitwall)
        let p = C.p, d = C.d;
        if (half > 0) {
          // (how far the walkway's middle strays from the chord over [q − half, q + half]: a straight stand fits where it's
          // small. Where it doesn't – a kink sharper than a 1.6 m deck on a 1.5 m walkway can take – the stand moves along
          // the wall, up to 6 m, to the nearest place it fits: still opposite its box, give or take a garage; Madrid 2026)
          const stray = (q) => { const A = walkAt(q - half).p, B = walkAt(q + half).p, dx = B[0] - A[0], dz = B[2] - A[2], L = Math.hypot(dx, dz) || 1; let m = 0; for (let t = -half; t <= half + 1e-6; t += 0.5) { const P0 = walkAt(q + t).p; m = Math.max(m, Math.abs(((P0[0] - A[0]) * dz - (P0[2] - A[2]) * dx) / L)); } return m; };
          let q = uu, best = stray(uu);
          if (best > 0.1) for (let k = 1; k <= 12 && best > 0.1; k++) for (const sgn of [-1, 1]) { const qq = uu + sgn * k * 0.5, m = stray(qq); if (m < best - 1e-6) { best = m; q = qq; } if (best <= 0.1) break; }
          // (on the walkway end to end – its roof 0.15 m past either end of the deck, its step 0.5 m past the +u end: garages.js
          // pitWallStand: a box by the run's end had the stand off the walkway's last station – Zandvoort 2026 Cadillac, the
          // step 0.07 m past it; v0.47 run/stands)
          const qLo = W[0].u + half + 0.15, qHi = W[W.length - 1].u - half - 0.55; if (qLo <= qHi) q = Math.max(qLo, Math.min(qHi, q));
          const A = walkAt(q - half).p, B = walkAt(q + half).p, m = A.map((x, k) => (x + B[k]) / 2), Cq = walkAt(q).p; d = [B[0] - A[0], B[2] - A[2]]; p = [(m[0] + Cq[0]) / 2, Cq[1], (m[2] + Cq[2]) / 2];
        }
        const len = Math.hypot(d[0], d[1]) || 1, al = [d[0] / len, d[1] / len], sg = Math.sign(-al[1] * o0[0] + al[0] * o0[1]) || 1;
        return { p, out: [-al[1] * sg, al[0] * sg], along: al };
      };
      // (what the wall and its walkway stand on)
      { const strip = [...W.map((_, i) => ptAt(i, -0.3, 0)), ...W.map((_, i) => ptAt(i, base + walk + 0.3, 0)).reverse()].map(([x, , z]) => [x, z]); occupancy.push(strip); }
      const nFence = W.filter((w) => w.fence).length;
      wallFrom = mappedWall ? "the map's wall" + (beyond ? ` (the lane up to it; a platform of ${beyond} m and our wall beyond it)` : "") + (own ? ` (ours at ${own} of ${W.length} stations where it has none – estimate)` : "") + (openings ? ` (ours across ${openings} opening${openings > 1 ? "s" : ""} in it)` : "") + (low ? ` (ours over it at ${low} stations where it stands low under the lane)` : "") : (p.pitWallFrom || "drawn at the track's edge") + (nFence ? ` (under the map's fence at ${nFence} of ${W.length} stations)` : "");
    }
  }
  // The paddock behind the garages (p.paddock, for the years it was seen): awnings along the garages' back and a row
  // of hospitality units across the paddock street – neutral (which team's unit stands where isn't known). Each unit
  // stands level on its own ground (its floor at the highest point under it, a footing down to the lowest – a paddock
  // is rarely flat), not at the pit building's floor. One that would stand in a building of the map that stays, or
  // across a mapped road or path, isn't built (and said so in info): the map's neighbour stays, nothing is hidden to make
  // room for an estimate.
  let paddockInfo = null;
  // (estimated: only with the trial setting on, even on a permanent facility)
  if (p.paddock && ctx.trial !== false && (!p.paddock.years || (ctx.year && ctx.year >= p.paddock.years[0] && ctx.year <= (p.paddock.years[1] ?? 9999)))) {
    const pd = p.paddock, run0 = Math.max(uMin, uRoot) + pd.margin, run1 = uMax - pd.margin;
    const backV = (uu) => { const [a, b, f] = stationAt(uu); return sideV(a, -1) + (sideV(b, -1) - sideV(a, -1)) * f; };
    const XZ = (uu, d) => P(uu, backV(uu) - vTrack * d);
    const PB = (uu, d, y) => { const [x, z] = XZ(uu, d); return [x, baseAt(uu) + y, z]; };
    const back = [-v[0] * vTrack, 0, -v[1] * vTrack], front = [v[0] * vTrack, 0, v[1] * vTrack];
    // the map around it that stays: buildings other than the ones this facility replaces, roads and paths
    const others = (ctx.scene?.buildings || []).filter((b) => !ctx.parts.includes(b)).map((b) => ({ b, pts: ring(b, ctx.gf) })).filter((o) => o.pts.length >= 3);
    const ways = (ctx.scene?.lines || []).filter((l) => l.k === "road" || l.k === "path" || l.k === "rail").map((l) => ({ l, pts: l.pts.map(ctx.gf.xz) }));
    const clash = (poly) => {
      const o = others.find((x) => polysOverlap(poly, x.pts)); if (o) return `building ${o.b.name || o.b.cls || ""}`.trim();
      const w = ways.find((x) => lineThrough(x.pts, poly)); if (w) return `${w.l.sub || w.l.k} way`;
      return null;
    };
    const inset = (a0, a1, e0, e1, m = 0.3) => [XZ(a0 + m, e0 + m), XZ(a1 - m, e0 + m), XZ(a1 - m, e1 - m), XZ(a0 + m, e1 - m)];
    const skipped = [], placed = [];
    // awnings: a sloping canopy on posts, the length of the garages' back, its low edge at least 2.2 m over the ground
    for (let uu = run0; uu < run1 - 1; uu += 6) {
      const u1 = Math.min(run1, uu + 6);
      if (clash(inset(uu, u1, 0.1, pd.awning.d))) { skipped.push({ u: +uu.toFixed(1), what: "awning", why: clash(inset(uu, u1, 0.1, pd.awning.d)) }); continue; }
      const edge = (a) => { const [x, z] = XZ(a, pd.awning.d), y = Math.max(baseAt(a) + pd.awning.h - 0.8, ctx.groundAt(x, z) + 2.2); return [x, y, z]; };
      const e0 = edge(uu), e1 = edge(u1), lip = (q) => [q[0], q[1] - 0.6, q[2]];
      F.poly("awning", [PB(uu, 0, pd.awning.h), PB(u1, 0, pd.awning.h), e1, e0], null, [0, 1, 0]);
      F.poly("awning", [e0, e1, lip(e1), lip(e0)], null, back);
      occupancy.push([XZ(uu, 0), XZ(u1, 0), XZ(u1, pd.awning.d), XZ(uu, pd.awning.d)]);
    }
    // hospitality units: two storeys, a glass band upstairs, across the street from the garages
    let n = 0, shifted = 0;
    for (let uu = run0; uu + pd.unit.w <= run1; uu += pd.unit.w + pd.unit.gap) {
      // (the street's width is an estimate: where the map has the paddock's own lane or a building there, the unit moves
      // back beyond it – up to 16 m – before it's left out)
      const h = pd.unit.h, u1 = uu + pd.unit.w;
      let d0 = pd.street, why = clash(inset(uu, u1, d0, d0 + pd.unit.d));
      for (let sh = 1; why && sh <= 16; sh++) if (!clash(inset(uu, u1, pd.street + sh, pd.street + sh + pd.unit.d))) { d0 = pd.street + sh; why = null; shifted++; }
      const d1 = d0 + pd.unit.d;
      if (why) { skipped.push({ u: +uu.toFixed(1), what: "unit", why }); continue; }
      const corners = [XZ(uu, d0), XZ(u1, d0), XZ(u1, d1), XZ(uu, d1), XZ((uu + u1) / 2, (d0 + d1) / 2)];
      const gy = corners.map(([x, z]) => ctx.groundAt(x, z)).filter(Number.isFinite);
      const floor = Math.max(...gy), low = Math.min(...gy);
      const PU = (a, d, y) => { const [x, z] = XZ(a, d); return [x, floor + y, z]; };
      const box = (key, a0, a1, e0, e1, y0, y1, roof = true) => {
        F.poly(key, [PU(a0, e0, y0), PU(a1, e0, y0), PU(a1, e0, y1), PU(a0, e0, y1)], null, front);
        F.poly(key, [PU(a0, e1, y0), PU(a1, e1, y0), PU(a1, e1, y1), PU(a0, e1, y1)], null, back);
        F.poly(key, [PU(a0, e0, y0), PU(a0, e1, y0), PU(a0, e1, y1), PU(a0, e0, y1)], null, [-u[0], 0, -u[1]]);
        F.poly(key, [PU(a1, e0, y0), PU(a1, e1, y0), PU(a1, e1, y1), PU(a1, e0, y1)], null, [u[0], 0, u[1]]);
        if (roof) F.poly("unitRoof", [PU(a0, e0, y1), PU(a1, e0, y1), PU(a1, e1, y1), PU(a0, e1, y1)], null, [0, 1, 0]);
      };
      box("unitWall", uu, u1, d0, d1, 0, h);
      if (floor - low > 0.05) box("unitFooting", uu, u1, d0, d1, low - floor - 0.1, 0, false);
      // (the street side faces the garages)
      F.poly("unitGlass", [PU(uu + 0.6, d0 - 0.02, h * 0.55), PU(u1 - 0.6, d0 - 0.02, h * 0.55), PU(u1 - 0.6, d0 - 0.02, h - 0.6), PU(uu + 0.6, d0 - 0.02, h - 0.6)], null, front);
      F.poly("unitGlass", [PU(uu + 2, d0 - 0.02, 0.2), PU(u1 - 2, d0 - 0.02, 0.2), PU(u1 - 2, d0 - 0.02, 3), PU(uu + 2, d0 - 0.02, 3)], null, front);
      occupancy.push(corners.slice(0, 4));
      // (x, z of its centre; its floor, the lowest ground under it, and the pit building's floor there – for checking)
      placed.push([...XZ((uu + u1) / 2, (d0 + d1) / 2), floor, low, baseAt((uu + u1) / 2)].map((x) => +x.toFixed(2)));
      n++;
    }
    paddockInfo = { units: n, shifted, skipped, placed, estimated: true, basis: pd.basis || null };
  }
  const meshes = F.meshes((key) => facilityMaterial(key, p));
  // The railing opened in front of the teams' stands (garages.js teamLayer: spans [u0, u1] along the garages; [] closes
  // it): its segments over a span are left out of its index – a stand is open to its pit lane. → segments left out
  const railMesh = meshes.find((m) => m.name === "rail");
  const openRail = railMesh ? (spans = []) => {
    // (every quad of the mesh kept but the walkway's pieces over a span: its own from railBase on)
    const n = railMesh.geometry.attributes.position.count / 6, off = new Set();
    railU.forEach(([a, b], i) => { if (spans.some(([s0, s1]) => b > s0 && a < s1)) off.add(railBase + i); });
    const idx = []; for (let q = 0; q < n; q++) if (!off.has(q)) for (let k = 0; k < 6; k++) idx.push(q * 6 + k);
    railMesh.geometry.setIndex(off.size ? idx : null); return off.size;
  } : null;
  let interior = null;
  if (FI.m.size) { interior = new THREE.Group(); interior.name = "garageInteriors"; for (const m of FI.meshes((key) => facilityMaterial(key, p))) { m.castShadow = false; interior.add(m); } meshes.push(interior); }
  // a pod at one end (Suzuka's silver capsule): a long rounded body lying along the building, sticking out `out` m
  if (p.pod) {
    // (its width from the widest span within its length of that end: an outline can narrow right at the end)
    const pd = p.pod, down = pd.end === "downstream";
    const near = stations.filter((st) => (down ? uMax - st.u : st.u - uMin) <= pd.length);
    const st0 = near.reduce((a, st) => (st.v1 - st.v0 > a.v1 - a.v0 ? st : a)), wv = (st0.v1 - st0.v0) * (pd.width || 0.8), cv = (st0.v0 + st0.v1) / 2;
    const geo = new THREE.CapsuleGeometry(0.5, 1, 8, 24); geo.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(geo, facilityMaterial("pod", p));
    const uc = down ? uMax - pd.length / 2 + (pd.out || 0) : uMin + pd.length / 2 - (pd.out || 0), [x, z] = P(uc, cv);
    m.position.set(x, baseAt(uc) + (pd.y0 + pd.y1) / 2, z);
    m.scale.set(pd.length / 2, pd.y1 - pd.y0, wv);   // (the capsule geometry is 2 long with its rounded ends, 1 across)
    m.rotation.y = -Math.atan2(u[1], u[0]);
    m.name = "pod"; m.castShadow = true; m.receiveShadow = true;
    meshes.push(m);
    // its strip of windows along both sides
    for (const side of [1, -1]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), facilityMaterial("podWindow", p));
      const [bx, bz] = P(uc, cv + side * (wv / 2) * 0.93);
      band.position.set(bx, baseAt(uc) + pd.y0 + (pd.y1 - pd.y0) * 0.62, bz); band.scale.set(pd.length * 0.55, (pd.y1 - pd.y0) * 0.12, 0.6);
      band.rotation.y = -Math.atan2(u[1], u[0]); band.name = "podWindow";
      meshes.push(band);
    }
  }
  const footprint = [...stations.map((st) => P(st.u, st.v0)), ...stations.slice().reverse().map((st) => P(st.u, st.v1))];
  const ground = stations.map((st) => st.g);
  // where a point is along the garages (u) and how far out in front of them (off: towards the track)
  const project = (x, z) => { const uu = (x - ax.c[0]) * u[0] + (z - ax.c[1]) * u[1], vv = (x - ax.c[0]) * v[0] + (z - ax.c[1]) * v[1]; return { u: uu, off: (vv - frontV(Math.max(gStart, Math.min(gEnd, uu)))) * vTrack }; };
  // (for the pit lane across – map3d.js pitModel: the wall's face to the lane, metres out from the garages' front, and
  // the garages' floor height, both along the garages)
  // (the first-floor room, for the checks: its floor, ceiling, glazing and back wall at u – heights over the ground's 0,
  // metres out from the garages' front)
  const upperRoom = UR ? (uu) => ({ floor: floorAt(uu) + UR.floor, under: floorAt(uu) + G, ceil: floorAt(uu) + UR.ceil, glass: UR.front, back: -UR.deep, balcony: UR.balcony.depth, inRun: inGarages(uu) }) : null;
  const garages = slots.length ? { slots, pitch: gp, top: G, depth, upperRoom, gStart, gEnd, project, interior, wallAt, wallFace, wallOut, wallFrom, openRail, railU, floorAt, plan: plan ? { ...p.bays.meta, ...planInfo } : null } : null;
  return { meshes, footprint, occupancy, garages, top: Math.max(...stations.map((st) => roofAt(st.u))) + (bl ? bl.tip - Math.max(...prof.map((q) => q[1])) : 0),
    info: { length: +(uMax - uMin).toFixed(1), width: +Math.max(...stations.map((s2) => s2.v1 - s2.v0)).toFixed(1), garagePitch: +pitch.toFixed(2),
      profile: prof.map(([a, b2]) => [+(a - uMin).toFixed(1), +b2.toFixed(1)]), bladeRoot: rootH && +rootH.toFixed(1),
      paddock: paddockInfo, pitWall: !!wallAt, bays: planInfo, wallFrom, wallStations: wallDbg,
      heightFrom: parts.some((q) => q.guessed || q.b?.synthetic) ? p.heightFrom || "facility (the data only guessed it, or counted floors)" : "data", groundFall: +(Math.max(...ground) - Math.min(...ground)).toFixed(1), upstreamFirst } };
}

// Materials of the builders (per model: they're cheap; their textures are shared)
function facilityMaterial(key, p) {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1, ...o });
  if (key.startsWith("facade:")) {
    const name = key.slice(7), map = facadeTex(name, p, false), em = facadeTex(name, p, true);
    const m = std({ color: 0xffffff, map, roughness: 0.35, metalness: 0.15, emissive: em ? 0xffffff : 0x000000, emissiveMap: em });
    return lit(m, 0, 0.9);
  }
  switch (key) {
    case "panels": return std({ color: 0xffffff, map: panelTex(), roughness: 0.55 });
    case "roofTop": return std({ color: p.roofTop || "#5a5f65", map: roofTex(), roughness: 0.5, metalness: 0.35 });
    case "roofFlat": return std({ color: "#9a9ea2", roughness: 0.9 });
    case "underside": return std({ color: "#c7c9cb", roughness: 0.7 });
    case "fascia": return std({ color: 0xffffff, map: p.fascia === "fasciaWhite" ? fasciaWhiteTex() : fasciaTex(), roughness: 0.4, metalness: 0.2 });
    case "bladeTop": return std({ color: "#d9dcdf", roughness: 0.45, metalness: 0.3 });
    case "bladeSide": return std({ color: "#c9cdd1", map: panelTex(), roughness: 0.5, metalness: 0.2 });
    case "checker": return std({ color: 0xffffff, map: checkerTex(), roughness: 0.6 });
    case "checkerBand": return std({ color: 0xffffff, map: checkerBandTex(), roughness: 0.6 });
    case "slab": return std({ color: "#e4e5e3", roughness: 0.8 });
    // the garages: dark frames, a light epoxy floor, white walls and ceiling, light strips (lit day and night)
    case "pitWall": return std({ color: "#d9d9d4", roughness: 0.85 });
    case "fence": return std({ color: "#9aa3aa", roughness: 0.5, metalness: 0.4, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    case "walkway": return std({ color: "#7d8287", roughness: 0.9 });
    case "awning": return std({ color: "#202326", roughness: 0.8, side: THREE.DoubleSide });
    case "unitWall": return std({ color: "#3f4347", roughness: 0.6, metalness: 0.2 });
    case "unitRoof": return std({ color: "#55595d", roughness: 0.8 });
    case "unitFooting": return std({ color: "#6f7174", roughness: 0.95 });
    case "unitGlass": return lit(std({ color: "#2c3b45", roughness: 0.1, metalness: 0.3, emissive: "#ffd9a0" }), 0, 0.7);
    case "garFrame": return std({ color: "#33383d", roughness: 0.5, metalness: 0.3 });
    case "garShutter": return std({ color: "#5b6168", roughness: 0.45, metalness: 0.4 });
    case "garFloor": return std({ color: "#c9ccce", roughness: 0.35, metalness: 0.05 });
    case "garWall": return std({ color: "#eceeee", roughness: 0.8 });
    case "garBack": return std({ color: "#d6d9db", roughness: 0.8 });
    case "garCeil": return std({ color: "#f2f3f3", roughness: 0.9 });
    case "garPanel": { const m = std({ color: "#ffffff", roughness: 0.6, metalness: 0.2 }); m.map = panelTexture(); if (!m.map) m.color.set("#9aa0a6"); return m; }
    case "garKick": return std({ color: "#3a3e43", roughness: 0.7, metalness: 0.2 });
    case "garBeam": return std({ color: "#8f959b", roughness: 0.5, metalness: 0.5 });
    case "garLight": return std({ color: "#ffffff", emissive: "#fff6e8", emissiveIntensity: 1.0, roughness: 0.4 });
    case "rail": return std({ color: "#c7d3d8", roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 });
    // (a room's glazing seen through: the people and screens behind it – Monaco's first floor, upperRoom)
    case "roomGlass": return std({ color: "#a9c4cf", roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    case "column": return std({ color: "#eceeee", roughness: 0.5, metalness: 0.2 });
    // (no environment map in the scene: a strongly metallic surface would show black – brushed, light silver)
    case "pod": return std({ color: "#d7dce0", roughness: 0.35, metalness: 0.3 });
    case "podWindow": return lit(std({ color: "#1f2c34", roughness: 0.1, metalness: 0.3, emissive: "#ffd9a0" }), 0, 0.8);
    // (light and only a little metallic: with no environment map a mirror-like glass would show near black)
    case "slopedGlass": return lit(std({ color: "#9fbcc8", roughness: 0.25, metalness: 0.1, emissive: "#ffd9a0", side: THREE.DoubleSide }), 0, 0.6);
    case "tent": return std({ color: "#f4f3ef", roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
    default: return std({ color: "#cccccc" });
  }
}
// A garage's service panels: grey sheets 1.2 m wide, a seam between them, a socket box low on each (one repeat)
function panelTexture() {
  if (typeof document === "undefined") return null;   // (tests: no canvas)
  const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
  g.fillStyle = "#9aa0a6"; g.fillRect(0, 0, 64, 128);
  g.fillStyle = "#6b7177"; g.fillRect(0, 0, 2, 128); g.fillRect(0, 0, 64, 3);
  g.fillStyle = "#5a6066"; g.fillRect(40, 96, 14, 10);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const BUILDERS = { pitBuilding };

// ---------- model files ----------
// Static building models only: a self-contained GLB (glTF 2.0 binary, buffers and images embedded), checked before
// anything is decoded – the container (header length, 4-byte aligned chunks inside the file, the JSON chunk first),
// the JSON (an object, asset.version 2.x, its lists lists, every accessor inside its bufferView inside its buffer),
// no skins (skinned/animated models aren't supported: a building doesn't move), no extension that needs a decoder
// the app doesn't include (Draco, Meshopt, Basis – no outside decoders are loaded), and what it would take decoded:
// the file is at most 64 MB, but its images decoded and its vertex data are budgeted on their own (a 2 MB JPEG can be a
// 16384² texture: 1 GB). Limits for a detailed building: textures 256 MB decoded (e.g. sixteen 2048² with mipmaps),
// vertex and index data 160 MB, 3 million triangles. Returns null if fine, else the reason.
export const MODEL_LIMITS = { file: 64 * 1024 * 1024, textures: 256 * 1024 * 1024, geometry: 160 * 1024 * 1024, triangles: 3e6 };
const NEEDS_DECODER = ["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_meshopt_compression", "KHR_texture_basisu"];
const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, TYPE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
// width and height from a PNG or JPEG header (null: another format)
function imageSize(b) {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[12] === 0x49 && b[13] === 0x48) { const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); return [dv.getUint32(16), dv.getUint32(20)]; }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
      i += 2 + len;
    }
  }
  return null;
}
export function checkGlb(buf, limits = MODEL_LIMITS) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u8.byteLength < 20 || u8.byteLength > limits.file) return "size";
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) return "not a glTF 2 binary";
  if (dv.getUint32(8, true) !== u8.byteLength) return "header length doesn't match the file";
  let off = 12, J = null, BIN = null;
  while (off < u8.byteLength) {
    if (off + 8 > u8.byteLength) return "chunk header past the end";
    const clen = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (clen % 4) return "chunk length not 4-byte aligned";
    if (off + 8 + clen > u8.byteLength) return "chunk past the end";
    if (type === 0x4e4f534a) { if (J || off !== 12) return "JSON chunk not first / twice"; J = u8.subarray(off + 8, off + 8 + clen); }
    else if (type === 0x004e4942) { if (BIN) return "two binary chunks"; BIN = u8.subarray(off + 8, off + 8 + clen); }
    off += 8 + clen;
  }
  if (!J) return "no JSON chunk";
  let j; try { j = JSON.parse(new TextDecoder().decode(J)); } catch { return "bad JSON"; }
  if (!j || typeof j !== "object" || Array.isArray(j)) return "JSON isn't a glTF object";
  if (typeof j.asset?.version !== "string" || !/^2\.\d+$/.test(j.asset.version)) return "asset version isn't glTF 2.x";
  if (j.asset.minVersion && j.asset.minVersion !== "2.0") return "needs a newer glTF reader";
  for (const k of ["buffers", "bufferViews", "accessors", "meshes", "nodes", "materials", "textures", "images", "scenes", "skins", "animations", "extensionsRequired"]) if (k in j && !Array.isArray(j[k])) return `JSON ${k} isn't a list`;
  if ((j.skins || []).length) return "skinned model: static models only";
  const dec = (j.extensionsRequired || []).filter((x) => NEEDS_DECODER.includes(x));
  if (dec.length) return `compressed with ${dec.join(", ")}: needs a decoder the app doesn't include`;
  if ((j.buffers || []).some((b) => b?.uri)) return "external buffer";
  if ((j.images || []).some((im) => im?.uri && !im.uri.startsWith("data:"))) return "external image";
  const bufLen = (j.buffers || []).map((b, i) => (i === 0 && BIN ? Math.min(BIN.length, b?.byteLength ?? 0) : 0));
  if ((j.buffers || []).some((b, i) => !(b?.byteLength >= 0) || (i === 0 && b.byteLength > (BIN?.length ?? 0)))) return "buffer bigger than its binary chunk";
  for (const v of j.bufferViews || []) if (!v || !(v.buffer < bufLen.length) || (v.byteOffset || 0) + v.byteLength > bufLen[v.buffer]) return "bufferView past its buffer";
  let geometry = 0;
  for (const a of j.accessors || []) {
    const el = (COMP[a?.componentType] || 0) * (TYPE[a?.type] || 0);
    if (!el || !(a.count >= 0)) return "bad accessor";
    geometry += el * a.count;
    if (a.bufferView != null) {
      const v = j.bufferViews?.[a.bufferView]; if (!v) return "accessor without its bufferView";
      const stride = v.byteStride || el;
      if (a.count && (a.byteOffset || 0) + stride * (a.count - 1) + el > v.byteLength) return "accessor reads past its bufferView";
    }
  }
  if (geometry > limits.geometry) return `vertex data too big (${Math.round(geometry / 1048576)} MB)`;
  let tris = 0;
  for (const m of j.meshes || []) for (const p of m?.primitives || []) { if ((p.mode ?? 4) !== 4) continue; const a = j.accessors?.[p.indices ?? p.attributes?.POSITION]; tris += (a?.count || 0) / 3; }
  if (tris > limits.triangles) return `too many triangles (${Math.round(tris)})`;
  let tex = 0;
  for (const im of j.images || []) {
    let bytes = null;
    if (im?.bufferView != null) { const v = j.bufferViews[im.bufferView]; bytes = v.buffer === 0 && BIN ? BIN.subarray(v.byteOffset || 0, (v.byteOffset || 0) + Math.min(v.byteLength, 65536)) : null; }
    else if (im?.uri?.startsWith("data:")) { try { bytes = Uint8Array.from(atob(im.uri.slice(im.uri.indexOf(",") + 1, im.uri.indexOf(",") + 1 + 87384)), (c) => c.charCodeAt(0)); } catch { bytes = null; } }
    const [w, h] = (bytes && imageSize(bytes)) || [4096, 4096];   // (a format whose size isn't read here counts as 4096²)
    tex += w * h * 4 * (4 / 3);
  }
  if (tex > limits.textures) return `textures too big decoded (${Math.round(tex / 1048576)} MB)`;
  return null;
}
// Parsed models, shared by every placement (their resources marked shared). Each one is held (refs) by every build
// that asked for it – from the moment it asks, while it loads – and then by each placed copy until its world is
// disposed (the copy's userData.onDispose gives it back). Past MODEL_CACHE parsed models, only ones nobody holds are
// freed, oldest first: a model in use by the world on screen or by a build under way is never freed under it (with
// every one in use the cache holds more for a while). A failed load is dropped – only that load – and tried again.
const MODEL_CACHE = 6;
const models = new Map();   // file → { job: Promise<THREE.Object3D>, refs }
function evictModels() {
  for (const [f, e] of models) {
    if (models.size <= MODEL_CACHE) break;
    if (e.refs > 0) continue;
    models.delete(f); e.job.then(freeModel, () => {});
  }
}
function holdModel(file, read) {
  let e = models.get(file);
  if (!e) {
    e = { refs: 0, job: null };
    e.job = parseModel(file, read);
    models.set(file, e);
    e.job.catch(() => { if (models.get(file) === e) models.delete(file); });   // (only this load: a newer one stays)
  } else { models.delete(file); models.set(file, e); }   // most recently used last
  e.refs++;
  evictModels();
  let held = true;
  return { job: e.job, release() { if (!held) return; held = false; e.refs--; evictModels(); } };
}
// A pit building's upper storeys from a model file over the builder's own garage level (an entry's `upper`): the
// garages, their insides, the pit wall and everything the pit stops use stay the builder's; the model stands on them.
// The model's axes (or, with `turned`, the other way round): +Z into the building from the garage fronts (the paddock side), +X along the building, the origin on
// the ground at its plan's middle. Where: its garage front (upper.front m towards the track from the origin) on the
// built garages' front line; along, its middle at the built footprint's middle; its first slab's underside
// (upper.garageTop) on the garages' top – tilted along the building as the garages' floors rise or fall (a straight
// fit: the builder's floor follows the ground, a model is rigid). What the model covers beyond the built garage level –
// its ends, its back – gets plain ground-floor walls.
// Whether a file of upper.also stands in a season ({ from, to }, either may be missing; no season: the newest state).
export const upperAlsoIn = (a, year) => { const y = year || Infinity; return !((a.from && y < a.from) || (a.to && y > a.to)); };
// upper.seasons: [{ from, to, file, … }] – in those seasons the model is another file, with whatever else the entry gives
// for it (fill, span): the building as it stood then (Red Bull Ring before it was lengthened for 2026). The first whose
// seasons hold; without a season – the newest state – none of them: the entry's own file.
export const upperFor = (U, year) => {
  const s = year ? (U?.seasons || []).find((a) => upperAlsoIn(a, year)) : null; if (!s) return U;
  const { from, to, ...own } = s; return { ...U, ...own };
};
export function addUpper(g, r, root, U, also = []) {
  const G = r.garages, S = G?.slots || [];
  if (S.length < 2) throw new Error("upper model: no garages to stand on");
  // (upper.alongFronts: the model's long axis along the straight line through the garages' fronts, not along the builder's
  // own axis – the principal axis of every map part, which a building wider at one end pulls off its own front line. The
  // garages' fronts follow the map outline's edge whatever that axis is; a rigid model 376 m long turned half a degree from
  // them stands 1.6 m before the garages at one end and as far behind them at the other – Silverstone's Wing)
  let iw = S[0].inward, fit = null;
  if (U.alongFronts && S.length > 2) {
    // (…through the garages that stand on one line: a stretch of the outline set further out – Spa's roof reaches 3 m over
    // the lane along its middle 78 m, and the map draws it – is left out of the fit: the line through all of them, then
    // again through those within 1.5 m of it, twice)
    const a0 = [iw[1], -iw[0]], XY = S.map((sl) => [sl.front[0] * a0[0] + sl.front[1] * a0[1], sl.front[0] * iw[0] + sl.front[1] * iw[1]]);
    const lsq = (P) => { let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const [x, y] of P) { n++; sx += x; sy += y; sxx += x * x; sxy += x * y; } const k = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); return [k, (sy - k * sx) / n]; };
    let [k, c] = lsq(XY);
    for (let it = 0; it < 2; it++) { const res = XY.map(([x, y]) => y - k * x - c).sort((p, q) => p - q), med = res[Math.floor(res.length / 2)], keep = XY.filter(([x, y]) => Math.abs(y - k * x - c - med) < 1.5); if (keep.length >= 3 && keep.length > XY.length / 2) [k, c] = lsq(keep); }
    const l = Math.hypot(1, k);   // (the fronts' line: inward = k × along + c)
    fit = { a0, iw0: iw, k, c }; iw = [(iw[0] - k * a0[0]) / l, (iw[1] - k * a0[1]) / l];
  }
  const yaw = Math.atan2(iw[0], iw[1]), ax = [iw[1], -iw[0]];
  const sOf = ([x, z]) => x * ax[0] + z * ax[1], dOf = ([x, z]) => x * iw[0] + z * iw[1];
  let s0 = Infinity, s1 = -Infinity, dBack = -Infinity; for (const q of r.footprint) { const sv = sOf(q); s0 = Math.min(s0, sv); s1 = Math.max(s1, sv); dBack = Math.max(dBack, dOf(q)); }
  let f0 = S[Math.floor(S.length / 2)].front;
  // (…its front on that line, not on the middle garage's own front)
  if (fit) { const x = f0[0] * fit.a0[0] + f0[1] * fit.a0[1], y = f0[0] * fit.iw0[0] + f0[1] * fit.iw0[1], e = fit.k * x + fit.c - y; f0 = [f0[0] + fit.iw0[0] * e, f0[1] + fit.iw0[1] * e]; }
  const sc = (s0 + s1) / 2, dFront = dOf(f0);
  // (the floors along the building: a least-squares line through the garages' floors)
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const sl of S) { const x = sOf(sl.front) - sc; n++; sx += x; sy += sl.floor; sxx += x * x; sxy += x * sl.floor; }
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - m * sx) / n;
  // (upper.along: the model's middle that many metres along its +X from the built footprint's middle – a map outline
  // longer at one end than the building the model shows, Sakhir)
  const A = U.along || 0;
  const ox = f0[0] + ax[0] * (sc + A - sOf(f0)) + iw[0] * U.front, oz = f0[1] + ax[1] * (sc + A - sOf(f0)) + iw[1] * U.front, oy = a + m * A + G.top - U.garageTop;
  const holder = new THREE.Group(), tilt = new THREE.Group();
  // (upper.turned: a model made the other way round – its +Z to the pit lane, its +X against this frame's, Baku – is turned
  // half round about its origin, so its front still faces the lane and everything else here – front, depth, fills – is
  // in this frame as for any other)
  const own = root.clone(true); if (U.turned) own.rotation.y = Math.PI;
  holder.position.set(ox, oy, oz); holder.rotation.y = yaw; tilt.rotation.z = Math.atan(m); holder.add(tilt); tilt.add(own);
  // (also: more model files in the same frame – the same origin, the same turn: what stands on a roof deck changes with
  // the seasons, the building under it does not – upper.also, Red Bull Ring's marquees and its roof storey)
  for (const a of also) { const c = a.clone(true); if (U.turned) c.rotation.y = Math.PI; tilt.add(c); }
  // the ground floor the model stands over where the builder built none (model axes)
  const HL = U.length / 2, HD = U.depth / 2, xs = [s0 - sc - A, s1 - sc - A];
  for (const sl of S) { const x = sOf(sl.front) - sc - A; xs[0] = Math.min(xs[0], x - sl.width / 2); xs[1] = Math.max(xs[1], x + sl.width / 2); }
  // (upper.fillBack: the back of the part that needs a ground floor under it, in the model's z – a model whose rear
  // blocks come down to the ground themselves, Jeddah; without it the model's whole depth)
  const zb = dBack - dFront - U.front, FB = Number.isFinite(U.fillBack) ? U.fillBack : HD, boxes = [];
  if (FB - zb > 0.3) boxes.push([xs[0], xs[1], zb - 0.05, FB]);
  if (xs[0] + HL > 0.3) boxes.push([-HL, xs[0], -HD, FB]);
  if (HL - xs[1] > 0.3) boxes.push([xs[1], HL, -HD, FB]);
  if (U.fill === false) boxes.length = 0;   // (the model has its own ground floor there)
  if (boxes.length) {
    const wall = new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.85, metalness: 0.05 }), y0 = -3, y1 = U.garageTop;
    for (const [xa, xb, za, zc] of boxes) { const bx = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, y1 - y0, zc - za), wall); bx.position.set((xa + xb) / 2, (y0 + y1) / 2, (za + zc) / 2); bx.name = "upperFill"; tilt.add(bx); }
  }
  holder.updateMatrixWorld(true);
  holder.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  holder.name = "upperModel"; g.add(holder);
  const corner = (x, z) => [ox + ax[0] * x + iw[0] * z, oz + ax[1] * x + iw[1] * z];
  const box = new THREE.Box3().setFromObject(holder);
  const zBack = Number.isFinite(U.backTo) ? U.backTo : HD;
  // (upper.span: the model's own ends along this frame's +X, where it reaches further at one end than at the other –
  // Interlagos: the Operations Centre stands at the pit-entry end of the garages; without it ± length / 2)
  const [XA, XB] = Array.isArray(U.span) ? U.span : [-HL, HL];
  // (the footprint – the facility's cover against rain, the trees' keep-out – is the model and the garage level it stands
  // on: from the garages' front line where the model's own box begins behind it (Silverstone's Wing: its terrace edge is
  // on that line, its box 2.5 m in – rain fell into the garages' mouths), and over the built garages where the model is
  // the shorter – Red Bull Ring's building before its extension)
  const zF = -Math.max(HD, U.front), XA2 = Math.min(XA, xs[0]), XB2 = Math.max(XB, xs[1]);
  return { footprint: [corner(XA2, zF), corner(XB2, zF), corner(XB2, zBack), corner(XA2, zBack)], top: box.max.y, info: { upper: U.file, upperBase: +oy.toFixed(2), upperTilt: +(m * 100).toFixed(2), upperDrop: +(U.garageTop - G.top).toFixed(2), upperPast: [+(xs[0] + HL).toFixed(1), +(HL - xs[1]).toFixed(1), +(HD - zb).toFixed(1)],
    // (development: the first and the last garage's front against the model's front line – [metres along from the model's origin, metres behind (+) or before (−) the line])
    upperFronts: [S[0], S[S.length - 1]].map((sl) => [+(sOf(sl.front) - sOf([ox, oz])).toFixed(1), +(dOf(sl.front) - dOf([ox, oz]) + U.front).toFixed(2)]) }, origin: [ox, oz], inward: iw };
}
// A model file stood at a place given in scene coordinates (a listed grandstand's own model – stands.js `swaps`): the
// model's origin at (x, y, z), its +Z turned to the scene direction dir ([dx, dz]). Held as the facilities' models are
// (the same cache); given back when its world is disposed (dispose.js onDispose).
export async function modelAt(file, read, at) {
  const hold = holdModel(file, read);
  try {
    const root = await hold.job, holder = new THREE.Group();
    holder.add(root.clone(true));
    holder.position.set(at.x, at.y, at.z); holder.rotation.y = Math.atan2(at.dir[0], at.dir[1]);
    holder.updateMatrixWorld(true);
    holder.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    holder.userData.onDispose = () => hold.release();
    return holder;
  } catch (e) { hold.release(); throw e; }
}
function markShared(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.userData.shared = true;
    for (const m of [].concat(o.material || [])) { m.userData.shared = true; for (const t of texturesOf(m)) t.userData.shared = true; }
  });
}
export function texturesOf(m) { return Object.values(m).filter((x) => x && x.isTexture); }
function freeModel(root) {
  // (a model's parts share geometry, materials and textures: each freed once)
  const done = new Set(), once = (x) => { if (x && !done.has(x)) { done.add(x); x.dispose(); } };
  root.traverse((o) => { once(o.geometry); for (const m of [].concat(o.material || [])) { for (const t of texturesOf(m)) once(t); once(m); } });
}
async function parseModel(file, read) {
  const buf = await read(file);
  const bad = checkGlb(buf);
  if (bad) throw new Error(`model ${file}: ${bad}`);
  const ab = buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf;
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab, "", res, rej));
  const root = gltf.scene;
  let skinned = false; root.traverse((o) => { if (o.isSkinnedMesh) skinned = true; });
  if (skinned) { freeModel(root); throw new Error(`model ${file}: skinned model: static models only`); }
  markShared(root);
  // (a model's lit parts – windows with light behind them, lamps, screens, seats in a stand's coloured light: materials
  // named "…_lit" glow at night only, as the builders' own lit materials do (userData.nightE, switched in map3d
  // applyLighting))
  nightParts(root);
  return root;
}
export function nightParts(root) {
  // (the file's emissive colour is already multiplied by a strength up to 1 – the models' convention: only what is
  // brighter than that, lamps, takes its extras.nightStrength; everything else is lit at 1)
  root.traverse((o) => { for (const m of [].concat(o.material || [])) if (/_lit$/.test(m.name || "") && !m.userData.nightE) lit(m, 0, Math.max(1, Number.isFinite(m.userData.nightStrength) ? m.userData.nightStrength : 1)); });
  return root;
}

// Where a model file goes: position, rotation and scale from the entry (see the conventions above).
export function placement(m, gf, groundAt, bbox = null) {
  const [x, z] = gf.fromLL(m.anchor[0], m.anchor[1]);
  // north in scene axes at the anchor (the fitted frame is turned a little from north)
  const [nx, nz] = gf.fromLL(m.anchor[0] + 0.001, m.anchor[1]), nl = Math.hypot(nx - x, nz - z) || 1, N = [(nx - x) / nl, (nz - z) / nl], E = [-N[1], N[0]];
  const h = ((m.heading || 0) * Math.PI) / 180, d = [N[0] * Math.cos(h) + E[0] * Math.sin(h), N[1] * Math.cos(h) + E[1] * Math.sin(h)];
  const s = (UNITS[m.units || "m"] ?? NaN) * (m.scale ?? 1);
  if (!Number.isFinite(s) || s <= 0) throw new Error("bad model units/scale");
  let y = groundAt(x, z);
  if (m.ground === "lowest" && bbox) {
    // the lowest terrain under the model's footprint (bbox corners, rotated and scaled)
    const ry = Math.atan2(d[0], d[1]), c = Math.cos(ry), sn = Math.sin(ry);
    for (const [bx, bz] of [[bbox.min.x, bbox.min.z], [bbox.max.x, bbox.min.z], [bbox.max.x, bbox.max.z], [bbox.min.x, bbox.max.z]]) {
      const wx = x + (bx * c + bz * sn) * s, wz = z + (-bx * sn + bz * c) * s; y = Math.min(y, groundAt(wx, wz));
    }
  }
  if (!Number.isFinite(y)) throw new Error("no ground at the model");
  return { position: [x, y + (m.lift || 0), z], rotationY: Math.atan2(d[0], d[1]), scale: s };
}
// model.tilt: a long, level model beside a track that climbs is stood on the straight line fitted through the ground
// along its length – read on the line `z` m towards its +Z from its origin, its front wall –: its origin at that line's
// height, the whole model leaning along its length as the ground does. Nothing bends: a roof draped over every bump
// would wave, and the elevation data has a big stand's own bulk as a bump under it. (Red Bull Ring's Start-Ziel: the
// straight climbs 3.9 m along the west wing; placed level, one end stood 2.9 m in the air and the other 1 m under ground.)
export function tiltModel(holder, groundAt, z = 0, lift = 0) {
  const ry = holder.rotation.y, c = Math.cos(ry), s = Math.sin(ry);
  holder.rotation.y = 0; holder.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(holder), x0 = b.min.x - holder.position.x, x1 = b.max.x - holder.position.x;
  holder.rotation.y = ry; holder.updateMatrixWorld(true);
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = 0; k <= 12; k++) {
    const x = x0 + ((x1 - x0) * k) / 12, y = groundAt(holder.position.x + x * c + z * s, holder.position.z - x * s + z * c);
    if (Number.isFinite(y)) { n++; sx += x; sy += y; sxx += x * x; sxy += x * y; }
  }
  if (n < 2) return null;
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - m * sx) / n;
  holder.position.y = a + lift; for (const ch of holder.children) ch.rotation.z = Math.atan(m);
  holder.updateMatrixWorld(true);
  return { slope: m, y: a };
}
// model.drape: a long model on ground that is not level – every vertex is moved up or down by the terrain's height
// under it less the height under the anchor (y0), so its foot is on the ground all along: verticals stay vertical, the
// top follows the slope. For a wall along a street that climbs (Baku's Old City wall: 236 m, the ground under it rises
// 17 m – placed level, its west half stood under the ground and its east end 3.5 m in the air). The geometries become
// this placement's own (not the cache's shared ones) and are freed with the world.
// along ([[x, z] …], drape: { along }): a line in the model's own frame – its front edge. The ground is then read on that
// line, at the point of it nearest each vertex, not under the vertex: the model follows the ground along the line and keeps
// its own rise across it. For steps cut into a bank that the elevation data already holds – read under each vertex, the
// bank would be built twice (Interlagos' sector A: concrete steps on the bank beside the climb to the main straight).
export function drapeModel(holder, groundAt, y0, along = null) {
  holder.updateMatrixWorld(true);
  const v = new THREE.Vector3(), inv = new THREE.Matrix4();
  const line = Array.isArray(along) && along.length > 1 ? along : null, own = line ? new THREE.Matrix4().copy(holder.matrixWorld).invert() : null, q = new THREE.Vector3();
  const onLine = (p) => {
    q.copy(p).applyMatrix4(own); let bx = 0, bz = 0, bd = Infinity;
    for (let i = 0; i + 1 < line.length; i++) {
      const [x0, z0] = line[i], [x1, z1] = line[i + 1], dx = x1 - x0, dz = z1 - z0, k = Math.max(0, Math.min(1, ((q.x - x0) * dx + (q.z - z0) * dz) / (dx * dx + dz * dz || 1)));
      const x = x0 + dx * k, z = z0 + dz * k, d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; bx = x; bz = z; }
    }
    return q.set(bx, 0, bz).applyMatrix4(holder.matrixWorld);
  };
  holder.traverse((o) => {
    const src = o.isMesh && !o.isInstancedMesh && o.geometry?.attributes?.position; if (!src) return;
    const g = o.geometry.clone(); g.userData = { ...g.userData, shared: false };
    const arr = new Float32Array(src.count * 3); inv.copy(o.matrixWorld).invert();
    for (let i = 0; i < src.count; i++) {
      v.fromBufferAttribute(src, i).applyMatrix4(o.matrixWorld);
      const at = line ? onLine(v) : v, gy = groundAt(at.x, at.z); if (Number.isFinite(gy)) v.y += gy - y0;
      v.applyMatrix4(inv); arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z;
    }
    g.setAttribute("position", new THREE.BufferAttribute(arr, 3)); g.computeBoundingBox(); g.computeBoundingSphere(); o.geometry = g;
  });
  return holder;
}
function placeModel(root, m, gf, groundAt) {
  const obj = root.clone(true);
  let box = new THREE.Box3().setFromObject(obj);
  if (m.origin === "bbox") { const c = box.getCenter(new THREE.Vector3()); obj.position.set(-c.x, -box.min.y, -c.z); obj.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(obj); }
  const holder = new THREE.Group();
  holder.add(obj);
  const pl = placement(m, gf, groundAt, box);
  holder.position.set(...pl.position); holder.rotation.y = pl.rotationY; holder.scale.setScalar(pl.scale);
  holder.updateMatrixWorld(true);
  holder.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  if (m.drape) drapeModel(holder, groundAt, pl.position[1] - (m.lift || 0), m.drape.along || null);
  // its footprint on the ground (scene x, z): a footprint given with the entry ([lat, lon] corners, checked against the
  // real building), else the model's own box turned and scaled with it – a turned building's world box would take in
  // the empty ground at its corners (and the neighbours standing there)
  const footprint = m.footprint?.length >= 3 ? m.footprint.map(([la, lo]) => gf.fromLL(la, lo))
    : [[box.min.x, box.min.z], [box.max.x, box.min.z], [box.max.x, box.max.z], [box.min.x, box.max.z]].map(([x, z]) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(holder.matrixWorld); return [v.x, v.z]; });
  const wb = new THREE.Box3().setFromObject(holder);
  // (a start-lights gantry – model.lights: a mark where this app's five start lamps hang on it; with it in the scene
  // map3d.js builds no gantry of its own – two portals stood some metres apart, review of v0.70's Silverstone pictures)
  if (m.lights) {
    const L = m.lights, face = L.face < 0 ? -1 : 1, mk = new THREE.Object3D(); mk.name = "startLightPanel";
    mk.position.set(0, (L.y[0] + L.y[1]) / 2, L.z + face * 0.19); mk.userData = { h: L.y[1] - L.y[0], face, x0: box.min.x, x1: box.max.x };
    holder.add(mk); holder.updateMatrixWorld(true);
  }
  return { object: holder, footprint, top: wb.max.y };
}
// Where the five start lamps hang on a gantry model: on the face the entry names (model.lights: { y: [from, to] – the
// lamps' height –, z – the face they hang on –, face: 1 | −1 – the way they look along the model's +Z }), 1.4 m apart,
// over the track's middle (`centre` [x, z], the lap line's middle near the gantry) – kept on the beam, 3.6 m inside its
// ends. marker: the "startLightPanel" mark placeModel leaves. → { pos: five [x, y, z], yaw, h: a lamp box's height }
export function lampsOnModel(marker, centre = null) {
  marker.updateWorldMatrix(true, false);
  const e = marker.matrixWorld.elements, sc = Math.hypot(e[0], e[1], e[2]) || 1, O = [e[12], e[13], e[14]], X = [e[0] / sc, e[2] / sc], f = marker.userData.face;
  const x0 = marker.userData.x0 * sc, x1 = marker.userData.x1 * sc, lo = Math.min(x0 + 3.6, (x0 + x1) / 2), hi = Math.max(x1 - 3.6, (x0 + x1) / 2);
  const t = Math.max(lo, Math.min(hi, centre ? (centre[0] - O[0]) * X[0] + (centre[1] - O[2]) * X[1] : (x0 + x1) / 2));
  // (in the order the grid sees them from left to right – the reds come on in that order: on the model's −Z face the
  // model's +X is on the viewers' left)
  return { pos: [-2, -1, 0, 1, 2].map((i) => [O[0] + X[0] * (t + i * 1.4 * f), O[1], O[2] + X[1] * (t + i * 1.4 * f)]), yaw: Math.atan2((e[8] / sc) * f, (e[10] / sc) * f), h: Math.max(0.5, Math.min(1.6, marker.userData.h * sc - 0.1)) };
}

// ---------- the facilities of one circuit ----------
// The footprints ([lat, lon] corners) of this circuit's model entries that ask for level ground under them
// (model.level with model.footprint): scenery.js lays a yard there before anything is built (footing.js padPlan, force).
// level: "mid" – the yard at the middle height of the ground under it (a building on a real slope: cut and fill), marked
// `mid` on the footprint given back; level: true – at the low ground (the elevation model shows the building as a hill).
export function levelledFootprints({ venue = null, location = null, year = null, registry = FACILITIES } = {}) {
  return registry.filter((s) => s.model?.level && s.model.footprint?.length >= 3 && entryAt(s, venue, location) && !(year && s.years && (year < s.years[0] || (s.years[1] != null && year > s.years[1])))).map((s) => (s.model.level === "mid" ? Object.assign([...s.model.footprint], { mid: true }) : s.model.footprint));
}
// The map records a facility stands for: named ones (and, for a model file, within `within` m of its anchor);
// plus unnamed parts whose centre lies inside the built footprint (no doubles left standing in it).
// replaces: { names (regex), near: [lat, lon] and within (m) – only records that close to the point (the point inside
// the outline, or within that many metres of its edge); with near and no names, the records at the point; also: a
// second such rule, its records as well }.
export function selectReplaced(spec, buildings, gf, footprint = null, anchorXZ = null) {
  const r = spec.replaces || {};
  if (r.near) anchorXZ = gf.fromLL(r.near[0], r.near[1]);
  const reach = (b) => { const pts = ring(b, gf); return inPoly(anchorXZ[0], anchorXZ[1], pts) || near(anchorXZ[0], anchorXZ[1], pts, r.within || 0); };
  const named = buildings.filter((b) => b.kind !== "grandstand" && (r.names ? r.names.test(b.name || "") : !!r.near) && (!(r.within || r.near) || !anchorXZ || reach(b)));
  // (replaces.also: a second rule of the same kind – a model that stands for an unnamed block at its foot and a named
  // building some way off: Austin's tower with the stage under its canopy)
  if (r.also) for (const b of selectReplaced({ replaces: r.also }, buildings, gf, null, anchorXZ)) if (!named.includes(b)) named.push(b);
  if (!footprint) return named;
  const set = new Set(named);
  for (const b of buildings) {
    if (set.has(b) || b.kind === "grandstand" || b.name) continue;
    const c = centroid(ring(b, gf));
    if (inPoly(c[0], c[1], footprint)) set.add(b);
  }
  return [...set];
}

// A pit building for a circuit the registry has none for (19 of the 26): the map's buildings met along the measured pit
// lane on the side away from the track (pitlane.js garageLine) – or, where the map has none there, one made up on the
// line at a typical distance – built as the registry's are (garages along the lane, the pit wall, the teams' layer).
// Its look is a plain one (glass garage fronts, a white fascia): what the real building looks like isn't known here.
//   pit – START_DATA's measured pit lane; toScene([X, Y] feed decimetres) → [x, z]; toTrack(x, z) → [dx, dz]
//   trackEdge(x, z) → metres to the track's tarmac edge (negative on it): nothing is built on the track – a building met
//   that reaches it isn't the pit building (Monaco: the lane curves between stretches of track, the "garages' side"
//   points at the start straight in places), a made-up one that would isn't made
//   boxes – the circuit's measured pit boxes (pitorder.js PIT_BOXES: metres along the pit path): the garages run along
//   them (15 m on past the first and last), not the limiter lines' middle
// the plain pit wall (estimates): a 1.1 m concrete wall with a 3 m catch fence, a 1.5 m step behind it for the stands
export const PLAIN_PIT_WALL = { height: 1.1, thick: 0.5, fence: 3.0, walk: 1.5, deck: 0.3 };
// Venues whose signalling platform lies BEYOND the pit wall the map draws (beyond: its depth, m) – the wall code's pw.beyond.
// frontEnds: the building's front is carried on straight where the garages' run reaches past the outline's own face (frontV).
export const PIT_PLATFORMS = {
  7: { beyond: 2.1, frontEnds: true, src: "surveyed: the lane reaches the pit wall (13.2 … 12.2 m from the doors), behind it a platform of 2.0 … 2.2 m and a second wall, then grass to the track's edge line (carpilot venue/stands/spa_pitlane.json edition 2, 2026-11-27)" },
};
// Monaco (venue 22): the temporary pit building stands between the start/finish straight and the pit lane – the garages
// face the harbour side (Williams 2023: they "sit between the pit straight and pit lane"; FIA pit lane drawings 2025 V2,
// 2026 V1: the lane on the inside of the straight, pit entry between T17 and T18, the exit road along the straight to
// T1). The general rule – garages on the side away from the nearest track – flips along this lane (the Piscine section
// on the other side comes nearer and goes): here the side is the data's, to the right of the cars' way down the lane
// (the straight's side, checked against the measured path). v0.35 took that side for the outline only: the builder still
// faced the garages to the nearest track – the straight behind them, away from the lane – every car 22 m in front and
// never "in box"; fixed v0.36 (the spec carries its side, genericPitSpec → toTrack), checked from above against the
// 2025 race's stops (docs/research/monaco_pit.md).
// Several storeys (Williams: ground floor, a first floor with the pit wall gantry, a top floor for guests): 12 m high, an estimate. No pit wall at the track (there is none): a
// wall along the fast lane's far side, 11 m out from the garages (the F2 sheet's 6.8 m working area and equipment strip
// plus a fast lane – estimate), garages about half the usual width (Williams: "roughly half the width" – 5.5 m, an
// estimate), and the teams' stands on the first floor over their garages (Horner, Autosport 2016:
// "the pitwall is upstairs"). Widths and heights are estimates; no FIA drawing gives them.
export const PIT_LAYOUTS = { 22: { side: "right", front: 8, depth: 14, keepOff: 2, height: 11, pitch: 5.5, pitWall: { height: 1.2, thick: 0.6, fence: 2.6, walk: 0, deck: 0, at: 11, stands: "upper" },
  src: "FIA Monaco GP pit lane drawings 2025 V2 / 2026 V1; Williams 2023-05-23; Autosport 2016-05-29 – sizes estimated" } };
// The pit building's height where the map gives none (or only guessed one) – per venue, from docs/research/pitbuildings.md
// (v0.36): storeys as the sources say, the height published (est: false) or the storeys times a typical storey
// (est: true, said so in the info). Not used where the map has the building's measured height.
export const PIT_HEIGHTS = {
  152: { h: 19.5, est: false, src: "Las Vegas Grand Prix Plaza pit building: 16.5–22.6 m high (ENR, search snippet) – the middle of the range" },
  153: { h: 18.5, est: false, src: "Madring pit building: 3 floors, 18.5 m at most (official release, 2026)" },
  149: { h: 18, est: true, src: "Jeddah: 4 staggered storeys (Tilke) – 4 × ~4.5 m" },
  151: { h: 20, est: true, src: "Miami: garages + a three-storey Paddock Club on top (HOK, 2023) – ~18–22 m" },
  23: { h: 16, est: true, src: "Montréal Espace Paddock (FABG, 2019): 3 storeys + roof structure – ~15–17 m" },
  61: { h: 16, est: true, src: "Marina Bay pit building: 3 storeys (STB rental kit 2025) – ~15–18 m" },
  9: { h: 15, est: true, src: "COTA pit building: 3 storeys – 3 × ~5 m" },
  63: { h: 13, est: true, src: "Sakhir: partly 3, partly 2 storeys (pre-opening figures) – ~12–14 m" },
  7: { h: 10, est: true, src: "Spa pit building (2007): two storeys – ~9–11 m" },
  39: { h: 10, est: true, src: "Monza: 2 levels + roof terrace at ~10 m (research 2026-10-18; the GP's Paddock Club canopies on it: PIT_LOOKS) – ~9–10 m" },
  55: { h: 10, est: true, src: "Zandvoort main building: 2 storeys + roof deck – ~9–11 m" },
  144: { h: 9, est: true, src: "Baku temporary pit building: two storeys (2016 reports) – ~8–10 m" },
};
// What a venue's map-built pit building looks like where photos show it (merged into the generic spec's params):
// Monza's Palazzina Box (1989; research v039/research/monza_buildings.md §3.1): two storeys and a roof terrace (Il Giorno
// 2026-02-09 – H), the first floor's glazing leaning out over the pit lane against glare (dilei.it – H), a railing on
// the terrace and, every GP weekend, a long run of white tensile canopies on steel masts over it (Paddock Club – photos
// "Monza pitlane.jpg", Commons – H for the canopies, their size L). (The leaning glazing was tried with the slopedGlass
// band – Spielberg's – and left out: in the app it read as one dull slab over the first floor's glass ribbons.) Terrace ~10 m up, canopies to ~15–16 m (L–M). The
// map's 15.1 m for the building (Overture, no OSM height) reads as the building with its canopies – so the walls stop
// at the terrace (heightOverMap) and the canopies stand on it. Not the 2027 rebuild (an extra floor from Nov 2026).
// Monaco (v0.53, docs/research/monaco_pitwall.md): the teams' temporary modules as the photos show them (CC0, Commons,
// 2022-05-23 – none found for 2025/2026; Williams 2023 and Red Bull 2021 describe the same three floors): a garage storey
// ~4 m, the first floor glazed to the lane and standing ~1 m out over it on its slab (its soffit and checkered edge seen
// from the lane), the teams' pit wall in it ("built inside, directly above the garage" – Red Bull; "the first floor … is
// also shared with the pit wall gantry" – Williams), a balcony along the second floor ~2 m out with a railing (the team's
// banner on it), the roof's white band over it. Every size an estimate from the photos (people, forklifts – M).
const MONACO_ROOM = { slab: 0.3, h: 2.7, front: 1.0, deep: 3.0, balcony: { depth: 2.0, rail: 1.1 } };
export const PIT_LOOKS = {
  22: { facade: { pit: "monacoPit", paddock: "paddockPanels" }, upperRoom: MONACO_ROOM, overhang: { pit: 2.2, paddock: 0.5, end: 0.5 },
    src: "Monaco: garage storey, glazed first floor (the teams' pit wall), balcony, roof band – CC0 photos 2022; Red Bull 2021, Williams 2023 – sizes estimated" },
  39: { heightOverMap: true, roofRail: 1.1, tents: { spacing: 11.5, peak: 3.8, lift: 1.4, cover: 0.86 },
    src: "Monza: 2 storeys + roof terrace (Il Giorno 2026-02-09), GP-weekend canopies on it (Commons photos) – heights estimated" },
};
// The upper storeys' own model for a venue whose pit building has no entry of its own (genericPitSpec) – as an entry's
// `upper` (addUpper). fill: false – the model brings its own ground-floor ends (stair towers down to the ground).
export const PIT_UPPERS = {
  // (Melbourne: the 1995 pit building came down after the 2026 race; the new one is due for 2028 – the 2027 race runs
  // with new garages and a temporary Paddock Club, so until 2028 the builder's own building stays)
  10: { file: "mel_pit_upper.glb", garageTop: 5.5, front: 15, length: 270, depth: 30, from: 2028,
    src: "src/data/models/mel_pit_upper.glb – Albert Park's new pit building (Woods Bagot, due 2028), the storeys over the garages: two timber-framed floors under a roof of light grey metal sheets on a deep timber grid, a taller glazed box at the turn-1 end – made for this app (2026-11-19, second pass: the roof) from the published facts (14 garages, a timber structure: development.vic.gov.au, sport.vic.gov.au, woodsbagot.com, austadiums.com) and the published renderings compared by eye; 270 m long after the old building's map outline, every dimension an estimate; no outside asset, no logo or lettering" },
  63: { file: "bh_pit_upper.glb", garageTop: 5.0, front: 12.5, length: 318, depth: 25, along: 32,
    src: "src/data/models/bh_pit_upper.glb – Bahrain International Circuit pit building, the storeys over the garages (the Paddock Club's glazed lounge under twelve membrane tents, six sand-coloured blocks between them): made for this app (2026-11-18, first pass) from tensinet.com's project text (PTFE membrane roofs), pre-opening figures and Wikimedia Commons photos and aerial imagery compared by eye – 318 × 25 m, the map outline's main body (its northern 318 m: `along`), every height estimated; no outside asset, no logo or lettering" },
  23: { file: "mtl_pit_upper.glb", garageTop: 6.0, front: 15, length: 330, depth: 30,
    src: "src/data/models/mtl_pit_upper.glb – Circuit Gilles Villeneuve, the Espace Paddock (FABG, 2019) over the garages: a loge level open to the pit lane, a third level of terrace and glazed loges, white roof modules on timber beams and V-shaped white columns, a podium at the middle – made for this app (2026-11-19, second pass: 330 × 30 m as the building's one light-grey roof in aerial imagery and the map outline, 329.7 × 27 m – the first pass had read a row of hospitality tents beside it as its roof) from the published facts (docs/research/pitbuildings.md) and Wikimedia Commons photos compared by eye, nothing copied; every height estimated; no outside asset, no logo or lettering" },
  15: { file: "cat_pit_upper.glb", garageTop: 5.0, front: 13, length: 331.4, depth: 26, backTo: 25, maxDepth: 26, along: -12.4,
    src: "src/data/models/cat_pit_upper.glb – Circuit de Barcelona-Catalunya pit building, the storeys over the garages: a set-back glazed floor behind dark columns, the top terrace under its 2024 roof of six modules carrying solar panels, five stair towers on the paddock side, and – standing from the ground – the control tower (white with a red top) at the pit-entry end and a block at the other end – made for this app (2026-11-19) from the published facts (a large roof over the 6,000 m² terrace, 1,080 panels on the pit building's roof) and Wikimedia Commons photos and aerial imagery compared by eye, nothing copied; the garage row 293.4 m as the six roof modules in aerial imagery, every height and the control tower's size estimated; no outside asset, no logo or lettering" },
  49: { file: "sha_pit_upper.glb", garageTop: 5.6, front: 15, length: 337, depth: 30,
    src: "src/data/models/sha_pit_upper.glb – Shanghai International Circuit pit building, the storeys over the garages: one glazed floor (the Paddock Club) behind a balcony, a roof terrace with six planted squares – made for this app (2026-11-19, first pass) from the published wording (garages below, VIP suites above) and a 2018 satellite picture and Wikimedia Commons photos compared by eye; 337 m long between the two end towers, every height an estimate; no outside asset, no logo or lettering" },
  // (Austin: made with its +Z to the pit lane – `turned`. The cars' stops in the feed stand 15 m before the front of the
  // map's outline, so the garage doors are on that front, as built; the second version of the model (2026-11-21) is as
  // deep as the outline, 25.6 m, with its doors at z +12.8 – the first was 15.5 m deep and left 10 m of bare garage
  // level behind it.)
  9: { file: "cota_pit_upper_v2.glb", garageTop: 4.8, front: 12.8, length: 363, depth: 25.6, backTo: 18.2, turned: true,
    src: "src/data/models/cota_pit_upper_v2.glb – Circuit of the Americas pit building over the garages: a terrace with three rows of seats behind a glass rail, dark glazing set back, a third floor of balconies between white solid bays (stairs and lifts, every 52 m), a thick white roof slab with plant on it, a wider block at the north-west end and a glazed block with three flagpoles at the south-east end – its length (363 m) and joints after OpenStreetMap's outline and aerial imagery, Wikimedia Commons photos compared by eye, nothing copied; heights from shadows (roof 16–17 m), floor heights, balcony depths and the building's depth estimated; no outside asset, no logo or lettering" },
  // (Interlagos: made with its +Z to the pit lane – `turned`. This app builds the garages itself here (24 bays after the
  // FIA's pit lane drawing, their fronts 11 m from the cars' path in the pit lane): the map's outline stands about 10 m
  // nearer the track than that – its track-side edge 1 m from the path – and makes way. The model stands on the built
  // garages: its door line (z +9) on their fronts, its 23 garages and the link to the Operations Centre over the 24 built
  // bays (`along`: the middle of those is 6.35 m towards the pit entry from the model's origin). `span`: the Operations
  // Centre reaches 44.5 m past the garages at the pit-entry end. `fill: false`: behind the garages the model is a roof
  // over the paddock street and a strip with its own walls down to the falling ground; the Operations Centre has its own.
  // `platform`: the ground falls up to 10 m behind the garages (the real paddock stands on a platform over an 8 m retaining
  // wall): the terrain under the roofed street – as far back as the support strip's front, z −36 – is laid at the garages'
  // floor, so the street is level and the strip's walls (down to −10 m; the natural ground at its back was 9.9 m down at
  // the lowest) stand in ground that is never lower than it was.)
  // Spa-Francorchamps: made with its +Z to the pit lane (`turned`); its door line (z +11.75) on the built garage fronts – on
  // the line through those that stand on the door line (`alongFronts`): along the middle 78 m the map's outline, and with
  // it this app's garages, stands 3 m further out, under the model's roof and deck, which reach 5.2 m over the lane there.
  // The model reaches 12.4 m further at its La Source end (a low annexe) than at the other (`span`); the garage level is
  // cut to its depth (`maxDepth`: the map's outline takes in the stair towers behind). SPA_UPPER_PLACE
  7: { file: "spa_pit_upper.glb", garageTop: 4.8, front: 11.75, length: 312.7, depth: 23.5, maxDepth: 23.55, span: [-150.4, 162.3], along: -5.8, fill: false, turned: true, alongFronts: true,
    src: "src/data/models/spa_pit_upper.glb – Spa-Francorchamps' F1 pit building (2007) over the garages: a dark walkway deck 2.3 m out over the pit lane with tall pale posts at its edge, a glazed first floor, a white roof (9.45 m) – deck and roof 5.2 m out along the middle 78 m –, a dark-roofed south block, a glazed bay under a rising dark roof at the La Source end, five stair towers and a low annexe behind; made for this app (2026-11-26) after OpenStreetMap's outline, aerial imagery and one 2022 photograph compared by eye, nothing copied; every height, the south block's look, the paddock side estimated; no outside asset, no logo or lettering" },
  // Monza: the Palazzina Box (1989) as raced to 2026 – not the 2027 rebuild (no drawings). Made with its +Z to the pit lane
  // (`turned`), its door line (z +12.7) on the built garage fronts (`alongFronts`); a glazed drum stands at either end,
  // 6.5 m past the end wall (`span`: the model from drum to drum); the long white canopy on the terrace is a file of its
  // own (`also`) – it stands through the season. `along`: the garages this app builds follow the session's pit boxes – 58
  // bays of 4.07 m, 236 m, their middle 4.9 m further on than the map's building (230.4 m): the model stands at the map's
  // place, so the garage row runs 7.4 m on past its north end wall. MZA_UPPER_PLACE
  39: { file: "mza_pit_upper.glb", garageTop: 5.0, front: 12.7, length: 230.4, depth: 25.4, maxDepth: 25.45, span: [-126.5, 126.5], along: -4.9, fill: false, turned: true, alongFronts: true,
    also: [{ file: "mza_pit_canopy.glb" }],
    src: "src/data/models/mza_pit_upper.glb + mza_pit_canopy.glb – Monza's Palazzina Box (1989) over the garages: a sloped silver band, two rows of dark glass leaning out over the lane in silver mullions, a white steel sun-screen, the terrace at 10 m behind a glass rail, a glazed drum at either end; on the terrace the long white canopy (eaves 13 m, crown 15.5 m) – made for this app (2026-11-26) after OpenStreetMap's outline (230.4 × 25.4 m), aerial imagery and Commons photographs compared by eye, nothing copied; every height, the glass's lean, the drums' place, the paddock side and the canopy's size estimated; no outside asset, no logo or lettering" },
  // Zandvoort: the old pit building (its front 12 m one storey under a roof terrace, behind it two storeys with one long band
  // of dark glass under a white roof edge, 8.8 m), the control tower at its north end (a blue-green glazed drum in white
  // fins, a wood-clad top storey, 12.45 m), the six-bay block of 2024 beyond it (a dark box, a roof terrace under a timber
  // pergola), a tiled annexe at the south end – one file, made with its +Z to the pit lane (`turned`), its door line
  // (z +12.0) on the built garage fronts (`alongFronts`). The file of 2026-11-26 16:23 (the second issue: after Commons
  // photographs of 2018 and the circuit's two renders of 2024-01; the first had no photograph). A winners' podium frame
  // stands on the terrace south of the tower – its place after the 2020 extension is not confirmed. `span`: the turned
  // model's ends in this frame – the annexe at −X (the pit-entry end), the 2024 block at +X. `along`: the garages this app
  // builds follow the session's pit boxes (34 bays of 5.48 m, 186 m); the model stands at the map's place, its origin
  // 10.2 m along this frame's +X from the built garage level's middle. ZAN_UPPER_PLACE
  55: { file: "zan_pit_upper.glb", garageTop: 4.8, front: 12.0, length: 230.8, depth: 24.0, maxDepth: 24.05, span: [-123.55, 107.25], along: 10.2, fill: false, turned: true, alongFronts: true,
    src: "src/data/models/zan_pit_upper.glb – Zandvoort's pit building over the garages: the old block (a roof terrace over the one-storey front, two storeys behind with a long band of dark glass under a white roof edge, a railing, twelve bare flagpoles and two cabins on the roof, 8.8 m), a podium frame on the terrace, the control tower (a blue-green glazed drum in white fins, a wood-clad top storey 12.45 m, a penthouse, a mast), the 2024 block (six wide glazed bays, a parapet, a roof terrace under a timber pergola, a two-storey glazed part with a wood-clad cube), a tiled annexe – made for this app (2026-11-26, second issue) after OpenStreetMap's outline, the PDOK aerial picture, Commons photographs of 2018-11-03 (before the 2020 extension) and the circuit's two renders of 2024-01, all compared by eye, nothing copied; the present colour and doors of the 2020 front, the tower's top-storey cladding, the podium's place and the terrace's depth are estimates; no outside asset, no logo or lettering" },
  14: { file: "spo_pit_upper.glb", garageTop: 5.0, front: 9.0, length: 291, depth: 18, backTo: 43.3, along: -6.35, span: [-140, 184.5], fill: false, platform: 36, turned: true,
    src: "src/data/models/spo_pit_upper.glb – Interlagos pit building over the garages with the Operations Centre at its pit-entry end: a terrace with a glass rail and a glass awning, one cream membrane cone over each of the 23 garages, a white mast leaning out over the pit lane at every bay line, a flatter membrane over the paddock street, the support strip behind; the Operations Centre in pale concrete and grey-blue glass (its mural is not shown) – made for this app (2026-11-22) from this app's research notes, OpenStreetMap's outlines (279 × 52 m), aerial imagery (one cone every 12.1 m) and Wikimedia Commons photos compared by eye, nothing copied; published: 23 boxes of 216 m², a six-storey operations centre; every height estimated; no outside asset, no logo or lettering" },
  // (Mexico City: made with its +Z to the pit lane – `turned`. As at Austin the garage doors are on the front of the map's
  // outline – the cars' stops in the feed stand 13–14 m before it –, and the model's body is as deep as the outline's:
  // the model's pit-lane face (z +12.75) on the built garage front line. No maxDepth: the garage level follows the map's
  // outline behind, under the model's five stair cores and its deeper end blocks.)
  65: { file: "mex_pit_upper.glb", garageTop: 4.6, front: 12.75, length: 303.4, depth: 25.5, backTo: 29.25, turned: true,
    src: "src/data/models/mex_pit_upper.glb – Autódromo Hermanos Rodríguez pit building (2015) over the garages: a terrace with three rows of seats behind a band, large glazing, a thick white third-floor slab standing forward, a red flat roof with seven white blocks on it, five stair cores on the paddock side, the control tower at the pit-entry end – made for this app (2026-11-21) from this app's research notes, OpenStreetMap's outline (303 × 25.5 m), aerial imagery and Wikimedia Commons photos of the pits compared by eye, nothing copied; every height estimated (about 15 m to the roof); no outside asset, no logo or lettering" },
  // (Marina Bay: made with its +Z to the pit lane – `turned`; south of the garages it also brings a pavilion on stilts and a
  // stair tower, standing from the ground)
  61: { file: "sgp_pit_upper.glb", garageTop: 5.1, front: 12.25, length: 330.7, depth: 24.5, backTo: 15.75, maxDepth: 24.5, turned: true,
    src: "src/data/models/sgp_pit_upper.glb – Marina Bay's permanent F1 Pit Building (2008) over the garages: two floors of outward-leaning glass between mint and white bands, a sage flat roof with five hoods, the south end block under a roof sweeping up to 22.5 m, a glazed pavilion on steel stilts and a green stair tower south of it – its plan after OpenStreetMap's outline (300.7 × 24.5 m + the 30 m end block), the published facts (docs/research/pitbuildings.md: three storeys, columns 6 m apart) and Wikimedia Commons photos compared by eye, nothing copied; floor heights, the hoods and the pavilion's place estimated; no outside asset, no logo or lettering" },
  // (Baku: made with its +Z to the pit lane – `turned`)
  144: { file: "bak_pit_upper.glb", garageTop: 5.5, front: 13.5, length: 296, depth: 27, backTo: 19, maxDepth: 27, turned: true,
    src: "src/data/models/bak_pit_upper.glb – Baku City Circuit's temporary pit building on Neftchilar Avenue, over the garages: the Paddock Club floor behind a dark parapet and three rows of terrace seats, a deep canopy rising towards the track (white on top), a two-storey block at the west end and a three-storey one with a roof terrace at the east end (which end is the taller one is an estimate), five steel stair towers on the paddock side standing from the ground – its plan after OpenStreetMap's outline (296 × 27 m), Wikimedia Commons photos (2018 satellite picture, 2026 race) and a 2025 construction photo compared by eye, nothing copied; every height estimated; no outside asset, no logo or lettering" },
  149: { file: "jed_pit_upper.glb", garageTop: 5.2, front: 16, length: 280, depth: 32, fillBack: 8, backTo: 24,
    src: "src/data/models/jed_pit_upper.glb – Jeddah Corniche Circuit pit building, the storeys over the garages: one long building of two glazed floors behind balconies, thin white slabs running out to a point at each end, a roof terrace with seven planted pergolas, and eight cream box blocks a storey higher on the paddock side (these stand from the ground, behind the garages) – made for this app (2026-11-19, second pass) from the promoter's 2021 renderings (formula1.com, looked at only) and aerial imagery compared by eye, nothing copied; 280 m and four storeys published, every height and the numbers of blocks and pergolas estimated; no outside asset, no logo or lettering" },
  151: { file: "mia_pit_upper.glb", garageTop: 5.0, front: 21, length: 250, depth: 42, fillBack: 13, backTo: 33, from: 2023,
    src: "src/data/models/mia_pit_upper.glb – Miami International Autodrome, the Paddock Club over the team garages (2023): three club floors behind deep balconies, a roof club over the turn-1 end, a four-storey entrance frame and a wide stair on the stadium side – made for this app (2026-11-19) from hok.com's project text and renderings and aerial imagery compared by eye, nothing copied; 250 m long as the roof strip in aerial imagery, every height estimated; no outside asset, no logo or lettering" },
  // (Madring: the four pit buildings in one model – temporary BB, permanent B, the gap at IFEMA's Puerta Sur, permanent
  // A, temporary AA – its origin on Puerta Sur's axis and ON the garage front line: front 0, everything behind it)
  153: { file: "mad_pit_upper.glb", garageTop: 5.7, front: 0, length: 422, depth: 2, fillBack: 23.1, backTo: 23.1, along: -1.4, from: 2026,
    src: "src/data/models/mad_pit_upper.glb – Madring's four pit buildings over the garages in one model: the two permanent blocks (89 m each: four boxes, a core, four boxes – timber terraces behind glass rails on two floors, a thin dark roof, 18.5 m at most) and the two temporary ones (two storeys, white roofs – their look an estimate), the 100 m gap between them at IFEMA's Puerta Sur – made for this app (2026-11-19) from the official pit box drawing (madring.com: boxes 10.00 × 23.10 m, 5.60 m high, 29 of them in this order), an official rendering and aerial imagery compared by eye, nothing copied; floor heights and terrace depths estimated; no outside asset, no logo or lettering" },
  152: { file: "lv_pit_upper.glb", garageTop: 4.8, front: 16.6, length: 302.6, depth: 33.2, backTo: 22.2, fill: false, from: 2023,
    src: "src/data/models/lv_pit_upper.glb – Las Vegas Grand Prix Plaza pit building, the storeys over the garages: made for this app (2026-11-13) from published figures (1,000 × 100 ft, four levels, the 28,000 sq ft roof screen) and Wikimedia Commons photos of the 2025 race compared by eye, sized to the building as this app builds it (302.6 × 33.2 m, 40 garages, their top at 4.8 m) with a terrace behind – no outside asset, no logo or lettering" },
};
export function genericPitSpec({ venue, location, year, pit, toScene, toTrack, trackEdge = null, boxes = null, layout = null, registry = FACILITIES }) {
  if (!pit?.path?.length) return null;
  const yearOk = (s) => !(year && s.years && (year < s.years[0] || (s.years[1] != null && year > s.years[1])));
  if (registry.some((s) => s.kind === "pit-building" && entryAt(s, venue, location) && yearOk(s))) return null;
  const frame = pathFrame(pit.path.map(toScene)), lay = venue ? PIT_LAYOUTS[venue.key] : null;
  // (a venue with its own layout: the garages' side fixed – right or left of the cars' way down the lane)
  if (lay) toTrack = ((sg) => (x, z) => { const p = nearestOn(frame, x, z); return [p.nx * sg, p.nz * sg]; })(lay.side === "right" ? 1 : -1);   // (the frame's normal is its left: "away" from the garages)
  // (the run: the FIA drawing's garages where they're placed – garageplans.js –, else the measured boxes' run, else the
  // lane between its limiter lines)
  const [u0, u1] = layout?.bays?.length ? [Math.max(0, layout.bays[0].u0 - 3), Math.min(frame.len, layout.bays[layout.bays.length - 1].u1 + 3)]
    : boxes?.length ? [Math.max(0, Math.min(...boxes) - 15), Math.min(frame.len, Math.max(...boxes) + 15)] : garageRun(pit.limitOn, pit.limitOff, frame.len);
  return {
    id: "generic-pits", name: "pit building (map / estimate)", kind: "pit-building", venue: venue ? [venue.key] : [], loc: location ? [location] : [], years: null,
    status: "trial", builder: "pitBuilding",
    // (picked once – before the grandstands are built: scenery.js. A "grandstand" outline met on the garages' line is
    // the pit building mapped so – a stand can't stand where the garages are, metres from the lane (Sakhir: a 400 m
    // unnamed one along the lane on the garages' side; the Main Grandstand is across the straight): built as the pit
    // building, left out of the stands (b.asPitBuilding))
    pick(buildings, gf) {
      if (this.parts) return this.parts;
      // (along a ring's edges every 4 m: off the track by more than a metre)
      const clear = (rg) => !trackEdge || rg.every((a, i) => { const b = rg[(i + 1) % rg.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = 0; k < n; k++) if (trackEdge(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n) < 1) return false; return true; });
      const all = buildings.map((b) => ({ ring: ring(b, gf), ref: b })).filter((r) => r.ring.length >= 3), rings = all.filter((r) => clear(r.ring));
      const g = garageLine(frame, rings, toTrack, u0, u1);
      this.found = { front: g.front == null ? null : +g.front.toFixed(1), coverage: g.coverage, parts: g.parts.length, run: [Math.round(u0), Math.round(u1)] };
      // (diagnostics: what is beside the path on either side – the garages' side and the track's – development)
      const both = [];
      for (let uu = u0; uu <= u1 + 1e-6; uu += (u1 - u0) / 8) {
        const p0 = frame.at(uu), [gx, gz] = g.side(uu);
        for (const sgn of [1, -1]) { let best = null; for (const r of all) { const d = rayRing(p0.x, p0.z, gx * sgn, gz * sgn, r.ring); if (d < 40 && (!best || d < best.d)) best = { d, r }; } if (best) both.push([Math.round(uu), sgn > 0 ? "garage side" : "track side", +best.d.toFixed(1), best.r.ref.kind || "building", best.r.ref.name || "", best.r.ref.h ?? null, clear(best.r.ring)]); }
      }
      // (and how far the track's tarmac edge is from the path, towards it)
      const toEdge = [];
      if (trackEdge) for (let uu = u0; uu <= u1 + 1e-6; uu += (u1 - u0) / 8) { const p0 = frame.at(uu), [gx, gz] = g.side(uu); let d = null; for (let k = 0; k < 80; k++) { const x = p0.x - gx * k * 0.5, z = p0.z - gz * k * 0.5; if (trackEdge(x, z) <= 0) { d = k * 0.5; break; } } toEdge.push([Math.round(uu), d]); }
      this.found = { ...(this.found || {}), both, toEdge };
      // (diagnostics: what a longer ray meets first at a few stations – development, Map3D.debug().info)
      const far = garageLine(frame, rings, toTrack, u0, u1, { ...PICK, max: 60, step: (u1 - u0) / 6 });
      this.found.far = far.stations.map((st) => [Math.round(st.u), st.s == null ? null : +st.s.toFixed(1), st.ref ? `${st.ref.kind || "building"}:${st.ref.name || ""}` : null]);
      this.picked = g.parts;
      for (const b of g.parts) if (b.kind === "grandstand") { b.asPitBuilding = true; (this.found.stands ||= []).push(b.name || "(unnamed)"); }
      // (the FIA drawing's garages running on past the map's building: the building carried on to them, as deep as the
      // map's and as high – the map is older than the building (Zandvoort: six garages added towards Tarzan for 2024,
      // motorsport.com 2023-11; the map's outline stops short, and the last two teams' garages, Williams' and Sauber's,
      // had no bays – no team colours, no name boards). Not where it would stand on the track.)
      if (g.parts.length && layout?.bays?.length) {
        const uOf = (x, z) => { let best = 0, bd = Infinity; for (let uu = 0; uu <= frame.len; uu += 1) { const q = frame.at(uu), d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; best = uu; } } return best; };
        const us = g.parts.flatMap((b) => ring(b, gf).map(([x, z]) => uOf(x, z))), pmin = Math.min(...us), pmax = Math.max(...us);
        const hs = g.parts.map((b) => b.h).filter(Number.isFinite).sort((a, b) => a - b), h = hs.length ? hs[hs.length >> 1] : GENERIC.height;
        const front = g.front ?? GENERIC.front, ext = [];
        if (u0 < pmin - 4) ext.push([u0, pmin + 1]);
        if (u1 > pmax + 4) ext.push([pmax - 1, u1]);
        const o = gf.xz([0, 0]), added = [];
        for (const [a, b] of ext) {
          const out = genericOutline(frame, g.side, a, b, front, Math.min(GENERIC.depth, 14), 4);
          if (!clear(out)) { added.push({ run: [Math.round(a), Math.round(b)], made: false, why: "on the track" }); continue; }
          g.parts.push({ pts: out.map(([x, z]) => [x - o[0], o[1] - z]), h, min: 0, synthetic: true, extension: true }); added.push({ run: [Math.round(a), Math.round(b)], made: true });
        }
        if (added.length) this.found.extended = added;
      }
      if (g.parts.length) return (this.parts = g.parts);
      // (none on the line: one made up, its outline back in the map's own metres – gf.xz turned round)
      const o = gf.xz([0, 0]), out = lay ? layoutOutline(frame, g.side, u0, u1, lay, trackEdge) : genericOutline(frame, g.side, u0, u1);
      if (!clear(out)) { this.found.madeUp = "not made: it would stand on the track"; return (this.parts = []); }
      this.found.madeUp = true;
      return (this.parts = [{ pts: out.map(([x, z]) => [x - o[0], o[1] - z]), h: lay?.height ?? (venue && PIT_HEIGHTS[venue.key]?.h) ?? GENERIC.height, min: 0, synthetic: true }]);
    },
    params: {
      // the garages along the run where the boxes are (the path's points at its ends)
      garageRange: [[frame.at(u0).x, frame.at(u0).z], [frame.at(u1).x, frame.at(u1).z]],
      // estimates (no source for any one circuit): garages 8.5 m wide, 8 m high where the map has no height
      height: lay?.height ?? (venue && PIT_HEIGHTS[venue.key]?.h) ?? GENERIC.height, ...(!lay && venue && PIT_HEIGHTS[venue.key] ? { heightFrom: (PIT_HEIGHTS[venue.key].est ? "estimate: " : "") + PIT_HEIGHTS[venue.key].src } : {}), garagePitch: lay?.pitch ?? GENERIC.pitch, plate: 0.6, overhang: { pit: 0.5, paddock: 0.5, end: 0.5 },
      facade: { pit: "pitGlass", paddock: "paddockPanels" }, roofTop: "#8e9196", fascia: "fasciaWhite",
      // (an upper-storey model no deeper than the map's outline – one drawn together with what stands behind it, Barcelona's
      // 86 m – limits the building to its own depth: upper.maxDepth)
      ...(venue && PIT_UPPERS[venue.key]?.maxDepth && !(year && PIT_UPPERS[venue.key].from && year < PIT_UPPERS[venue.key].from) ? { maxDepth: PIT_UPPERS[venue.key].maxDepth } : {}),
      // the pit wall at the track's edge with the catch fence over it, a narrow step behind for the teams' stands
      // (a venue whose signalling platform lies beyond the map's pit wall – PIT_PLATFORMS)
      pitWall: lay?.pitWall || (venue && PIT_PLATFORMS[venue.key] ? { ...PLAIN_PIT_WALL, beyond: PIT_PLATFORMS[venue.key].beyond } : PLAIN_PIT_WALL),
      ...(venue && PIT_PLATFORMS[venue.key]?.frontEnds ? { frontEnds: true } : {}),
      ...(lay ? { pitWallFrom: "estimate (Monaco: a wall along the fast lane, no pit wall at the track)" } : venue && PIT_PLATFORMS[venue.key] ? { pitWallFrom: PIT_PLATFORMS[venue.key].src } : {}),
      ...(venue && PIT_LOOKS[venue.key] ? { ...PIT_LOOKS[venue.key], lookFrom: PIT_LOOKS[venue.key].src } : {}),
    },
    ...(lay ? { layout: lay.src, toTrack } : {}),
    ...(venue && PIT_UPPERS[venue.key] && !(year && PIT_UPPERS[venue.key].from && year < PIT_UPPERS[venue.key].from) ? { upper: PIT_UPPERS[venue.key] } : {}),
  };
}
// the nearest point of a path frame (its normal there)
function nearestOn(frame, x, z) { let best = null, bd = Infinity; for (let u = 0; u <= frame.len; u += 2) { const p = frame.at(u), d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } } return best; }
// a building of a venue's own layout along the lane: `front` m from the path, as deep as `depth` or up to `keepOff` m short
// of the track's tarmac behind it (the straight), every 5 m
function layoutOutline(frame, side, u0, u1, lay, trackEdge) {
  const near = [], far = [];
  for (let u = u0; ; u = Math.min(u1, u + 5)) {
    const p = frame.at(u), [gx, gz] = side(u);
    let d = lay.front + lay.depth;
    if (trackEdge) for (let k = lay.front; k <= lay.front + lay.depth; k += 0.5) if (trackEdge(p.x + gx * k, p.z + gz * k) < lay.keepOff) { d = k - 0.5; break; }
    // (where the track comes too near for a garage 5 m deep – the lane's ends by the straight – the building stops)
    if (d >= lay.front + 5) { near.push([p.x + gx * lay.front, p.z + gz * lay.front]); far.push([p.x + gx * d, p.z + gz * d]); }
    if (u >= u1) break;
  }
  return [...near, ...far.reverse()];
}

// opts: { scene, gf, groundAt, location, year, toTrack, trial (setting on), readModel(file) → bytes,
// isCurrent() → false once the result would land in a world that's gone }. Returns the contract, plus `info`
// (one line per facility: built how, or why not), or null when no longer current (everything made is freed).
export async function buildFacilities(opts) {
  const own = { group: new THREE.Group(), holds: new Set() };
  // (whatever happens – not current any more, an error – what was made is freed and the models it holds given back)
  const free = () => { disposeGroup(own.group); for (const h of own.holds) h.release(); own.holds.clear(); };
  try { const r = await facilitiesFor(opts, own, free); if (!r) free(); return r; }
  catch (e) { free(); throw e; }
}
async function facilitiesFor({ scene, gf, groundAt, surfaceAt = null, trackEdge = null, barrierRay = null, location, venue = null, year, toTrack, alongTrack = null, trial = true, readModel = null, isCurrent = () => true, registry = FACILITIES, bays = null }, own) {
  const group = own.group; group.name = "facilities";
  const skip = new Set(), zones = [], spots = [], info = [];
  for (const spec of registry) {
    // (by the session's venue – F1's circuit key –, not the Grand Prix's name; entries without venue keys by Location)
    if (!entryAt(spec, venue, location)) continue;
    if (year && spec.years && (year < spec.years[0] || (spec.years[1] != null && year > spec.years[1]))) { info.push({ id: spec.id, how: "skipped", reason: "year" }); continue; }
    if (spec.status !== "permanent" && !trial) { info.push({ id: spec.id, how: "off" }); continue; }
    let made = null, how = null, reason = null;
    // (the upper storeys' own model over the builder's garages – `upper`: read first; without it the builder builds the
    // whole building as before)
    // (upper.from: the model from that season on – before it the builder's own building; upper.also: [{ file, from, to }] –
    // more files in the model's frame, each in its seasons only (without a season: the newest state); one that does not
    // load is left out)
    // (upper.seasons: another file in some seasons – upperFor; upper.trial: on an entry that is itself verified
    // (`permanent`) the model is still a trial – with the setting off the builder's whole building stands, as before it had one)
    let upperRoot = null, upperHold = null; const also = [], U = upperFor(spec.upper, year);
    if (U?.file && spec.builder && readModel && !(year && U.from && year < U.from) && !(U.trial && !trial)) {
      const hold = holdModel(U.file, readModel); own.holds.add(hold);
      try { upperRoot = await hold.job; if (!isCurrent()) return null; upperHold = hold; } catch (e) { reason = e.message; own.holds.delete(hold); hold.release(); }
      if (upperRoot) for (const a of U.also || []) {
        if (!upperAlsoIn(a, year)) continue;
        const h = holdModel(a.file, readModel); own.holds.add(h);
        try { const root = await h.job; if (!isCurrent()) return null; also.push({ file: a.file, root, hold: h }); } catch (e) { own.holds.delete(h); h.release(); }
      }
    }
    // a model file first, the builder as its fallback
    if (spec.model?.file && readModel) {
      const hold = holdModel(spec.model.file, readModel);
      own.holds.add(hold);
      try {
        const root = await hold.job;
        if (!isCurrent()) return null;
        made = placeModel(root, spec.model, gf, groundAt); how = "model";
        // the placed copy holds the model from now on: given back when its world is disposed (dispose.js)
        own.holds.delete(hold); made.object.userData.onDispose = () => hold.release();
      } catch (e) { reason = e.message; own.holds.delete(hold); hold.release(); }
    }
    if (!made && spec.builder) {
      try {
        // (an entry made for this session's circuit picks its own map buildings – genericPitSpec)
        const parts = spec.pick ? spec.pick(scene.buildings, gf) : selectReplaced(spec, scene.buildings, gf);
        if (!parts.length) throw new Error("its map buildings aren't in the data");
        // (every F1 pit lane has a pit wall along the track's edge: a pit building whose entry gives none gets the plain one
        // – its line from the measured edge, its size an estimate, said so in the info)
        let params = spec.kind === "pit-building" && !spec.params?.pitWall ? { ...(spec.params || {}), pitWall: PLAIN_PIT_WALL, pitWallFrom: "estimate (plain wall)" } : spec.params || {};
        // (the FIA drawing's garages for this event, placed along the pit lane – garageplans.js: the pit building's bays)
        if (spec.kind === "pit-building" && bays?.list?.length) params = { ...params, bays };
        // (under an upper model the builder stops at the garages' top: no storeys, balconies or eaves of its own – nor its
        // leaning glass or columns: Red Bull Ring's glass band stood on under the model, and in the seasons of the shorter
        // building – up to 2025 – it hung in the open past the model's end)
        // (upper.maxDepth on an entry: the garage level no deeper than that from its pit-lane side – only under the model)
        // (upper.flat: the builder's every part stops there too, whatever height the map gives it – pitBuilding p.flat)
        if (upperRoot) params = { ...params, height: (GARAGE_TOP[params.facade?.pit] || 4.8) + 0.25, plate: 0.25, overhang: { pit: 0.05, paddock: 0.05, end: 0.05 }, balconies: [], roofRail: 0, tents: null, slopedGlass: null, columns: null, ...(U.maxDepth ? { maxDepth: U.maxDepth } : {}), ...(U.flat ? { flat: true } : {}) };
        // (an entry with its own side of the lane – a venue's layout, genericPitSpec – builds its garages facing that way: the
        // nearest track is not always the lane's side – Monaco, the straight behind the garages had them face away from the
        // lane, every car 22 m in front of them and never "in box", v0.35)
        const r = BUILDERS[spec.builder]({ parts, gf, groundAt, surfaceAt, trackEdge, barrierRay, year, trial, toTrack: spec.toTrack || toTrack, alongTrack, scene }, params);
        const g = new THREE.Group(); for (const m of r.meshes) g.add(m);
        if (r.garages) g.userData.garages = { ...r.garages, facility: spec.id };
        made = { object: g, footprint: r.footprint, occupancy: r.occupancy, top: r.top, info: { ...r.info, garages: r.garages?.slots.length || 0 } }; how = "builder";
        if (upperRoot) {
          const up = addUpper(g, r, upperRoot, U, also.map((a) => a.root));
          made.footprint = up.footprint; made.top = up.top; made.info = { ...made.info, ...up.info, ...(also.length ? { upperAlso: also.map((a) => a.file) } : {}) }; how = "builder+model";
          // (upper.platform: the ground behind the garages, under the model, is laid at the garages' floor as far back as
          // that many metres behind the model's origin – scenery.js: a paddock on a platform over falling ground, Interlagos)
          if (Number.isFinite(U.platform) && g.userData.garages) g.userData.garages.platformBack = U.front + U.platform;
          // (development: where the model's origin stands and the bearing its +Z – the paddock side – points to, for
          // placing a neighbour by the pit building as built)
          if (gf.toLL) { const a = gf.toLL(up.origin[0], up.origin[1]), b = gf.toLL(up.origin[0] + up.inward[0] * 50, up.origin[1] + up.inward[1] * 50); made.info.upperAt = a.map((v) => +v.toFixed(6)); made.info.upperFacing = +(((Math.atan2((b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180), b[0] - a[0]) * 180) / Math.PI + 360) % 360).toFixed(1); }
          const held = [upperHold, ...also.map((a) => a.hold)]; for (const h of held) own.holds.delete(h); upperHold = null; also.length = 0; g.userData.onDispose = () => { for (const h of held) h.release(); };
        }
      } catch (e) { reason = (reason ? reason + "; " : "") + e.message; }
      if (upperHold) { own.holds.delete(upperHold); upperHold.release(); upperHold = null; }   // (not used after all)
      for (const a of also) { own.holds.delete(a.hold); a.hold.release(); } also.length = 0;
    }
    if (!made) { info.push({ id: spec.id, how: "fallback", reason, ...(spec.found ? { found: spec.found } : {}) }); continue; }   // the map's buildings stay
    made.object.name = spec.id; made.object.userData.facility = spec.id;
    // (its outline and top: no rain inside it – weather.js coverRaster; the garages' interiors are in it)
    if (made.footprint?.length > 2 && Number.isFinite(made.top)) made.object.userData.cover = { pts: made.footprint, y: made.top };
    group.add(made.object);
    const anchorXZ = spec.model?.anchor ? gf.fromLL(spec.model.anchor[0], spec.model.anchor[1]) : null;
    // (an entry that picks its own buildings – genericPitSpec – also takes every map building standing inside what it
    // built, named or not: those are the pit complex's own parts; left, they stood in front of the garages' openings)
    // (by area: a building a third or more of which lies inside – sampled on a 2 m grid –, as the map often has the
    // same building twice, OSM's and Overture's outline, one reaching further out than the other)
    const share = (r) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const st = Math.max(2, Math.sqrt(((x1 - x0) * (z1 - z0)) / 400)); let n = 0, k = 0;
      for (let x = x0 + st / 2; x < x1; x += st) for (let z = z0 + st / 2; z < z1; z += st) if (inPoly(x, z, r)) { n++; if (inPoly(x, z, made.footprint)) k++; }
      return n ? k / n : 0; };
    const inside = spec.pick ? scene.buildings.filter((b) => b.kind !== "grandstand" && (() => { const r = ring(b, gf); return r.length >= 3 && share(r) >= 0.3; })()) : [];
    const gone = [...new Set([...(spec.picked || []), ...inside, ...selectReplaced(spec, scene.buildings, gf, made.footprint, anchorXZ)])];
    for (const b of gone) skip.add(b);
    zones.push(made.footprint.map(([x, z]) => [x, z]), ...(made.occupancy || []));
    const c = centroid(made.footprint); spots.push([c[0], c[1], Math.max(120, Math.sqrt(Math.abs(polyArea(made.footprint))) * 1.4)]);
    info.push({ id: spec.id, how, status: spec.status, replaced: gone.length, ...(spec.found ? { found: spec.found } : {}), ...(made.info || {}), ...(reason ? { modelError: reason } : {}) });
  }
  if (!isCurrent()) return null;
  // Close-by detail by the distance to the garages themselves (their fronts, not a bounding box: a long building at an
  // angle has a box far bigger than itself): the insides within 400 m (an opening 4.8 m high is ~10 px there in a
  // 1000 px view), the teams' layer (garages.js, added later as "pitTeams") within 300 m.
  const lod = [];
  group.traverse((o) => { const G = o.userData?.garages; if (G) lod.push({ o, pts: G.slots.filter((_, i) => i % 3 === 0 || i === G.slots.length - 1).map((sl) => [sl.front[0], sl.floor, sl.front[1]]) }); });
  group.userData.update = (cam) => {
    for (const { o, pts } of lod) {
      let d = Infinity; for (const [x, y, z] of pts) d = Math.min(d, Math.hypot(cam.x - x, cam.y - y, cam.z - z));
      const inside = o.getObjectByName("garageInteriors"), teams = o.getObjectByName("pitTeams");
      if (inside) inside.visible = d < 400;
      if (teams) teams.visible = d < 300;
      const near = teams?.getObjectByName("pitTeamsNear"); if (near) near.visible = d < 120;
    }
  };
  return {
    group: group.children.length ? group : null, skip: (b) => skip.has(b), restyle: () => null,
    // trees keep 4 m off a facility
    keepOut: (x, z) => zones.some((f) => inPoly(x, z, f) || near(x, z, f, 4)),
    count: group.children.length, spots, info,
  };
}
// two polygons overlap (a corner of one inside the other, or edges crossing)
function polysOverlap(a, b) {
  const bb = (p) => p.reduce((r, [x, z]) => [Math.min(r[0], x), Math.min(r[1], z), Math.max(r[2], x), Math.max(r[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
  const A = bb(a), B = bb(b);
  if (A[0] > B[2] || B[0] > A[2] || A[1] > B[3] || B[1] > A[3]) return false;
  if (a.some(([x, z]) => inPoly(x, z, b)) || b.some(([x, z]) => inPoly(x, z, a))) return true;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (segsCross(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
  return false;
}
// a line (a road, a path) running through a polygon
function lineThrough(pts, poly) {
  if (pts.some(([x, z]) => inPoly(x, z, poly))) return true;
  for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < poly.length; j++) if (segsCross(pts[i], pts[i + 1], poly[j], poly[(j + 1) % poly.length])) return true;
  return false;
}
function segsCross(p, q, r, s) {
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(r, s, p), d2 = d(r, s, q), d3 = d(p, q, r), d4 = d(p, q, s);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
}
function near(x, z, pts, d) {
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[j], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    if (Math.hypot(ax + dx * t - x, az + dz * t - z) < d) return true;
  }
  return false;
}

// Landmarks and facilities as one: what either replaces is skipped, either's ground is kept clear. The facility
// meshes go in the landmarks group (one group named "landmarks": its night lighting is switched there).
export function combine(lm, fac) {
  if (!fac) return lm;
  // (a landmark built in code that a facility's model now stands for – Monza's podium and towers – gives way to it)
  if (lm?.giveWay) lm.giveWay(new Set((fac.info || []).filter((i) => i.how === "model").map((i) => i.id)));
  let group = lm?.group?.children.length ? lm.group : null;
  if (fac.group) { if (!group) { group = new THREE.Group(); group.name = "landmarks"; } group.add(fac.group); }
  return {
    group, skip: (b) => !!lm?.skip(b) || fac.skip(b), restyle: (b) => lm?.restyle(b) || null,
    keepOut: (x, z) => !!lm?.keepOut(x, z) || fac.keepOut(x, z),
    count: (lm?.count || 0) + fac.count, spots: [...(lm?.spots || []), ...fac.spots], facilities: fac.info,
  };
}
