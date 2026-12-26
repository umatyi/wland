/**
 * Woodland 2 by Cordia — Apartment W2-A.08.08
 * Fully audited against Tervrajz (2025.09.15), flatplan, Woodland.pdf, and Műszaki leírás.
 *
 * COORDINATE SYSTEM (strict):
 * - All units in INTEGER CENTIMETERS (Three.js divides by 100 for meters).
 * - Orientation matches technical blueprint (Tervrajz):
 *     Origin (0, 0) = Top-Left interior corner (Kitchen NW corner, Ko shaft).
 *     +X = East (right, toward Entry / WC / Bath / Bedroom) — interior width: 590 cm.
 *     +Z = South (down, toward Terrace) — interior depth: 785 cm.
 *     +Y = Height UP from finished floor (0 cm).
 * - ROOMS use top-left (x, z) + (w, d) meeting at wall centerlines (display `areaM2` on labels).
 * - WALLS use centerline (x1, z1) -> (x2, z2) + thickness.
 * - FIXTURES & INITIAL_FURNITURE strictly use CENTER (x, z) coordinates.
 */

export const APARTMENT_META = {
  name: "Woodland 2 — W2-A.08.08",
  netAreaM2: 44.82,
  terraceAreaM2: 11.79,
  ceilingHeight: 270,       // Standard room height estimate (verify on handover)
  entryCeilingHeight: 216,  // Dropped ceiling in Előtér per Tervrajz (ám.a.s. 2,16 m)
  bathTileHeight: 220,      // Ceramic wall tile height in Fürdő (210–220 cm)
  wcTileHeight: 120,        // Ceramic wall tile height in WC (120–150 cm)
  boundingWidth: 590,
  boundingDepth: 785,
  notes: "Raw masonry dimensions from Tervrajz (2025.09.15). Allow 1–2 cm per wall for plaster/tile. Ceiling heating/cooling throughout (do not drill ceiling without thermal check). No interior door thresholds."
};

export const FLOOR_MATERIALS = {
  oak_aqua: { label: "Aqua Laminate (Oak)", color: "#d8c3a5", roughness: 0.72 },
  oak_std:  { label: "Standard Laminate (Oak)", color: "#cfa97e", roughness: 0.75 },
  tile_bath:{ label: "Ceramic Tile (Bath/WC)", color: "#e6e4df", roughness: 0.45 },
  tile_out: { label: "Outdoor Ceramic Tile", color: "#cbc7be", roughness: 0.85 }
};

// Zero-overlap room tiling covering full 590 x 785 cm interior + 590 x 198 cm terrace
export const ROOMS = [
  { id: "kitchen",  label: "02. Konyha",   areaM2: 3.66,  x: 0,   z: 0,   w: 245, d: 275, floorMaterial: "oak_aqua" },
  { id: "dining",   label: "03. Étkező",   areaM2: 1.80,  x: 0,   z: 275, w: 245, d: 73,  floorMaterial: "oak_aqua" },
  { id: "living",   label: "06. Nappali",  areaM2: 18.15, x: 0,   z: 348, w: 325, d: 437, floorMaterial: "oak_aqua" },
  { id: "entry",    label: "01. Előtér",   areaM2: 5.06,  x: 245, z: 0,   w: 190, d: 348, floorMaterial: "oak_aqua" },
  { id: "wc",       label: "05. WC",       areaM2: 2.06,  x: 435, z: 0,   w: 155, d: 165, floorMaterial: "tile_bath" },
  { id: "bath",     label: "04. Fürdő",    areaM2: 2.67,  x: 435, z: 165, w: 155, d: 183, floorMaterial: "tile_bath" },
  { id: "bedroom",  label: "07. Szoba",    areaM2: 11.42, x: 325, z: 348, w: 265, d: 437, floorMaterial: "oak_std" },
  { id: "terrace",  label: "08. Terasz 1", areaM2: 11.79, x: 0,   z: 827, w: 590, d: 198, floorMaterial: "tile_out" }
];

