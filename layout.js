/**
 * Woodland 2 by Cordia — Apartment W2-A.08.08
 * Végleges 2026.03.04–03.19 műszaki adatlapok alapján (GENPLAN, Burkolat, Ajtó, Szaniter, Látványterv).
 *
 * COORDINATE SYSTEM (strict):
 * - Minden méret EGÉSZ CENTIMÉTER (Three.js / 100 = méter).
 * - Origin (0, 0) = ÉNy belső sarok (Konyha Ko akna).
 * - +X = Kelet (jobbra: 0..590 cm), +Z = Dél (lefelé, terasz felé: 0..785 cm), +Y = Magasság felfelé.
 */

export const APARTMENT_META = {
  name: "Woodland 2 — W2-A.08.08",
  netAreaM2: 44.82,
  terraceAreaM2: 11.79,
  ceilingHeight: 270,
  entryCeilingHeight: 216,   // Előtér álmennyezet (ám.a.s. 2,16 m)
  baseboardHeight: 8.5,      // 85 mm színazonos KRONO szegőléc
  wallPaintColor: "#fbfbfa", // Alap fehér diszperziós festés
  boundingWidth: 590,
  boundingDepth: 785
};

// Pontos, valós burkolat-definíciók (méretarányos textúrageneráláshoz)
export const SURFACE_MATERIALS = {
  // Swiss Krono Terra 6201 Velence tölgy (138 x 19.1 cm, 4V fózolt, észak-dél szálirány)
  velence_tolgy: {
    label: "Swiss Krono 6201 Velence tölgy",
    type: "wood_plank",
    baseColor: "#c8ab84",
    grainColor: "#a8875f",
    grooveColor: "#8b6d49",
    plankLengthCm: 138,
    plankWidthCm: 19.1,
    direction: "z", // Észak-Dél szálirány (GENPLAN nyíl szerint)
    roughness: 0.62
  },
  // Atlas Concorde Boost Natural Kaolin — padló 60x120 cm (103 Holdfehér fuga)
  kaolin_floor: {
    label: "Atlas Concorde Boost Natural Kaolin 60×120",
    type: "tile_grid",
    baseColor: "#dfd7cb",
    variationColor: "#d6cdc0",
    groutColor: "#eae5dc", // 103 Holdfehér
    tileWidthCm: 60,
    tileHeightCm: 120,
    groutWidthCm: 0.3,
    roughness: 0.78
  },
  // Atlas Concorde Boost Natural Kaolin — fal 30x60 cm fektetve (103 Holdfehér fuga)
  kaolin_wall: {
    label: "Atlas Concorde Boost Natural Kaolin 30×60",
    type: "tile_grid",
    baseColor: "#e3dcd1",
    variationColor: "#dad2c5",
    groutColor: "#ece7df", // 103 Holdfehér
    tileWidthCm: 60,       // fektetve: 60 cm széles × 30 cm magas
    tileHeightCm: 30,
    groutWidthCm: 0.25,
    roughness: 0.74
  },
  // Atlas Concorde Boost Natural Ash — fal 30x60 cm fektetve (111 Ezüstszürke fuga)
  ash_wall: {
    label: "Atlas Concorde Boost Natural Ash 30×60",
    type: "tile_grid",
    baseColor: "#b5a695",
    variationColor: "#a89886",
    groutColor: "#9c968e", // 111 Ezüstszürke
    tileWidthCm: 60,       // fektetve: 60 cm széles × 30 cm magas
    tileHeightCm: 30,
    groutWidthCm: 0.25,
    roughness: 0.76
  },
  // Kültéri fagyálló kerámia (Terasz)
  terrace_tile: {
    label: "Kültéri fagyálló kerámia (Terasz)",
    type: "tile_grid",
    baseColor: "#c8c4bc",
    variationColor: "#bdb8af",
    groutColor: "#9f9b94",
    tileWidthCm: 60,
    tileHeightCm: 60,
    groutWidthCm: 0.4,
    roughness: 0.88
  }
};

