/**
 * Woodland 2 by Cordia — Apartment W2-A.08.08
 * Single source of truth for 2D & 3D views.
 *
 * COORDINATE SYSTEM (strict):
 * - All units in INTEGER CENTIMETERS (Three.js divides by 100 for meters).
 * - Origin (0, 0) = Top-Left interior corner (Kitchen North-West corner).
 * - +X = East (right, toward Bedroom / WC) — total interior width: 590 cm.
 * - +Z = South (down, toward Terrace) — total interior depth: 785 cm.
 * - +Y = Height UP from finished floor (0 cm).
 */

export const APARTMENT_META = {
  name: "Woodland 2 — W2-A.08.08",
  netAreaM2: 44.82,
  terraceAreaM2: 11.79,
  ceilingHeight: 270, // Estimated standard new-build height in cm (verify on handover)
  boundingWidth: 590,
  boundingDepth: 785,
  notes: "Raw masonry dimensions from Tervrajz (2025.09.15). Allow 1–2 cm per wall for plaster/tile."
};

export const FLOOR_MATERIALS = {
  oak_aqua: { label: "Aqua Laminate (Oak)", color: "#d8c3a5", roughness: 0.72 },
  oak_std:  { label: "Standard Laminate (Oak)", color: "#cfa97e", roughness: 0.75 },
  tile_bath:{ label: "Ceramic Tile (Bath/WC)", color: "#e6e4df", roughness: 0.45 },
  tile_out: { label: "Outdoor Ceramic Tile", color: "#cbc7be", roughness: 0.85 }
};

export const ROOMS = [
  // Open-plan Living / Dining / Kitchen (West side, 320 cm wide × 785 cm deep)
  { id: "kitchen",  label: "02. Konyha",   areaM2: 3.66,  x: 0,   z: 0,   w: 240, d: 275, floorMaterial: "oak_aqua" },
  { id: "dining",   label: "03. Étkező",   areaM2: 1.80,  x: 150, z: 275, w: 170, d: 120, floorMaterial: "oak_aqua" },
  { id: "living",   label: "06. Nappali",  areaM2: 18.15, x: 0,   z: 275, w: 320, d: 510, floorMaterial: "oak_aqua" },

  // Entryway (Center-North)
  { id: "entry",    label: "01. Előtér",   areaM2: 5.06,  x: 240, z: 0,   w: 190, d: 275, floorMaterial: "oak_aqua" },

  // Wet rooms (East-North)
  { id: "wc",       label: "05. WC",       areaM2: 2.06,  x: 440, z: 0,   w: 150, d: 160, floorMaterial: "tile_bath" },
  { id: "bath",     label: "04. Fürdő",    areaM2: 2.67,  x: 440, z: 170, w: 150, d: 173, floorMaterial: "tile_bath" },

  // Bedroom (East-South)
  { id: "bedroom",  label: "07. Szoba",    areaM2: 11.42, x: 330, z: 353, w: 260, d: 432, floorMaterial: "oak_std" },

  // Terrace / Balcony (South exterior)
  { id: "terrace",  label: "08. Terasz 1", areaM2: 11.79, x: 0,   z: 827, w: 595, d: 198, floorMaterial: "tile_out" }
];

// Coordinates represent wall centerline/interior faces with explicit thickness (cm)
export const WALLS = [
  // --- Exterior Perimeter Walls ---
  { id: "w_north", x1: 0,   z1: 0,   x2: 590, z2: 0,   thickness: 30, height: 270, exterior: true },
  { id: "w_west",  x1: 0,   z1: 0,   x2: 0,   z2: 785, thickness: 30, height: 270, exterior: true },
  { id: "w_east",  x1: 590, z1: 0,   x2: 590, z2: 785, thickness: 30, height: 270, exterior: true },
  { id: "w_south", x1: 0,   z1: 785, x2: 590, z2: 785, thickness: 42, height: 270, exterior: true },

  // --- Interior Partition Walls (10 cm) ---
  // Divider between Living/Kitchen (West) and Bedroom/Hallway (East)
  { id: "w_mid_bedroom", x1: 325, z1: 343, x2: 325, z2: 785, thickness: 10, height: 270, exterior: false },
  // Short nib wall between Kitchen and Entryway
  { id: "w_kitch_entry", x1: 245, z1: 0,   x2: 245, z2: 110, thickness: 10, height: 270, exterior: false },
  // West wall of WC & Bathroom
  { id: "w_wet_west",    x1: 435, z1: 0,   x2: 435, z2: 343, thickness: 10, height: 270, exterior: false },
  // Horizontal wall between WC and Bathroom
  { id: "w_wc_bath",     x1: 435, z1: 165, x2: 590, z2: 165, thickness: 10, height: 270, exterior: false },
  // Horizontal wall between Bathroom and Bedroom
  { id: "w_bath_bed",    x1: 325, z1: 343, x2: 590, z2: 343, thickness: 10, height: 270, exterior: false },

  // --- Terrace Railing / Low Parapet ---
  { id: "r_south", x1: 0,   z1: 1025, x2: 595, z2: 1025, thickness: 8, height: 105, exterior: true, railing: true },
  { id: "r_west",  x1: 0,   z1: 827,  x2: 0,   z2: 1025, thickness: 8, height: 105, exterior: true, railing: true },
  { id: "r_east",  x1: 595, z1: 827,  x2: 595, z2: 1025, thickness: 8, height: 105, exterior: true, railing: true }
];