// Wall centerlines with exact blueprint thicknesses (cm)
export const WALLS = [
  // --- Exterior Perimeter Walls ---
  { id: "w_north", x1: 0,   z1: -10, x2: 590, z2: -10, thickness: 20, height: 270, exterior: true },
  { id: "w_west",  x1: -15, z1: -20, x2: -15, z2: 827, thickness: 30, height: 270, exterior: true },
  { id: "w_east",  x1: 605, z1: -20, x2: 605, z2: 827, thickness: 30, height: 270, exterior: true },
  { id: "w_south", x1: 0,   z1: 806, x2: 590, z2: 806, thickness: 42, height: 270, exterior: true },

  // --- Interior Partition Walls (10 cm) ---
  { id: "w_kitch_entry", x1: 245, z1: 0,   x2: 245, z2: 170, thickness: 10, height: 270, exterior: false },
  { id: "w_wet_west",    x1: 435, z1: 0,   x2: 435, z2: 348, thickness: 10, height: 270, exterior: false },
  { id: "w_wc_bath",     x1: 435, z1: 165, x2: 590, z2: 165, thickness: 10, height: 270, exterior: false },
  { id: "w_bath_bed",    x1: 325, z1: 348, x2: 590, z2: 348, thickness: 10, height: 270, exterior: false },
  { id: "w_mid_bedroom", x1: 325, z1: 348, x2: 325, z2: 785, thickness: 10, height: 270, exterior: false },

  // --- Terrace Perimeter (Solid 40 cm West Privacy Wall + South/East Railings) ---
  { id: "w_terrace_west", x1: -20, z1: 827,  x2: -20, z2: 1025, thickness: 40, height: 270, exterior: true },
  { id: "r_south",        x1: 0,   z1: 1025, x2: 590, z2: 1025, thickness: 8,  height: 105, exterior: true, railing: true },
  { id: "r_east",         x1: 590, z1: 827,  x2: 590, z2: 1025, thickness: 8,  height: 105, exterior: true, railing: true }
];

export const DOORS = [
  // Main Entrance Door (90x214 on w_north: x = 335..425, hinged East/WC side, swings inward)
  { id: "d_entry",           wallId: "w_north",    offset: 335, width: 90, height: 214, hinge: "right", swingDir: "inward",  isGlass: false },
  // WC Door (77x214 on w_wet_west: z = 56..133, hinged North side, swings outward into Entry)
  { id: "d_wc",              wallId: "w_wet_west", offset: 56,  width: 77, height: 214, hinge: "left",  swingDir: "outward", isGlass: false },
  // Bathroom Door (77x214 on w_wet_west: z = 200..277, hinged South/bedroom side, swings outward into Entry)
  { id: "d_bath",            wallId: "w_wet_west", offset: 200, width: 77, height: 214, hinge: "right", swingDir: "outward", isGlass: false },
  // Bedroom Door (90x214 on w_bath_bed: x = 335..425, hinged West side, swings inward into Bedroom)
  { id: "d_bedroom",         wallId: "w_bath_bed", offset: 10,  width: 90, height: 214, hinge: "left",  swingDir: "inward",  isGlass: false },
  // Living Room Terrace Door (Ahm-11 B-NY: 98x240, pm 0,00; x = 50..148, hinged West side, swings inward)
  { id: "d_terrace_living",  wallId: "w_south",    offset: 50,  width: 98, height: 240, hinge: "left",  swingDir: "inward",  isGlass: true },
  // Bedroom Terrace Door (Ahm-18 B-NY: 98x240, pm 0,00; x = 432..530, hinged East side, swings inward)
  { id: "d_terrace_bedroom", wallId: "w_south",    offset: 432, width: 98, height: 240, hinge: "right", swingDir: "inward",  isGlass: true }
];

export const WINDOWS = [
  // Living Room Fixed Floor-to-Ceiling Glass Wall (Ahm-11 FIX: 122x240, pm 0,00; x = 148..270)
  { id: "win_living_fix",  wallId: "w_south", offset: 148, width: 122, sillHeight: 0, height: 240, isFixedGlass: true },
  // Bedroom Fixed Floor-to-Ceiling Glass Wall (Ahm-18 FIX: 52x240, pm 0,00; x = 380..432)
  { id: "win_bedroom_fix", wallId: "w_south", offset: 380, width: 52,  sillHeight: 0, height: 240, isFixedGlass: true }
];