// Beltéri ajtók és kilincsek vizuális beállításai (Pascal Fresh CPL 486 Kashmir Premium)
export const DOOR_STYLES = {
  kashmir_cpl: {
    label: "Pascal Fresh CPL — 486 Kashmir Premium",
    color: "#c5bcb0",        // Meleg kasmír / greige-bézs (látványterv alapján)
    frameColor: "#beb4a7",   // Utólag szerelhető átfogó tok (145 mm)
    frameDepthCm: 14.5,
    frameTrimWidthCm: 6.5,
    handleColor: "#d6d9dc",  // Maestro Thema Pro inox (matt rozsdamentes acél)
    handleMetalness: 0.85,
    handleRoughness: 0.25,
    leafRoughness: 0.55
  },
  security_entry: {
    label: "Biztonsági bejárati ajtó",
    color: "#e8e6e1",
    frameColor: "#4a4d50",
    frameDepthCm: 20,
    frameTrimWidthCm: 7,
    handleColor: "#d6d9dc",
    handleMetalness: 0.85,
    handleRoughness: 0.25,
    leafRoughness: 0.5
  },
  terrace_glass: {
    label: "Homlokzati üveg teraszajtó (B-NY)",
    frameColor: "#4b4f54",   // Antracit / sötétszürke nyílászáró profil
    glassColor: "#d9ecf5",
    glassOpacity: 0.28,
    handleColor: "#cfd3d7"
  }
};

// Helyiségek (minden lakóhelyiség egységesen Velence tölgy, vizesek Kaolin 60x120)
export const ROOMS = [
  { id: "kitchen", label: "02. Konyha",   areaM2: 3.66,  x: 0,   z: 0,   w: 245, d: 275, floorMaterial: "velence_tolgy", baseboard: true },
  { id: "dining",  label: "03. Étkező",   areaM2: 1.80,  x: 0,   z: 275, w: 245, d: 73,  floorMaterial: "velence_tolgy", baseboard: true },
  { id: "living",  label: "06. Nappali",  areaM2: 18.15, x: 0,   z: 348, w: 325, d: 437, floorMaterial: "velence_tolgy", baseboard: true },
  { id: "entry",   label: "01. Előtér",   areaM2: 5.06,  x: 245, z: 0,   w: 190, d: 348, floorMaterial: "velence_tolgy", baseboard: true },
  { id: "wc",      label: "05. WC",       areaM2: 2.06,  x: 435, z: 0,   w: 155, d: 165, floorMaterial: "kaolin_floor",  baseboard: false },
  { id: "bath",    label: "04. Fürdő",    areaM2: 2.67,  x: 435, z: 165, w: 155, d: 183, floorMaterial: "kaolin_floor",  baseboard: false },
  { id: "bedroom", label: "07. Szoba",    areaM2: 11.42, x: 325, z: 348, w: 265, d: 437, floorMaterial: "velence_tolgy", baseboard: true },
  { id: "terrace", label: "08. Terasz 1", areaM2: 11.79, x: 0,   z: 827, w: 590, d: 198, floorMaterial: "terrace_tile",  baseboard: false }
];

// Falak (burkolási magassággal és faloldali csempekiosztással)
export const WALLS = [
  // Külső falak
  { id: "w_north", x1: 0,   z1: -10, x2: 590, z2: -10, thickness: 20, height: 270, exterior: true },
  { id: "w_west",  x1: -15, z1: -20, x2: -15, z2: 827, thickness: 30, height: 270, exterior: true },
  { id: "w_east",  x1: 605, z1: -20, x2: 605, z2: 827, thickness: 30, height: 270, exterior: true },
  { id: "w_south", x1: 0,   z1: 806, x2: 590, z2: 806, thickness: 42, height: 270, exterior: true },

  // Belső válaszfalak (10 cm)
  { id: "w_kitch_entry",        x1: 245, z1: 0,   x2: 245, z2: 170, thickness: 10, height: 270, exterior: false },
  { id: "w_kitch_entry_return", x1: 245, z1: 165, x2: 310, z2: 165, thickness: 10, height: 270, exterior: false },
  { id: "w_wet_west",           x1: 435, z1: 0,   x2: 435, z2: 348, thickness: 10, height: 270, exterior: false },
  { id: "w_wc_bath",     x1: 435, z1: 165, x2: 590, z2: 165, thickness: 10, height: 270, exterior: false },
  { id: "w_bath_bed",    x1: 325, z1: 348, x2: 590, z2: 348, thickness: 10, height: 270, exterior: false },
  { id: "w_mid_bedroom", x1: 325, z1: 348, x2: 325, z2: 785, thickness: 10, height: 270, exterior: false },

  // Terasz határolás
  { id: "w_terrace_west", x1: -20, z1: 827,  x2: -20, z2: 1025, thickness: 40, height: 270, exterior: true },
  { id: "r_south",        x1: 0,   z1: 1025, x2: 590, z2: 1025, thickness: 8,  height: 105, exterior: true, railing: true },
  { id: "r_east",         x1: 590, z1: 827,  x2: 590, z2: 1025, thickness: 8,  height: 105, exterior: true, railing: true }
];