export const DOORS = [
  // Main Entrance Door (North wall, 90x214)
  { id: "d_entry",   wallId: "w_north",       offset: 335, width: 90, height: 214, hinge: "right", swingDir: "inward" },
  // WC Door (77x214)
  { id: "d_wc",      wallId: "w_wet_west",    offset: 70,  width: 77, height: 214, hinge: "left",  swingDir: "outward" },
  // Bathroom Door (77x214)
  { id: "d_bath",    wallId: "w_wet_west",    offset: 230, width: 77, height: 214, hinge: "right", swingDir: "outward" },
  // Bedroom Door (90x214)
  { id: "d_bedroom", wallId: "w_mid_bedroom", offset: 20,  width: 90, height: 214, hinge: "left",  swingDir: "inward" }
];

export const WINDOWS = [
  // Living Room Terrace Door/Window (Ahm-11: 220x240, floor-to-ceiling pm 0,00)
  { id: "win_living",  wallId: "w_south", offset: 50,  width: 220, sillHeight: 0, height: 240, isTerraceDoor: true },
  // Bedroom Terrace Door/Window (Ahm-18: 150x240, floor-to-ceiling pm 0,00)
  { id: "win_bedroom", wallId: "w_south", offset: 380, width: 150, sillHeight: 0, height: 240, isTerraceDoor: true }
];

// Unmovable obstacles from technical spec & drawing
export const FIXTURES = [
  // Bathtub 170x70 in Bathroom (04. Fürdő)
  { id: "fix_tub",    name: "Bathtub (170×70)",         x: 520, z: 256, width: 70, depth: 170, height: 55, elevation: 0, color: "#f8f9fa" },
  // Built-in WC & Washing machine corner (05. WC)
  { id: "fix_wc",     name: "Built-in WC",              x: 515, z: 45,  width: 40, depth: 60,  height: 45, elevation: 0, color: "#f8f9fa" },
  { id: "fix_washer", name: "Washing Machine (M)",      x: 555, z: 125, width: 60, depth: 60,  height: 85, elevation: 0, color: "#e9ecef" },
  // Kitchen plumbing shaft / utility corner (NW)
  { id: "fix_shaft",  name: "Kitchen Shaft (Ko)",       x: 20,  z: 20,  width: 40, depth: 40,  height: 270, elevation: 0, color: "#d6d3cd" },
  // Bathroom towel radiator
  { id: "fix_rad",    name: "Towel Radiator (Electric)",x: 450, z: 335, width: 50, depth: 10,  height: 120, elevation: 90, color: "#dee2e6" }
];

// Starter furniture matching the developer illustration (all editable in the app!)
export const INITIAL_FURNITURE = [
  { id: "f_kitchen",   name: "Kitchen Counter (L-shape)", width: 220, depth: 60,  height: 90,  elevation: 0,   x: 120, z: 30,  rotationY: 0,   color: "#f0eee9", locked: false },
  { id: "f_wardrobe_e",name: "Entry Wardrobe",            width: 140, depth: 60,  height: 220, elevation: 0,   x: 325, z: 35,  rotationY: 0,   color: "#e2d5c1", locked: false },
  { id: "f_dining",    name: "Round Dining Table",        width: 105, depth: 105, height: 75,  elevation: 0,   x: 145, z: 345, rotationY: 0,   color: "#d4b895", locked: false },
  { id: "f_sofa",      name: "Corner Sofa (L-shape)",     width: 240, depth: 160, height: 80,  elevation: 0,   x: 195, z: 540, rotationY: 90,  color: "#dfe3e6", locked: false },
  { id: "f_coffee",    name: "Coffee Table",              width: 75,  depth: 75,  height: 42,  elevation: 0,   x: 140, z: 560, rotationY: 0,   color: "#b08968", locked: false },
  { id: "f_tv",        name: "TV Console",                width: 180, depth: 40,  height: 50,  elevation: 0,   x: 25,  z: 560, rotationY: 90,  color: "#ffffff", locked: false },
  { id: "f_bed",       name: "Double Bed (160×200)",      width: 160, depth: 200, height: 55,  elevation: 0,   x: 475, z: 585, rotationY: 90,  color: "#e6ecf0", locked: false },
  { id: "f_wardrobe_b",name: "Bedroom Wardrobe",          width: 160, depth: 60,  height: 220, elevation: 0,   x: 500, z: 380, rotationY: 0,   color: "#e2d5c1", locked: false },
  { id: "f_t_sofa",    name: "Terrace Sofa",              width: 180, depth: 75,  height: 75,  elevation: 0,   x: 410, z: 970, rotationY: 0,   color: "#9aa5ad", locked: false },
  { id: "f_t_table",   name: "Terrace Bistro Table",      width: 90,  depth: 90,  height: 74,  elevation: 0,   x: 130, z: 925, rotationY: 0,   color: "#c8a98a", locked: false }
];