// Unmovable obstacles from Tervrajz & Műszaki leírás — ALL CENTER (x, z)
export const FIXTURES = [
  // Kitchen NW utility shaft + 10 cm wall (Ko: 60x70 cm, x: 0..60, z: 0..70)
  { id: "fix_shaft",      name: "Kitchen Shaft (Ko)",       x: 30,  z: 35,  width: 60, depth: 70,  height: 270, elevation: 0,  color: "#d6d3cd" },
  // WC NE plumbing shaft + 10 cm wall (60x56 cm, x: 530..590, z: 0..56)
  { id: "fix_wc_shaft",   name: "WC Plumbing Shaft",        x: 560, z: 28,  width: 60, depth: 56,  height: 270, elevation: 0,  color: "#d6d3cd" },
  // Built-in WC cistern installation wall along East WC wall (20x104 cm, x: 570..590, z: 56..160)
  { id: "fix_wc_cistern", name: "WC Cistern Wall (Ytong)",  x: 580, z: 108, width: 20, depth: 104, height: 120, elevation: 0,  color: "#e6e4df" },
  // Washing Machine / Dryer space (M) in WC NW corner (x: 445..505, z: 5..65)
  { id: "fix_washer",     name: "Washing Machine (M)",      x: 475, z: 35,  width: 60, depth: 60,  height: 85,  elevation: 0,  color: "#e9ecef" },
  // Built-in WC bowl projecting from cistern wall (x: 515..570, z: 80..120)
  { id: "fix_wc",         name: "Built-in WC",              x: 542, z: 100, width: 55, depth: 40,  height: 45,  elevation: 0,  color: "#f8f9fa" },
  // Small hand basin on WC South wall (x: 455..495, z: 135..160)
  { id: "fix_wc_sink",    name: "WC Hand Basin",            x: 475, z: 148, width: 40, depth: 25,  height: 15,  elevation: 75, color: "#f8f9fa" },
  // Bathtub 170x70 along Bath East wall (x: 520..590, z: 171..341)
  { id: "fix_tub",        name: "Bathtub (170×70)",         x: 555, z: 256, width: 70, depth: 170, height: 55,  elevation: 0,  color: "#f8f9fa" },
  // Bathroom sink on South wall (x: 450..510, z: 298..343)
  { id: "fix_bath_sink",  name: "Bathroom Sink",            x: 480, z: 320, width: 60, depth: 45,  height: 20,  elevation: 70, color: "#f8f9fa" },
  // Electric towel radiator (TSZ) on Bath North wall (x: 455..505, z: 170..180)
  { id: "fix_rad",        name: "Towel Radiator (TSZ)",     x: 480, z: 175, width: 50, depth: 10,  height: 120, elevation: 90, color: "#dee2e6" }
];