// Falburkolat-panelek a vizes helyiségekben (pontos kiosztás a Burkolatos adatlap és Látványterv alapján)
// Minden panel a belső falsíkon, padlótól `height` cm magasságig, felette alap fehér festés + matt alu élvédő csík!
export const WALL_TILING = [
  // --- FÜRDŐSZOBA (240 cm magasságig) ---
  // Kád mögötti hosszanti (Keleti) fal: ASH 30x60
  { id: "tile_bath_east",  room: "bath", x1: 589.5, z1: 170,   x2: 589.5, z2: 343,   height: 240, material: "ash_wall",    normal: "-x" },
  // Északi, Déli, Nyugati fal: KAOLIN 30x60
  { id: "tile_bath_north", room: "bath", x1: 440,   z1: 170.5, x2: 590,   z2: 170.5, height: 240, material: "kaolin_wall", normal: "+z" },
  { id: "tile_bath_south", room: "bath", x1: 440,   z1: 342.5, x2: 590,   z2: 342.5, height: 240, material: "kaolin_wall", normal: "-z" },
  { id: "tile_bath_west",  room: "bath", x1: 440.5, z1: 170,   x2: 440.5, z2: 343,   height: 240, material: "kaolin_wall", normal: "+x" },

  // --- WC (120 cm magasságig) ---
  // WC mögötti (Keleti) fal: ASH 30x60 (a padkafal előlapján és tetején is Ash!)
  { id: "tile_wc_east",    room: "wc",   x1: 569.5, z1: 56,    x2: 569.5, z2: 160,   height: 120, material: "ash_wall",    normal: "-x" },
  // Északi, Déli, Nyugati fal + akna oldala: KAOLIN 30x60
  { id: "tile_wc_north",   room: "wc",   x1: 440,   z1: 0.5,   x2: 530,   z2: 0.5,   height: 120, material: "kaolin_wall", normal: "+z" },
  { id: "tile_wc_south",   room: "wc",   x1: 440,   z1: 159.5, x2: 590,   z2: 159.5, height: 120, material: "kaolin_wall", normal: "-z" },
  { id: "tile_wc_west",    room: "wc",   x1: 440.5, z1: 0,     x2: 440.5, z2: 160,   height: 120, material: "kaolin_wall", normal: "+x" }
];

// Ajtók (végleges 2026.03.04 adatlap + 03.16 GENPLAN: mindhárom beltéri ajtó BALOS, Kashmir Premium!)
export const DOORS = [
  { id: "d_entry",           wallId: "w_north",    offset: 335, width: 90, height: 214, hinge: "right", swingDir: "inward",  isGlass: false, style: "security_entry" },
  { id: "d_wc",              wallId: "w_wet_west", offset: 58,  width: 75, height: 210, hinge: "left",  swingDir: "outward", isGlass: false, style: "kashmir_cpl" },
  { id: "d_bath",            wallId: "w_wet_west", offset: 202, width: 75, height: 210, hinge: "left",  swingDir: "outward", isGlass: false, style: "kashmir_cpl" },
  { id: "d_bedroom",         wallId: "w_bath_bed", offset: 10,  width: 90, height: 210, hinge: "left",  swingDir: "inward",  isGlass: false, style: "kashmir_cpl" },
  { id: "d_terrace_living",  wallId: "w_south",    offset: 50,  width: 98, height: 240, hinge: "left",  swingDir: "inward",  isGlass: true,  style: "terrace_glass" },
  { id: "d_terrace_bedroom", wallId: "w_south",    offset: 432, width: 98, height: 240, hinge: "right", swingDir: "inward",  isGlass: true,  style: "terrace_glass" }
];

export const WINDOWS = [
  { id: "win_living_fix",  wallId: "w_south", offset: 148, width: 122, sillHeight: 0, height: 240, isFixedGlass: true, style: "terrace_glass" },
  { id: "win_bedroom_fix", wallId: "w_south", offset: 380, width: 52,  sillHeight: 0, height: 240, isFixedGlass: true, style: "terrace_glass" }
];

// Fix szaniterek és gépészeti elemek (2026.03.04 Szaniteres adatlap + Látványterv alapján) — KÖZÉPPONT (x, z)
export const FIXTURES = [
  { id: "fix_shaft",      name: "Konyha akna (Ko)",                  x: 30,  z: 35,  width: 60, depth: 70,  height: 270, elevation: 0,  color: "#f7f6f2" },
  { id: "fix_wc_shaft",   name: "WC gépészeti akna (Kaolin 120-ig)", x: 560, z: 28,  width: 60, depth: 56,  height: 270, elevation: 0,  color: "#f7f6f2", tileMaterial: "kaolin_wall", tileHeight: 120 },
  { id: "fix_wc_cistern", name: "WC padkafal (Ash + tetőlap)",       x: 580, z: 108, width: 20, depth: 104, height: 120, elevation: 0,  color: "#b5a695", tileMaterial: "ash_wall",    tileHeight: 120 },
  { id: "fix_washer",     name: "Mosógép hely (M)",                  x: 475, z: 35,  width: 60, depth: 60,  height: 85,  elevation: 0,  color: "#f3f4f6" },
  { id: "fix_wc",         name: "Ideal Standard iLife A WC (36×54)", x: 543, z: 100, width: 54, depth: 36,  height: 42,  elevation: 10, color: "#ffffff" },
  { id: "fix_wc_sink",    name: "Ideal Standard I. Life S (37×21)",  x: 475, z: 149, width: 37, depth: 21,  height: 15,  elevation: 80, color: "#ffffff" },
  { id: "fix_tub",        name: "Kolpa San Tamia kád (170×70, Kaolin előlap)", x: 555, z: 256, width: 70, depth: 170, height: 56, elevation: 0, color: "#ffffff", apronMaterial: "kaolin_wall" },
  { id: "fix_bath_sink",  name: "V&B Architectura mosdó + szekrény (60×45)",   x: 480, z: 320, width: 60, depth: 45,  height: 55, elevation: 35, color: "#ffffff" },
  { id: "fix_rad",        name: "Radeco Dora fehér radiátor (55×106)",         x: 480, z: 175, width: 55, depth: 10,  height: 106, elevation: 95, color: "#ffffff" }
];