// Starter furniture matching the developer layout — ALL CENTER (x, z)
// Rotations: 0° = front faces +Z (South), 90° = faces -X (West), -90° = faces +X (East), 180° = faces -Z (North)
export const INITIAL_FURNITURE = [
  // --- 02. Konyha (Kitchen) ---
  { id: "f_kitchen_n",  name: "Kitchen Counter (North)",   width: 180, depth: 60,  height: 90,  elevation: 0, x: 150, z: 30,  rotationY: 0,   color: "#f0eee9", locked: false },
  { id: "f_kitchen_w",  name: "Kitchen Counter (West)",    width: 60,  depth: 100, height: 90,  elevation: 0, x: 30,  z: 120, rotationY: 0,   color: "#f0eee9", locked: false },
  { id: "f_fridge",     name: "Fridge (H)",                width: 60,  depth: 60,  height: 200, elevation: 0, x: 30,  z: 200, rotationY: 0,   color: "#e2e6ea", locked: false },

  // --- 01. Előtér (Entryway, max ceiling 216 cm) ---
  { id: "f_wardrobe_e", name: "Entry Wardrobe (max 201H)", width: 55,  depth: 160, height: 201, elevation: 0, x: 278, z: 88,  rotationY: 0,   color: "#e2d5c1", locked: false },

  // --- 03. Étkező (Dining) ---
  { id: "f_dining",     name: "Dining Table",              width: 120, depth: 75,  height: 75,  elevation: 0, x: 100, z: 305, rotationY: 0,   color: "#b8946f", locked: false },
  { id: "f_d_chair_1",  name: "Dining Chair",              width: 44,  depth: 46,  height: 80,  elevation: 0, x: 70,  z: 258, rotationY: 0,   color: "#8f968e", locked: false },
  { id: "f_d_chair_2",  name: "Dining Chair",              width: 44,  depth: 46,  height: 80,  elevation: 0, x: 130, z: 258, rotationY: 0,   color: "#8f968e", locked: false },
  { id: "f_d_chair_3",  name: "Dining Chair",              width: 44,  depth: 46,  height: 80,  elevation: 0, x: 70,  z: 352, rotationY: 180, color: "#8f968e", locked: false },
  { id: "f_d_chair_4",  name: "Dining Chair",              width: 44,  depth: 46,  height: 80,  elevation: 0, x: 130, z: 352, rotationY: 180, color: "#8f968e", locked: false },

  // --- 06. Nappali (Living Room) ---
  { id: "f_rug_living", name: "Living Area Rug",           width: 220, depth: 160, height: 2,   elevation: 0, x: 165, z: 545, rotationY: 90,  color: "#dad4c8", locked: false },
  { id: "f_sofa",       name: "3-Seat Sofa",               width: 220, depth: 94,  height: 82,  elevation: 0, x: 273, z: 545, rotationY: 90,  color: "#7c877c", locked: false },
  { id: "f_coffee",     name: "Coffee Table",              width: 90,  depth: 55,  height: 42,  elevation: 0, x: 155, z: 545, rotationY: 90,  color: "#c2a683", locked: false },
  { id: "f_tv",         name: "TV Console",                width: 160, depth: 40,  height: 50,  elevation: 0, x: 20,  z: 545, rotationY: -90, color: "#ebe8e2", locked: false },
  { id: "f_plant_liv",  name: "Floor Plant",               width: 44,  depth: 44,  height: 135, elevation: 0, x: 285, z: 745, rotationY: 0,   color: "#637a5e", locked: false },

  // --- 07. Szoba (Bedroom) ---
  { id: "f_bed",        name: "Double Bed (160×200)",      width: 170, depth: 205, height: 95,  elevation: 0, x: 488, z: 555, rotationY: 90,  color: "#d8d2c7", locked: false },
  { id: "f_night_1",    name: "Nightstand L",              width: 40,  depth: 38,  height: 52,  elevation: 0, x: 571, z: 448, rotationY: 90,  color: "#c2a683", locked: false },
  { id: "f_night_2",    name: "Nightstand R",              width: 40,  depth: 38,  height: 52,  elevation: 0, x: 571, z: 662, rotationY: 90,  color: "#c2a683", locked: false },
  { id: "f_wardrobe_b", name: "Bedroom Wardrobe",          width: 155, depth: 60,  height: 236, elevation: 0, x: 510, z: 383, rotationY: 0,   color: "#e2d5c1", locked: false },

  // --- 08. Terasz 1 (Terrace) ---
  { id: "f_t_sofa",     name: "Terrace Sofa",              width: 180, depth: 75,  height: 75,  elevation: 0, x: 455, z: 982, rotationY: 180, color: "#8f968e", locked: false },
  { id: "f_t_table",    name: "Terrace Bistro Table",      width: 80,  depth: 80,  height: 74,  elevation: 0, x: 135, z: 935, rotationY: 0,   color: "#c8a98a", locked: false },
  { id: "f_t_chair_1",  name: "Terrace Chair",             width: 44,  depth: 46,  height: 78,  elevation: 0, x: 70,  z: 935, rotationY: -90, color: "#6b756a", locked: false },
  { id: "f_t_chair_2",  name: "Terrace Chair",             width: 44,  depth: 46,  height: 78,  elevation: 0, x: 200, z: 935, rotationY: 90,  color: "#6b756a", locked: false }
];