// Kezdő bútorzat (minden mozgatható / törölhető az appban)
// Forgatás: 0° = előlap +Z (Dél), 90° = -X (Nyugat), -90° = +X (Kelet), 180° = -Z (Észak)
export const INITIAL_FURNITURE = [
  // --- 02. Konyha (IKEA KNOXHULT sötétszürke / fehér korpusz) ---
  { id: "f_kitchen_n",       presetId: "kitchen_counter", name: "KNOXHULT Konyhapult (Észak)",   width: 180, depth: 60, height: 90, elevation: 0,   x: 150, z: 30,  rotationY: 0,   color: "#565a5c", locked: false, imageUrl: "./assets/ikea-knoxhult-kitchen.jpg", storeUrl: "https://www.ikea.com/hu/hu/cat/knoxhult-sorozat-33552/", notes: "IKEA KNOXHULT sarok konyha stílus, sötétszürke front / fehér korpusz, 241 000 Ft" },
  { id: "f_kitchen_w",       presetId: "kitchen_counter", name: "KNOXHULT Konyhapult (Nyugat)",  width: 100, depth: 60, height: 90, elevation: 0,   x: 30,  z: 120, rotationY: -90, color: "#565a5c", locked: false, imageUrl: "./assets/ikea-knoxhult-kitchen.jpg", storeUrl: "https://www.ikea.com/hu/hu/cat/knoxhult-sorozat-33552/", notes: "IKEA KNOXHULT sötétszürke front / fehér korpusz" },
  { id: "f_kitchen_upper_n", presetId: "upper_cabinet",   name: "KNOXHULT Felső szekrény (Észak)", width: 180, depth: 31, height: 75, elevation: 145, x: 150, z: 16,  rotationY: 0,   color: "#565a5c", locked: false, imageUrl: "./assets/ikea-knoxhult-kitchen.jpg", storeUrl: "https://www.ikea.com/hu/hu/cat/knoxhult-sorozat-33552/", notes: "145 cm magasságban falra szerelt felső szekrénysor" },
  { id: "f_fridge",          name: "Hűtőgép (H)",                                                 width: 60,  depth: 60, height: 200, elevation: 0,  x: 30,  z: 200, rotationY: -90, color: "#e2e6ea", locked: false },

  // --- 01. Előtér (ám.a.s. 216 cm) ---
  { id: "f_wardrobe_e", name: "Előszoba szekrény (max 201H)",  width: 55,  depth: 158, height: 201, elevation: 0, x: 279, z: 80,  rotationY: 0,   color: "#e2d5c1", locked: false },

  // --- 03. Étkező (IKEA ÅLHULT fekete/barna, 120/170×80×75 cm) ---
  { id: "f_dining",     presetId: "alhult_table",  name: "IKEA ÅLHULT Étkezőasztal (120/170×80)", width: 120, depth: 80, height: 75, elevation: 0, x: 100, z: 305, rotationY: 0,   color: "#7d5a3e", locked: false, imageUrl: "./assets/ikea-alhult-dining.jpg", storeUrl: "https://www.ikea.com/hu/hu/p/alhult-meghosszabbithato-asztal-fekete-barna-20600789/", notes: "Fekete/barna kőris furnér, 120/170×80×75 cm bővíthető, 59 990 Ft (SKU 206.007.89)" },
  { id: "f_d_chair_1",  presetId: "slatted_chair", name: "Étkezőszék (fekete léces)",              width: 45,  depth: 51, height: 95, elevation: 0, x: 70,  z: 256, rotationY: 0,   color: "#242527", locked: false, imageUrl: "./assets/ikea-alhult-dining.jpg", notes: "Fekete magas léces háttámlás étkezőszék" },
  { id: "f_d_chair_2",  presetId: "slatted_chair", name: "Étkezőszék (fekete léces)",              width: 45,  depth: 51, height: 95, elevation: 0, x: 130, z: 256, rotationY: 0,   color: "#242527", locked: false, imageUrl: "./assets/ikea-alhult-dining.jpg", notes: "Fekete magas léces háttámlás étkezőszék" },
  { id: "f_d_chair_3",  presetId: "slatted_chair", name: "Étkezőszék (fekete léces)",              width: 45,  depth: 51, height: 95, elevation: 0, x: 70,  z: 354, rotationY: 180, color: "#242527", locked: false, imageUrl: "./assets/ikea-alhult-dining.jpg", notes: "Fekete magas léces háttámlás étkezőszék" },
  { id: "f_d_chair_4",  presetId: "slatted_chair", name: "Étkezőszék (fekete léces)",              width: 45,  depth: 51, height: 95, elevation: 0, x: 130, z: 354, rotationY: 180, color: "#242527", locked: false, imageUrl: "./assets/ikea-alhult-dining.jpg", notes: "Fekete magas léces háttámlás étkezőszék" },

  // --- 06. Nappali (IKEA FRIHETEN Faringe barna-narancssárga, 230×151×86 cm) ---
  { id: "f_rug_living", name: "Nappali szőnyeg",                                        width: 220, depth: 160, height: 2,  elevation: 0, x: 165, z: 545, rotationY: 90,  color: "#dad4c8", locked: false },
  { id: "f_sofa",       presetId: "friheten_sofa", name: "IKEA FRIHETEN Sarokkanapé (230×151)", width: 230, depth: 151, height: 86, elevation: 0, x: 244, z: 545, rotationY: 90, color: "#b56835", locked: false, imageUrl: "./assets/ikea-friheten-sofa.jpg", storeUrl: "https://www.ikea.com/hu/hu/cat/friheten-sorozat-20653/", notes: "Faringe barna-narancssárga, ágyazható tárolóval (140×204 cm fekvőfelület), 179 900 Ft. Megfordítható ottomán!" },
  { id: "f_lamp_living", presetId: "floor_lamp",   name: "IKEA FLYGHÖJD Állólámpa",             width: 36,  depth: 36,  height: 143, elevation: 0, x: 292, z: 688, rotationY: 0, color: "#76826d", locked: false, imageUrl: "./assets/ikea-flyghojd-lamp.jpg", storeUrl: "https://www.ikea.com/hu/hu/p/flyghoejd-allolampa-sargarez-zold-szurke-30543835/", notes: "Sárgaréz / zöld-szürke, M 143 cm, ernyő Ø 36 cm, talp Ø 24 cm, 17 990 Ft (SKU 305.438.35)" },
  { id: "f_coffee",     presetId: "ortrask_table", name: "IKEA ÖRTRÄSK Dohányzóasztal (110×68)", width: 110, depth: 68, height: 35, elevation: 0, x: 115, z: 575, rotationY: 90, color: "#8d6847", locked: false, imageUrl: "./assets/ikea-ortrask-coffee.jpg", storeUrl: "https://www.ikea.com/hu/hu/p/oertraesk-dohanyzoasztal-barna-koris-furner-10635845/", notes: "Barna kőris furnér, ovális, 110×68×35 cm, 59 990 Ft (SKU 106.358.45)" },
  { id: "f_tv",         name: "TV állvány",                                             width: 160, depth: 40,  height: 50, elevation: 0, x: 20,  z: 545, rotationY: -90, color: "#ebe8e2", locked: false },
  { id: "f_plant_liv",  name: "Szobanövény",                                            width: 44,  depth: 44,  height: 135, elevation: 0, x: 285, z: 745, rotationY: 0,  color: "#637a5e", locked: false },

  // --- 07. Szoba ---
  { id: "f_bed",        name: "Franciaágy (160×200)",          width: 170, depth: 205, height: 95,  elevation: 0, x: 488, z: 555, rotationY: 90,  color: "#d8d2c7", locked: false },
  { id: "f_night_1",    name: "Éjjeliszekrény B",              width: 40,  depth: 38,  height: 52,  elevation: 0, x: 571, z: 448, rotationY: 90,  color: "#c2a683", locked: false },
  { id: "f_night_2",    name: "Éjjeliszekrény J",              width: 40,  depth: 38,  height: 52,  elevation: 0, x: 571, z: 662, rotationY: 90,  color: "#c2a683", locked: false },
  { id: "f_wardrobe_b", name: "Hálószoba gardrób",             width: 155, depth: 60,  height: 236, elevation: 0, x: 510, z: 383, rotationY: 0,   color: "#e2d5c1", locked: false },

  // --- 08. Terasz 1 ---
  { id: "f_t_sofa",     name: "Terasz kanapé",                 width: 180, depth: 75,  height: 75,  elevation: 0, x: 455, z: 982, rotationY: 180, color: "#8f968e", locked: false },
  { id: "f_t_table",    name: "Terasz asztal",                 width: 80,  depth: 80,  height: 74,  elevation: 0, x: 135, z: 935, rotationY: 0,   color: "#c8a98a", locked: false },
  { id: "f_t_chair_1",  name: "Terasz szék",                   width: 44,  depth: 46,  height: 78,  elevation: 0, x: 70,  z: 935, rotationY: -90, color: "#6b756a", locked: false },
  { id: "f_t_chair_2",  name: "Terasz szék",                   width: 44,  depth: 46,  height: 78,  elevation: 0, x: 200, z: 935, rotationY: 90,  color: "#6b756a", locked: false }
];
