/**
 * planner3d.js — Single-source-of-truth Three.js (WebGLRenderer) engine
 * powering both 2D Top-Down Floorplan (OrthographicCamera) and
 * 3D Orbit View (PerspectiveCamera) from the exact same scene and state.
 *
 * Coordinate convention:
 *   Input / state: integer centimeters (x = east/west, z = north/south, y = height up)
 *   Three.js world: meters (cm * 0.01)
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  APARTMENT_META,
  DOOR_STYLES,
  DOORS,
  FIXTURES,
  ROOMS,
  WALL_TILING,
  WALLS,
  WINDOWS,
} from './layout.js';
import { makeSurfaceMaterial } from './textures.js';

const CM = 0.01;
const BG_COLOR = 0xf4f3f0;
const ACCENT_COLOR = 0x2c5f4f;
const CUTAWAY_HEIGHT_CM = 120;
const ALUMINUM_COLOR = 0xcfd3d6;

const FLOOR_COLORS = {
  oak_aqua: { base: '#d8c3a5', plank: '#cbb18d', seam: '#b59870' },
  oak_std: { base: '#cfa97e', plank: '#c0986b', seam: '#a68055' },
  tile_bath: { base: '#e6e4df', plank: '#dcd9d2', seam: '#c2beb5' },
  tile_out: { base: '#cbc7be', plank: '#bfbbb1', seam: '#a4a096' },
  light_oak: { base: '#d8c2a1', plank: '#cbb08a', seam: '#b5976f' },
  dark_walnut: { base: '#7d5d44', plank: '#6d5039', seam: '#553c29' },
  gray_tile: { base: '#c9cac6', plank: '#bebfb9', seam: '#a3a59e' },
  decking: { base: '#9e8063', plank: '#8e7155', seam: '#6f563f' },
};

function getRoomW(r) { return r.width ?? r.w ?? 0; }
function getRoomD(r) { return r.depth ?? r.d ?? 0; }
function getWallStart(w) { return w.start ?? { x: w.x1 ?? 0, z: w.z1 ?? 0 }; }
function getWallEnd(w) { return w.end ?? { x: w.x2 ?? 0, z: w.z2 ?? 0 }; }
function isWallExterior(w) { return Boolean(w.isExterior ?? w.exterior); }
function isWallRailing(w) { return Boolean(w.isRailing ?? w.railing); }

function disposeObject(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (m.normalMap) m.normalMap.dispose();
        if (m.roughnessMap) m.roughnessMap.dispose();
        m.dispose();
      }
    }
  });
}

function createFloorTexture(materialId) {
  const palette = FLOOR_COLORS[materialId] || FLOOR_COLORS.oak_aqua || FLOOR_COLORS.light_oak;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, size, size);

  if (materialId === 'gray_tile' || materialId === 'tile_bath' || materialId === 'tile_out') {
    const step = 64;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const shade = ((x / step + y / step) % 2 === 0) ? palette.base : palette.plank;
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, step, step);
        ctx.strokeStyle = palette.seam;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.5, y + 0.5, step - 1, step - 1);
      }
    }
  } else if (materialId === 'decking') {
    const strip = 24;
    for (let y = 0; y < size; y += strip) {
      ctx.fillStyle = (Math.floor(y / strip) % 2 === 0) ? palette.base : palette.plank;
      ctx.fillRect(0, y, size, strip - 2);
      ctx.fillStyle = palette.seam;
      ctx.fillRect(0, y + strip - 2, size, 2);
    }
  } else {
    // Wood planks (light_oak / dark_walnut)
    const plankH = 32;
    for (let row = 0; row < size / plankH; row++) {
      const y = row * plankH;
      const offset = (row % 2) * 80;
      ctx.fillStyle = row % 2 === 0 ? palette.base : palette.plank;
      ctx.fillRect(0, y, size, plankH);

      // Subtle grain lines
      ctx.strokeStyle = 'rgba(0,0,0,0.045)';
      ctx.lineWidth = 1;
      for (let g = 4; g < plankH; g += 7) {
        ctx.beginPath();
        ctx.moveTo(0, y + g);
        ctx.lineTo(size, y + g);
        ctx.stroke();
      }

      // Horizontal seam
      ctx.fillStyle = palette.seam;
      ctx.fillRect(0, y + plankH - 1, size, 1);

      // Staggered vertical joint
      const jx = (offset + row * 47) % size;
      ctx.fillRect(jx, y, 1, plankH);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Computes exact axis-aligned footprint rectangle for a wall in cm.
 */
function getWallRectCm(wall) {
  const s = getWallStart(wall);
  const e = getWallEnd(wall);
  const isHoriz = Math.abs(e.z - s.z) <= Math.abs(e.x - s.x);
  const ext = isWallExterior(wall);
  const t = wall.thickness || 12;
  const bw = APARTMENT_META.boundingWidth || 590;
  const bd = APARTMENT_META.boundingDepth || 785;

  if (isHoriz) {
    const xMinRaw = Math.min(s.x, e.x);
    const xMaxRaw = Math.max(s.x, e.x);
    const minX = xMinRaw - (wall.extendStart || 0);
    const maxX = xMaxRaw + (wall.extendEnd || 0);
    const minZ = s.z - t / 2;
    const maxZ = s.z + t / 2;
    let outward = { x: 0, z: 0 };
    if (ext) {
      outward = s.z < bd / 2 ? { x: 0, z: -1 } : { x: 0, z: 1 };
    }
    return { isHoriz: true, minX, maxX, minZ, maxZ, thickness: t, originS: xMinRaw, outward };
  } else {
    const zMinRaw = Math.min(s.z, e.z);
    const zMaxRaw = Math.max(s.z, e.z);
    const minZ = zMinRaw - (wall.extendStart || 0);
    const maxZ = zMaxRaw + (wall.extendEnd || 0);
    const minX = s.x - t / 2;
    const maxX = s.x + t / 2;
    let outward = { x: 0, z: 0 };
    if (ext) {
      outward = s.x < bw / 2 ? { x: -1, z: 0 } : { x: 1, z: 0 };
    }
    return { isHoriz: false, minX, maxX, minZ, maxZ, thickness: t, originS: zMinRaw, outward };
  }
}

function getApartmentBoundsCm() {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const r of ROOMS) {
    minX = Math.min(minX, r.x);
    maxX = Math.max(maxX, r.x + getRoomW(r));
    minZ = Math.min(minZ, r.z);
    maxZ = Math.max(maxZ, r.z + getRoomD(r));
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width: maxX - minX,
    depth: maxZ - minZ,
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
  };
}

function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.04,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

function addBox(group, wCm, hCm, dCm, xCm, yCm, zCm, mat, castShadow = true, receiveShadow = true) {
  const geo = new THREE.BoxGeometry(wCm * CM, hCm * CM, dCm * CM);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(xCm * CM, yCm * CM, zCm * CM);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  group.add(mesh);
  return mesh;
}

/**
 * Builds clean architectural 3D geometry for each furniture item.
 * Local origin is centered horizontally (x=0, z=0) with bottom resting at y=0.
 */
function buildFurnitureModel(item) {
  const group = new THREE.Group();
  const w = item.width;
  const d = item.depth;
  const h = item.height;
  const baseColor = item.color || '#c9c4bb';
  const mainMat = makeMat(baseColor, { roughness: 0.75 });
  const darkMat = makeMat('#4d4b46', { roughness: 0.65, metalness: 0.1 });
  const lightMat = makeMat('#f2f0ec', { roughness: 0.8 });
  const woodLegMat = makeMat('#7f6448', { roughness: 0.72 });

  const preset = item.presetId || 'box';

  if (preset === 'sofa') {
    const legH = Math.min(10, h * 0.14);
    const armW = Math.min(16, w * 0.1);
    const backD = Math.min(18, d * 0.22);
    const seatH = (h - legH) * 0.48;
    // Base frame
    addBox(group, w - armW * 2, seatH * 0.55, d - backD, 0, legH + seatH * 0.275, backD * 0.5, mainMat);
    // Seat cushions
    const cushCount = w >= 170 ? 3 : 2;
    const cushW = (w - armW * 2 - 4) / cushCount;
    for (let i = 0; i < cushCount; i++) {
      const cx = -(w - armW * 2 - 4) / 2 + cushW * (i + 0.5);
      addBox(group, cushW - 2, seatH * 0.5, d - backD - 4, cx, legH + seatH * 0.78, backD * 0.5 + 1, mainMat);
    }
    // Backrest
    addBox(group, w, h - legH, backD, 0, legH + (h - legH) / 2, -d / 2 + backD / 2, mainMat);
    // Arms
    const armH = (h - legH) * 0.72;
    addBox(group, armW, armH, d, -w / 2 + armW / 2, legH + armH / 2, 0, mainMat);
    addBox(group, armW, armH, d, w / 2 - armW / 2, legH + armH / 2, 0, mainMat);
    // Legs
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, 4, legH, 4, sx * (w / 2 - 8), legH / 2, sz * (d / 2 - 8), woodLegMat);
      }
    }
  } else if (preset === 'friheten_sofa') {
    const legH = 5;
    const armW = 13;
    const backD = 16;
    const seatH = 44 - legH;
    const mainD = 88;
    const chaiseW = 84;
    const footMat = makeMat('#242527', { roughness: 0.55 });
    const seamMat = makeMat('#8d4e24', { roughness: 0.85 });
    const fabricMat = makeMat(baseColor || '#b56835', { roughness: 0.82, metalness: 0.01 });

    // Back frame (full width, height 66 cm)
    addBox(group, w, 66 - legH, backD, 0, legH + (66 - legH) / 2, -d / 2 + backD / 2, fabricMat);

    // Main seat base (right side when facing sofa)
    const mainW = w - chaiseW;
    const mainCenterX = w / 2 - mainW / 2;
    addBox(group, mainW - armW, seatH, mainD - backD, mainCenterX - armW / 2, legH + seatH / 2, -d / 2 + backD + (mainD - backD) / 2, fabricMat);
    // Subtle pull-out drawer seam & straps hint on front of main section
    addBox(group, mainW - armW - 4, 1.2, 0.8, mainCenterX - armW / 2, legH + seatH * 0.52, -d / 2 + mainD + 0.2, seamMat, false);

    // Chaise longue (left side, full depth 151 cm)
    const chaiseCenterX = -w / 2 + chaiseW / 2;
    addBox(group, chaiseW, seatH, d - backD, chaiseCenterX, legH + seatH / 2, -d / 2 + backD + (d - backD) / 2, fabricMat);
    // Slight seat division seam between chaise & main seat
    addBox(group, 1.2, seatH + 0.4, mainD - backD, -w / 2 + chaiseW, legH + seatH / 2, -d / 2 + backD + (mainD - backD) / 2, seamMat, false);

    // Left full-depth slim armrest (along chaise)
    addBox(group, armW, 62 - legH, d, -w / 2 + armW / 2, legH + (62 - legH) / 2, 0, fabricMat);
    // Right slim armrest (along main section)
    addBox(group, armW, 62 - legH, mainD, w / 2 - armW / 2, legH + (62 - legH) / 2, -d / 2 + mainD / 2, fabricMat);

    // 3 plump back cushions (up to 86 cm total height)
    const innerSpan = w - armW * 2 - 4;
    const cw = (innerSpan - 4) / 3;
    for (let i = 0; i < 3; i++) {
      const cx = -innerSpan / 2 + cw * (i + 0.5) + i * 2;
      addBox(group, cw, 44, 18, cx, 42 + 22, -d / 2 + backD + 8, fabricMat);
    }

    // Dark cylindrical feet
    const feet = [
      [-w / 2 + 8, -d / 2 + 8],
      [-w / 2 + 8, d / 2 - 8],
      [-w / 2 + chaiseW - 8, d / 2 - 8],
      [w / 2 - 8, -d / 2 + 8],
      [w / 2 - 8, -d / 2 + mainD - 8],
      [0, -d / 2 + mainD - 8],
    ];
    for (const [fx, fz] of feet) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, legH * CM, 10), footMat);
      foot.position.set(fx * CM, (legH / 2) * CM, fz * CM);
      group.add(foot);
    }
  } else if (preset === 'armchair') {
    const legH = 12;
    const armW = 11;
    const backD = 15;
    const seatH = (h - legH) * 0.48;
    addBox(group, w - armW * 2, seatH, d - backD, 0, legH + seatH / 2, backD * 0.5, mainMat);
    addBox(group, w, h - legH, backD, 0, legH + (h - legH) / 2, -d / 2 + backD / 2, mainMat);
    addBox(group, armW, (h - legH) * 0.7, d, -w / 2 + armW / 2, legH + (h - legH) * 0.35, 0, mainMat);
    addBox(group, armW, (h - legH) * 0.7, d, w / 2 - armW / 2, legH + (h - legH) * 0.35, 0, mainMat);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, 4, legH, 4, sx * (w / 2 - 7), legH / 2, sz * (d / 2 - 7), woodLegMat);
      }
    }
  } else if (preset === 'double_bed') {
    const frameH = Math.min(26, h * 0.3);
    const mattressH = Math.min(24, h * 0.28);
    const headD = 12;
    // Frame
    addBox(group, w, frameH, d - headD, 0, frameH / 2, headD / 2, woodLegMat);
    // Headboard
    addBox(group, w, h, headD, 0, h / 2, -d / 2 + headD / 2, mainMat);
    // Mattress
    addBox(group, w - 8, mattressH, d - headD - 6, 0, frameH + mattressH / 2, headD / 2, lightMat);
    // Blanket fold
    addBox(group, w - 6, mattressH + 2, (d - headD) * 0.56, 0, frameH + (mattressH + 2) / 2, d * 0.16, mainMat);
    // Two pillows
    const pw = Math.min(62, (w - 28) / 2);
    addBox(group, pw, 11, 38, -w / 4, frameH + mattressH + 5.5, -d / 2 + headD + 26, lightMat);
    addBox(group, pw, 11, 38, w / 4, frameH + mattressH + 5.5, -d / 2 + headD + 26, lightMat);
  } else if (preset === 'alhult_table') {
    const blackMat = makeMat('#242527', { roughness: 0.58, metalness: 0.08 });
    const topMat = makeMat(baseColor || '#7d5a3e', { roughness: 0.52, metalness: 0.03 });
    const topH = 2.6;
    const apronH = 7.5;
    const overhang = 4.5;
    const legT = 5.4;
    const legH = h - topH;
    // Warm stained ash-veneer tabletop
    addBox(group, w, topH, d, 0, h - topH / 2, 0, topMat);
    // Matte black apron skirt recessed under tabletop
    const frameW = w - overhang * 2;
    const frameD = d - overhang * 2;
    addBox(group, frameW, apronH, 2.2, 0, h - topH - apronH / 2, -frameD / 2 + legT / 2, blackMat);
    addBox(group, frameW, apronH, 2.2, 0, h - topH - apronH / 2, frameD / 2 - legT / 2, blackMat);
    addBox(group, 2.2, apronH, frameD, -frameW / 2 + legT / 2, h - topH - apronH / 2, 0, blackMat);
    addBox(group, 2.2, apronH, frameD, frameW / 2 - legT / 2, h - topH - apronH / 2, 0, blackMat);
    // 4 sturdy square matte black legs
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, legT, legH, legT, sx * (frameW / 2 - legT / 2), legH / 2, sz * (frameD / 2 - legT / 2), blackMat);
      }
    }
  } else if (preset === 'slatted_chair') {
    const blackMat = makeMat(baseColor || '#242527', { roughness: 0.55, metalness: 0.08 });
    const cushionMat = makeMat('#2e3033', { roughness: 0.62, metalness: 0.04 });
    const seatY = 45;
    const legT = 3.2;
    // Seat apron & dark padded seat cushion
    addBox(group, w - 2, 4.5, d - 6, 0, seatY - 2.5, 1, blackMat);
    addBox(group, w - 1, 3.8, d - 7, 0, seatY + 1.8, 1.5, cushionMat);
    // Front legs
    for (const sx of [-1, 1]) {
      addBox(group, legT, seatY, legT, sx * (w / 2 - 2.5), seatY / 2, d / 2 - 3.5, blackMat);
    }
    // Low side stretchers & back stretcher
    for (const sx of [-1, 1]) {
      addBox(group, 2, 2.4, d - 9, sx * (w / 2 - 2.5), 14, 0, blackMat);
    }
    addBox(group, w - 6, 2.4, 2, 0, 14, -d / 2 + 4.5, blackMat);
    // High slatted backrest group (subtle rake backwards)
    const backG = new THREE.Group();
    backG.position.set(0, 0, (-d / 2 + 4.5) * CM);
    // Full-height rear legs/stiles
    for (const sx of [-1, 1]) {
      addBox(backG, legT, h, legT, sx * (w / 2 - 2.5), h / 2, 0, blackMat);
    }
    // Top rail & lower rail
    const backSpan = w - 6;
    addBox(backG, backSpan, 5.2, 2.4, 0, h - 2.8, 0, blackMat);
    addBox(backG, backSpan, 3.2, 2.2, 0, seatY + 6, 0, blackMat);
    // 5 vertical slender slats
    const slatCount = 5;
    const slatH = h - seatY - 10;
    for (let i = 0; i < slatCount; i++) {
      const sx = -((backSpan - 10) / 2) + (i / (slatCount - 1)) * (backSpan - 10);
      addBox(backG, 1.8, slatH, 1.6, sx, seatY + 7.5 + slatH / 2, 0, blackMat);
    }
    group.add(backG);
  } else if (preset === 'ortrask_table') {
    const ashMat = makeMat(baseColor || '#8d6847', { roughness: 0.56, metalness: 0.02 });
    const topH = 3.0;
    const legH = h - topH;
    // True oval tabletop (110 x 68 cm scaled smoothly to w x d)
    const topGeo = new THREE.CylinderGeometry(0.5, 0.5, topH * CM, 36);
    topGeo.scale(w * CM, 1, d * CM);
    const topMesh = new THREE.Mesh(topGeo, ashMat);
    topMesh.position.y = (h - topH / 2) * CM;
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    group.add(topMesh);
    // 4 sturdy thick cylindrical solid ash legs
    const legRad = 3.8 * CM;
    const legGeo = new THREE.CylinderGeometry(legRad, legRad, legH * CM, 18);
    const offX = w * 0.31;
    const offZ = d * 0.25;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, ashMat);
        leg.position.set(sx * offX * CM, (legH / 2) * CM, sz * offZ * CM);
        leg.castShadow = true;
        leg.receiveShadow = true;
        group.add(leg);
      }
    }
  } else if (preset === 'floor_lamp') {
    const brassMat = makeMat('#c5a86a', { metalness: 0.78, roughness: 0.30 });
    const stemMat = makeMat('#64715b', { roughness: 0.55, metalness: 0.15 });
    const shadeMat = makeMat(baseColor || '#76826d', { roughness: 0.88, side: THREE.DoubleSide });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });

    const baseR = 12 * CM; // 24 cm diameter
    const lowerH = h * 0.60;
    const upperH = h * 0.24;
    const shadeH = h * 0.18;

    // Weighted round brass base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.92, baseR, 0.025, 24), brassMat);
    base.position.y = 0.0125;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Lower green-grey slender tube
    const lowerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, lowerH * CM, 12), stemMat);
    lowerStem.position.y = (2.5 + lowerH / 2) * CM;
    lowerStem.castShadow = true;
    group.add(lowerStem);

    // Decorative brass collar ring between stems
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 16), brassMat);
    collar.position.y = (2.5 + lowerH) * CM;
    group.add(collar);

    // Upper brushed brass tube
    const upperStem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, upperH * CM, 12), brassMat);
    upperStem.position.y = (2.5 + lowerH + upperH / 2) * CM;
    upperStem.castShadow = true;
    group.add(upperStem);

    // Brass socket ring under shade
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.04, 16), brassMat);
    socket.position.y = (2.5 + lowerH + upperH) * CM;
    group.add(socket);

    // Warm opal bulb hint inside shade
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 14), bulbMat);
    bulb.position.y = (h - shadeH * 0.55) * CM;
    group.add(bulb);

    // Tapered green-grey fabric lampshade (36 cm bottom diameter)
    const shadeBottomR = (Math.max(24, w) / 2) * CM;
    const shadeTopR = shadeBottomR * 0.62;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(shadeTopR, shadeBottomR, shadeH * CM, 28, 1, true), shadeMat);
    shade.position.y = (h - shadeH / 2) * CM;
    shade.castShadow = true;
    group.add(shade);
  } else if (preset === 'dining_table' || preset === 'desk' || preset === 'coffee_table') {
    const topH = Math.max(3, Math.min(5, h * 0.08));
    addBox(group, w, topH, d, 0, h - topH / 2, 0, mainMat);
    const legT = preset === 'coffee_table' ? 4 : 5;
    const legH = h - topH;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, legT, legH, legT, sx * (w / 2 - legT - 3), legH / 2, sz * (d / 2 - legT - 3), preset === 'desk' ? darkMat : woodLegMat);
      }
    }
  } else if (preset === 'chair') {
    const seatY = h * 0.54;
    const seatT = 4;
    addBox(group, w, seatT, d, 0, seatY, 0, mainMat);
    addBox(group, w, h - seatY, 5, 0, seatY + (h - seatY) / 2, -d / 2 + 2.5, mainMat);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, 3, seatY, 3, sx * (w / 2 - 4), seatY / 2, sz * (d / 2 - 4), woodLegMat);
      }
    }
  } else if (preset === 'tv_console') {
    const legH = 10;
    const bodyH = h - legH;
    addBox(group, w, bodyH, d, 0, legH + bodyH / 2, 0, mainMat);
    // Subtle dark TV silhouette on top
    const tvW = Math.min(w * 0.78, 130);
    const tvH = tvW * 0.56;
    addBox(group, tvW, tvH, 3.5, 0, h + tvH / 2 + 6, -2, darkMat);
    addBox(group, 22, 6, 12, 0, h + 3, -2, darkMat);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, 3, legH, 3, sx * (w / 2 - 6), legH / 2, sz * (d / 2 - 5), darkMat);
      }
    }
  } else if (preset === 'kitchen_counter') {
    const toeH = 10;
    const topH = 3.5;
    const whiteMat = makeMat('#f4f3ef', { roughness: 0.72, metalness: 0.02 });
    const frontMat = makeMat(baseColor || '#565a5c', { roughness: 0.58, metalness: 0.04 });
    const seamMat = makeMat('#3a3d3f', { roughness: 0.85 });
    const bodyH = h - toeH - topH;
    // White plinth / kickplate (KNOXHULT signature white base)
    addBox(group, w - 0.5, toeH, d - 5, 0, toeH / 2, -1.5, whiteMat);
    // White carcass & side panels
    addBox(group, w, bodyH, d - 3, 0, toeH + bodyH / 2, -1.5, whiteMat);
    // Matte dark gray front door/drawer panels
    const panelCount = w >= 150 ? 3 : 2;
    const panelW = (w - 1.2 - (panelCount - 1) * 0.8) / panelCount;
    for (let i = 0; i < panelCount; i++) {
      const px = -((w - 1.2) / 2) + panelW * (i + 0.5) + i * 0.8;
      addBox(group, panelW, bodyH - 1, 2.0, px, toeH + bodyH / 2, d / 2 - 1.2, frontMat, true, true);
      // Subtle top drawer seam line on right-most unit (like KNOXHULT)
      if (i === panelCount - 1) {
        addBox(group, panelW - 1, 0.8, 0.6, px, toeH + bodyH * 0.72, d / 2 + 0.1, seamMat, false);
        addBox(group, panelW - 1, 0.8, 0.6, px, toeH + bodyH * 0.36, d / 2 + 0.1, seamMat, false);
      }
    }
    // Light stone/white laminate countertop
    addBox(group, w + 1, topH, d + 1.5, 0, h - topH / 2, 0.25, makeMat('#f2f1ed', { roughness: 0.52 }));
    // Subtle sink & black induction hob hints on wide run
    if (w >= 140) {
      addBox(group, 50, 1.5, 40, -w * 0.22, h + 0.4, 0, makeMat('#a3a7aa', { metalness: 0.45, roughness: 0.32 }), false);
      addBox(group, 56, 1.2, 46, w * 0.24, h + 0.4, 0, makeMat('#26282a', { roughness: 0.22, metalness: 0.2 }), false);
    }
  } else if (preset === 'upper_cabinet') {
    const whiteMat = makeMat('#f4f3ef', { roughness: 0.72, metalness: 0.02 });
    const frontMat = makeMat(baseColor || '#565a5c', { roughness: 0.58, metalness: 0.04 });
    // White side carcass
    addBox(group, w, h, d - 2.2, 0, h / 2, -1.1, whiteMat);
    // Matte dark gray front doors with crisp vertical gaps
    const doorCount = w >= 150 ? 3 : 2;
    const doorW = (w - 1.0 - (doorCount - 1) * 0.8) / doorCount;
    for (let i = 0; i < doorCount; i++) {
      const dx = -((w - 1.0) / 2) + doorW * (i + 0.5) + i * 0.8;
      addBox(group, doorW, h - 0.8, 2.0, dx, h / 2, d / 2 - 1.0, frontMat, true, true);
    }
  } else if (preset === 'wardrobe' || preset === 'fridge' || preset === 'nightstand') {
    addBox(group, w, h, d, 0, h / 2, 0, mainMat);
    // Subtle front door seam
    const seamMat = makeMat('#6d6a64', { roughness: 0.8 });
    if (preset === 'wardrobe') {
      addBox(group, 1.2, h - 6, 1, 0, h / 2, d / 2 + 0.5, seamMat, false);
    } else if (preset === 'fridge') {
      addBox(group, w - 4, 1.5, 1, 0, h * 0.36, d / 2 + 0.5, seamMat, false);
      addBox(group, 2, 24, 2, -w / 2 + 7, h * 0.52, d / 2 + 1.5, darkMat, false);
    } else if (preset === 'nightstand') {
      addBox(group, w - 6, 1.2, 1, 0, h * 0.55, d / 2 + 0.5, seamMat, false);
    }
  } else if (preset === 'vanity') {
    addBox(group, w, h - 6, d, 0, (h - 6) / 2, 0, mainMat);
    addBox(group, w + 2, 6, d + 2, 0, h - 3, 0, lightMat);
    addBox(group, Math.min(44, w * 0.65), 2, Math.min(30, d * 0.65), 0, h + 0.5, 0, makeMat('#cfd6d8', { roughness: 0.25 }), false);
  } else if (preset === 'shower') {
    addBox(group, w, 6, d, 0, 3, 0, lightMat, false, true);
    const glassMat = makeMat('#cfe0e2', { transparent: true, opacity: 0.35, roughness: 0.15, side: THREE.DoubleSide });
    addBox(group, 2, h - 6, d, -w / 2 + 1, 6 + (h - 6) / 2, 0, glassMat, false, false);
    addBox(group, w, h - 6, 2, 0, 6 + (h - 6) / 2, -d / 2 + 1, glassMat, false, false);
  } else if (preset === 'rug') {
    addBox(group, w, Math.max(1.5, h), d, 0, Math.max(1.5, h) / 2, 0, mainMat, false, true);
  } else if (preset === 'plant') {
    const potH = Math.min(36, h * 0.32);
    const potGeo = new THREE.CylinderGeometry((w * 0.32) * CM, (w * 0.24) * CM, potH * CM, 14);
    const pot = new THREE.Mesh(potGeo, makeMat('#b8896c', { roughness: 0.85 }));
    pot.position.y = (potH / 2) * CM;
    pot.castShadow = true;
    pot.receiveShadow = true;
    group.add(pot);

    const trunkGeo = new THREE.CylinderGeometry(0.018, 0.024, (h * 0.42) * CM, 8);
    const trunk = new THREE.Mesh(trunkGeo, woodLegMat);
    trunk.position.y = (potH + h * 0.18) * CM;
    trunk.castShadow = true;
    group.add(trunk);

    const leafMat = makeMat(baseColor, { roughness: 0.88 });
    const crownSpecs = [
      { r: w * 0.44, ox: 0, oy: h * 0.72, oz: 0 },
      { r: w * 0.32, ox: w * 0.18, oy: h * 0.62, oz: d * 0.12 },
      { r: w * 0.3, ox: -w * 0.16, oy: h * 0.65, oz: -d * 0.1 },
    ];
    for (const c of crownSpecs) {
      const geo = new THREE.DodecahedronGeometry(c.r * CM, 1);
      const mesh = new THREE.Mesh(geo, leafMat);
      mesh.position.set(c.ox * CM, c.oy * CM, c.oz * CM);
      mesh.castShadow = true;
      group.add(mesh);
    }
  } else {
    // Clean architectural custom box with subtle edge trim
    addBox(group, w, h, d, 0, h / 2, 0, mainMat);
  }

  return group;
}

export class Planner3D {
  constructor(container, overlayContainer, callbacks = {}) {
    this.container = container;
    this.overlayContainer = overlayContainer;
    this.cb = callbacks;

    this.bounds = getApartmentBoundsCm();
    this.viewMode = '3d';         // '3d' | '2d'
    this.wallMode = 'auto';       // 'full' | 'cutaway' | 'auto'
    this.doorsOpen = false;       // false = closed, true = slightly open (30°)
    this.showSwingArcs = true;    // faint red floor swing arcs
    this.snapToGrid = true;
    this.snapToWall = true;
    this.measureMode = false;
    this.readOnly = false;        // mobile viewer mode disables drag repositioning

    this.selectedId = null;
    this.state = null;
    this.furnitureMap = new Map(); // id -> { group, item, data }
    this.wallEntries = [];         // { id, group, wall, rect, outward }
    this.measurePoints = [];       // [{x, z} in cm]

    this.draggingItem = null;
    this.dragOffset = new THREE.Vector3();
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.dragMoved = false;
    this.pointerDownPos = { x: 0, y: 0 };

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();

    this._initScene();
    this._initOverlays();
    this._bindEvents();
    this._resize();
    this._animate();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BG_COLOR);

    // WebGLRenderer (explicitly NOT WebGPU for desktop + iPhone Safari stability)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    const cx = this.bounds.cx * CM;
    const cz = this.bounds.cz * CM;

    // 3D Perspective Camera
    this.perspCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    this.perspCamera.position.set(cx + 5.8, 7.2, cz + 8.4);

    // 2D Top-Down Orthographic Camera (exact same scene!)
    this.orthoCamera = new THREE.OrthographicCamera(-6, 6, 4.5, -4.5, 0.1, 40);
    this.orthoCamera.position.set(cx, 16, cz);
    this.orthoCamera.up.set(0, 0, -1); // North (-Z) points UP on screen
    this.orthoCamera.lookAt(cx, 0, cz);

    this.activeCamera = this.perspCamera;

    // Separate OrbitControls for 3D and 2D so switching preserves feel
    this.controls3d = new OrbitControls(this.perspCamera, this.renderer.domElement);
    this.controls3d.target.set(cx, 0.5, cz);
    this.controls3d.enableDamping = true;
    this.controls3d.dampingFactor = 0.08;
    this.controls3d.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls3d.minDistance = 2.2;
    this.controls3d.maxDistance = 24;
    this.controls3d.update();

    this.controls2d = new OrbitControls(this.orthoCamera, this.renderer.domElement);
    this.controls2d.target.set(cx, 0, cz);
    this.controls2d.enableRotate = false;
    this.controls2d.enableDamping = true;
    this.controls2d.dampingFactor = 0.1;
    this.controls2d.minZoom = 0.45;
    this.controls2d.maxZoom = 4.5;
    this.controls2d.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls2d.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls2d.update();
    this.controls2d.enabled = false;

    // Soft architectural lighting
    const hemi = new THREE.HemisphereLight(0xfffdf8, 0xd8d2c6, 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ea, 1.35);
    sun.position.set(cx - 4.5, 11.5, cz + 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 28;
    const d = 8.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xeef2f5, 0.35);
    fill.position.set(cx + 7, 5, cz - 6);
    this.scene.add(fill);

    // Subtle ground grid beneath the apartment
    const grid = new THREE.GridHelper(24, 48, 0xd8d4cc, 0xe7e4dd);
    grid.position.set(cx, -0.015, cz);
    this.scene.add(grid);

    // Architectural base slab under the entire apartment
    const slabGeo = new THREE.BoxGeometry((this.bounds.width + 80) * CM, 0.08, (this.bounds.depth + 80) * CM);
    const slabMat = makeMat('#ece9e2', { roughness: 0.92 });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.set(cx, -0.055, cz);
    slab.receiveShadow = true;
    this.scene.add(slab);

    // Groups
    this.floorsGroup = new THREE.Group();
    this.wallsGroup = new THREE.Group();
    this.doorsArcsGroup = new THREE.Group();
    this.fixturesGroup = new THREE.Group();
    this.furnitureGroup = new THREE.Group();
    this.selectionGroup = new THREE.Group();
    this.measureGroup = new THREE.Group();

    this.scene.add(this.floorsGroup);
    this.scene.add(this.wallsGroup);
    this.scene.add(this.doorsArcsGroup);
    this.scene.add(this.fixturesGroup);
    this.scene.add(this.furnitureGroup);
    this.scene.add(this.selectionGroup);
    this.scene.add(this.measureGroup);

    this._buildFixtures();
    this._buildDoorSwingArcs();
  }

  _initOverlays() {
    this.roomLabelEls = new Map();
    this.dimLabelEls = [];

    for (const r of ROOMS) {
      const el = document.createElement('div');
      el.className = 'room-label';
      const rw = getRoomW(r);
      const rd = getRoomD(r);
      const areaNum = typeof r.areaM2 === 'number' ? r.areaM2 : (rw * rd) / 10000;
      const areaM2 = areaNum.toFixed(2);
      el.innerHTML = `<span class="rl-name">${r.label}</span><span class="rl-area">${areaM2} m²</span>`;
      this.overlayContainer.appendChild(el);
      this.roomLabelEls.set(r.id, { el, room: r });
    }

    // Dynamic 2D metric dimension badges from layout bounds & rooms
    const bw = APARTMENT_META.boundingWidth || Math.round(this.bounds.width);
    const bd = APARTMENT_META.boundingDepth || Math.round(this.bounds.depth);
    const terrace = ROOMS.find((r) => r.id === 'terrace' || r.id === 'balcony');
    const dims = [
      { label: `${bw} cm`, x: bw / 2, z: -60 },
      { label: `${bd} cm`, x: -68, z: bd / 2 },
    ];
    if (terrace) {
      const tw = getRoomW(terrace);
      const td = getRoomD(terrace);
      dims.push({ label: `${tw} cm`, x: terrace.x + tw / 2, z: terrace.z + td + 42 });
      dims.push({ label: `${td} cm`, x: terrace.x - 52, z: terrace.z + td / 2 });
    }
    for (const dim of dims) {
      const el = document.createElement('div');
      el.className = 'dim-label';
      el.textContent = dim.label;
      this.overlayContainer.appendChild(el);
      this.dimLabelEls.push({ el, x: dim.x, z: dim.z });
    }

    // Tape measure floating readout
    this.measureEl = document.createElement('div');
    this.measureEl.className = 'measure-label';
    this.measureEl.style.display = 'none';
    this.overlayContainer.appendChild(this.measureEl);
  }

  _buildFixtures() {
    disposeObject(this.fixturesGroup);
    this.fixturesGroup.clear();
    const capH = this.wallMode === 'cutaway' ? CUTAWAY_HEIGHT_CM : APARTMENT_META.ceilingHeight;
    const aluMat = makeMat(ALUMINUM_COLOR, { metalness: 0.78, roughness: 0.32 });

    for (const fix of FIXTURES) {
      const elev = fix.elevation || 0;
      const effH = fix.height >= APARTMENT_META.ceilingHeight - 5 ? Math.min(fix.height, capH) : fix.height;
      if (elev >= capH && this.wallMode === 'cutaway') continue;

      const fg = new THREE.Group();
      fg.position.set(fix.x * CM, elev * CM, fix.z * CM);

      if (fix.id === 'fix_wc_shaft' && fix.tileMaterial) {
        // White painted shaft above, Kaolin 30x60 tiling up to 120 cm + alu trim strip
        const tileH = Math.min(fix.tileHeight || 120, effH);
        const upperH = Math.max(0, effH - tileH);
        const whiteMat = makeMat(this.state?.wallColor || APARTMENT_META.wallPaintColor || '#fbfbfa', { roughness: 0.9 });
        if (upperH > 0.5) {
          addBox(fg, fix.width, upperH, fix.depth, 0, tileH + upperH / 2, 0, whiteMat, true, true);
        }
        // Core box slightly inset inside tile planes
        addBox(fg, fix.width - 0.6, tileH, fix.depth - 0.6, 0, tileH / 2, 0, whiteMat, true, true);
        // Exposed west face
        const matW = makeSurfaceMaterial(fix.tileMaterial, fix.depth, tileH);
        const pw = new THREE.Mesh(new THREE.PlaneGeometry(fix.depth * CM, tileH * CM), matW);
        pw.rotation.y = -Math.PI / 2;
        pw.position.set((-fix.width / 2 - 0.1) * CM, (tileH / 2) * CM, 0);
        pw.receiveShadow = true;
        fg.add(pw);
        // Exposed south face
        const matS = makeSurfaceMaterial(fix.tileMaterial, fix.width, tileH);
        const ps = new THREE.Mesh(new THREE.PlaneGeometry(fix.width * CM, tileH * CM), matS);
        ps.position.set(0, (tileH / 2) * CM, (fix.depth / 2 + 0.1) * CM);
        ps.receiveShadow = true;
        fg.add(ps);
        // Aluminum trim strips at tileH
        if (tileH < effH + 0.5) {
          addBox(fg, 0.9, 0.8, fix.depth + 0.6, -fix.width / 2 - 0.1, tileH, 0, aluMat, false, false);
          addBox(fg, fix.width + 0.6, 0.8, 0.9, 0, tileH, fix.depth / 2 + 0.1, aluMat, false, false);
        }
      } else if (fix.id === 'fix_wc_cistern' && fix.tileMaterial) {
        // Ash 30x60 tiled cistern wall (front face & top surface) + alu edge trim
        const baseMat = makeMat(fix.color || '#b5a695', { roughness: 0.76 });
        addBox(fg, fix.width, effH, fix.depth, 0, effH / 2, 0, baseMat, true, true);
        // Front (west) Ash tile plane
        const matF = makeSurfaceMaterial(fix.tileMaterial, fix.depth, effH);
        const pf = new THREE.Mesh(new THREE.PlaneGeometry(fix.depth * CM, effH * CM), matF);
        pf.rotation.y = -Math.PI / 2;
        pf.position.set((-fix.width / 2 - 0.15) * CM, (effH / 2) * CM, 0);
        pf.receiveShadow = true;
        fg.add(pf);
        // Top Ash tile surface
        const matTop = makeSurfaceMaterial(fix.tileMaterial, fix.width, fix.depth);
        const pt = new THREE.Mesh(new THREE.PlaneGeometry(fix.width * CM, fix.depth * CM), matTop);
        pt.rotation.x = -Math.PI / 2;
        pt.position.set(0, (effH + 0.15) * CM, 0);
        pt.receiveShadow = true;
        fg.add(pt);
        // Matte aluminum trim strip along front-top edge
        addBox(fg, 0.9, 0.8, fix.depth + 0.4, -fix.width / 2 - 0.1, effH + 0.1, 0, aluMat, false, false);
      } else if (fix.id === 'fix_tub' && fix.apronMaterial) {
        // White acrylic bathtub rim/interior + Kaolin 30x60 tiled front apron
        const tubMat = makeMat('#ffffff', { roughness: 0.2, metalness: 0.04 });
        const innerMat = makeMat('#edf2f4', { roughness: 0.18 });
        // Base outer shell
        addBox(fg, fix.width, effH, fix.depth, 0, effH / 2, 0, tubMat, true, true);
        // Recessed basin hint on top
        addBox(fg, fix.width - 14, 1.5, fix.depth - 16, 0, effH + 0.1, 0, innerMat, false, true);
        // Kaolin tiled front (west) apron
        const apronMat = makeSurfaceMaterial(fix.apronMaterial, fix.depth, effH);
        const apron = new THREE.Mesh(new THREE.PlaneGeometry(fix.depth * CM, effH * CM), apronMat);
        apron.rotation.y = -Math.PI / 2;
        apron.position.set((-fix.width / 2 - 0.2) * CM, (effH / 2) * CM, 0);
        apron.receiveShadow = true;
        fg.add(apron);
        // Subtle alu trim under tub lip
        addBox(fg, 0.9, 0.7, fix.depth + 0.3, -fix.width / 2 - 0.15, effH - 2.5, 0, aluMat, false, false);
      } else if (fix.id === 'fix_rad') {
        // Realistic white ladder towel radiator
        const radMat = makeMat('#f8f9fa', { roughness: 0.35, metalness: 0.15 });
        addBox(fg, 3, effH, 3, -fix.width / 2 + 3, effH / 2, 0, radMat, true, false);
        addBox(fg, 3, effH, 3, fix.width / 2 - 3, effH / 2, 0, radMat, true, false);
        const barCount = 8;
        for (let i = 0; i < barCount; i++) {
          const by = 8 + (i / (barCount - 1)) * (effH - 16);
          addBox(fg, fix.width - 4, 2.2, 2.2, 0, by, 1.5, radMat, true, false);
        }
      } else if (fix.id === 'fix_wc') {
        // Wall-hung ceramic WC bowl silhouette
        const wcMat = makeMat('#ffffff', { roughness: 0.18, metalness: 0.04 });
        addBox(fg, fix.width * 0.55, effH * 0.78, fix.depth * 0.88, fix.width * 0.22, effH * 0.42, 0, wcMat, true, true);
        const bowlGeo = new THREE.CylinderGeometry((fix.depth * 0.48) * CM, (fix.depth * 0.34) * CM, (effH * 0.78) * CM, 18);
        const bowl = new THREE.Mesh(bowlGeo, wcMat);
        bowl.position.set((-fix.width * 0.12) * CM, (effH * 0.42) * CM, 0);
        bowl.castShadow = true;
        bowl.receiveShadow = true;
        fg.add(bowl);
        // Subtle closed seat lid
        const lidGeo = new THREE.CylinderGeometry((fix.depth * 0.49) * CM, (fix.depth * 0.49) * CM, 0.025, 18);
        const lid = new THREE.Mesh(lidGeo, wcMat);
        lid.position.set((-fix.width * 0.06) * CM, (effH * 0.86) * CM, 0);
        fg.add(lid);
      } else if (fix.id === 'fix_bath_sink') {
        // Vanity cabinet + thin ceramic top basin
        const cabMat = makeMat('#f2efe9', { roughness: 0.6 });
        const topMat = makeMat('#ffffff', { roughness: 0.2 });
        addBox(fg, fix.width, effH - 8, fix.depth - 2, 0, (effH - 8) / 2, 1, cabMat, true, true);
        addBox(fg, fix.width + 2, 8, fix.depth, 0, effH - 4, 0, topMat, true, true);
        addBox(fg, fix.width * 0.72, 1.5, fix.depth * 0.6, 0, effH + 0.1, 0, makeMat('#e6ebed', { roughness: 0.18 }), false, true);
      } else {
        const mat = makeMat(fix.color || '#d6d2c9', { roughness: 0.72 });
        addBox(fg, fix.width, effH, fix.depth, 0, effH / 2, 0, mat, true, true);
      }

      fg.userData = { isFixture: true, label: fix.name || fix.label || 'Fixture' };
      this.fixturesGroup.add(fg);
    }

    // Matte aluminum doorway floor transition strips (bathroom & WC thresholds)
    for (const door of DOORS) {
      if (door.id !== 'd_bath' && door.id !== 'd_wc') continue;
      const wall = WALLS.find((w) => w.id === door.wallId);
      if (!wall) continue;
      const rect = getWallRectCm(wall);
      const midS = rect.originS + door.offset + door.width / 2;
      const stripMat = makeMat(ALUMINUM_COLOR, { metalness: 0.8, roughness: 0.3 });
      if (rect.isHoriz) {
        addBox(this.fixturesGroup, door.width, 0.5, 3.6, midS, 0.25, (rect.minZ + rect.maxZ) / 2, stripMat, false, true);
      } else {
        addBox(this.fixturesGroup, 3.6, 0.5, door.width, (rect.minX + rect.maxX) / 2, 0.25, midS, stripMat, false, true);
      }
    }
  }

  _buildDoorSwingArcs() {
    disposeObject(this.doorsArcsGroup);
    this.doorsArcsGroup.clear();
    this.doorsArcsGroup.visible = this.showSwingArcs;

    const arcMat = new THREE.LineBasicMaterial({ color: 0xc95f55, transparent: true, opacity: 0.58 });
    const leafMat = new THREE.LineBasicMaterial({ color: 0xb84a40, transparent: true, opacity: 0.72 });

    for (const door of DOORS) {
      const wall = WALLS.find((w) => w.id === door.wallId);
      if (!wall) continue;
      const rect = getWallRectCm(wall);
      const y = 0.014;

      const mappedHinge = door.hinge === 'left' ? 'start' : door.hinge === 'right' ? 'end' : (door.hinge || 'start');
      let dir = 1;
      if (door.swingSide === 'positive') {
        dir = 1;
      } else if (door.swingSide === 'negative') {
        dir = -1;
      } else if (door.swingDir) {
        if (rect.isHoriz) {
          if (rect.outward.z === 0) {
            dir = door.swingDir === 'inward' ? 1 : -1;
          } else {
            dir = door.swingDir === 'inward' ? (rect.outward.z < 0 ? 1 : -1) : (rect.outward.z < 0 ? -1 : 1);
          }
        } else {
          dir = door.swingDir === 'inward' ? 1 : -1;
        }
      }

      const leaves = door.doubleDoor
        ? [
            { startOffset: door.offset, width: door.width / 2, hinge: 'start' },
            { startOffset: door.offset + door.width / 2, width: door.width / 2, hinge: 'end' },
          ]
        : [{ startOffset: door.offset, width: door.width, hinge: mappedHinge }];

      for (const leaf of leaves) {
        const s0 = rect.originS + leaf.startOffset;
        const s1 = s0 + leaf.width;
        const r = leaf.width * CM;

        let hx, hz, baseAngle, endAngle;
        if (rect.isHoriz) {
          hz = (dir > 0 ? rect.maxZ : rect.minZ) * CM;
          if (leaf.hinge === 'start') {
            hx = s0 * CM;
            baseAngle = 0;
            endAngle = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          } else {
            hx = s1 * CM;
            baseAngle = Math.PI;
            endAngle = dir > 0 ? Math.PI / 2 : Math.PI * 1.5;
          }
        } else {
          hx = (dir > 0 ? rect.maxX : rect.minX) * CM;
          if (leaf.hinge === 'start') {
            hz = s0 * CM;
            baseAngle = Math.PI / 2;
            endAngle = dir > 0 ? 0 : Math.PI;
          } else {
            hz = s1 * CM;
            baseAngle = -Math.PI / 2;
            endAngle = dir > 0 ? 0 : -Math.PI;
          }
        }

        const arcPts = [];
        const segs = 20;
        for (let i = 0; i <= segs; i++) {
          const t = baseAngle + (endAngle - baseAngle) * (i / segs);
          arcPts.push(new THREE.Vector3(hx + Math.cos(t) * r, y, hz + Math.sin(t) * r));
        }
        const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
        this.doorsArcsGroup.add(new THREE.Line(arcGeo, arcMat));

        const leafEnd = arcPts[arcPts.length - 1];
        const leafGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(hx, y, hz), leafEnd]);
        this.doorsArcsGroup.add(new THREE.Line(leafGeo, leafMat));
      }
    }
  }

  _rebuildFloors() {
    disposeObject(this.floorsGroup);
    this.floorsGroup.clear();

    for (const r of ROOMS) {
      const rw = getRoomW(r);
      const rd = getRoomD(r);
      const matId = this.state?.roomStyles?.[r.id]?.floorMaterial || r.floorMaterial || 'velence_tolgy';

      // PlaneGeometry with exact world-cm repeat so 138x19.1 planks run North-South (+Z)
      const mat = makeSurfaceMaterial(matId, rw, rd, {
        offsetU: (r.x % 76.4) / 76.4,
        offsetV: (r.z % 276) / 276,
      });

      const geo = new THREE.PlaneGeometry(rw * CM, rd * CM);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set((r.x + rw / 2) * CM, 0.001, (r.z + rd / 2) * CM);
      mesh.receiveShadow = true;
      mesh.userData = { isFloor: true, roomId: r.id };
      this.floorsGroup.add(mesh);
    }
  }

  _findParentWallForTile(panel) {
    if (panel.id === 'tile_wc_east') return 'w_east';
    const isVert = Math.abs(panel.x2 - panel.x1) < Math.abs(panel.z2 - panel.z1);
    const px = (panel.x1 + panel.x2) / 2;
    const pz = (panel.z1 + panel.z2) / 2;
    let bestId = null;
    let bestDist = Infinity;

    for (const wall of WALLS) {
      const r = getWallRectCm(wall);
      if (isVert && r.isHoriz) continue;
      if (!isVert && !r.isHoriz) continue;
      if (isVert) {
        const cx = (r.minX + r.maxX) / 2;
        if (pz < r.minZ - 20 || pz > r.maxZ + 20) continue;
        const dist = Math.abs(px - cx);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = wall.id;
        }
      } else {
        const cz = (r.minZ + r.maxZ) / 2;
        if (px < r.minX - 20 || px > r.maxX + 20) continue;
        const dist = Math.abs(pz - cz);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = wall.id;
        }
      }
    }
    return bestId;
  }

  _addBaseboardsToWall(group, wall, rect, openings) {
    const bbH = APARTMENT_META.baseboardHeight || 8.5;
    const bbThick = 1.4;
    const bbMat = makeMat('#b89a74', { roughness: 0.62, metalness: 0.02 });
    const lengthStart = rect.isHoriz ? rect.minX : rect.minZ;
    const lengthEnd = rect.isHoriz ? rect.maxX : rect.maxZ;

    // Gather non-opening spans along the wall
    const spans = [];
    let cursor = lengthStart;
    for (const op of openings) {
      if (op.bottom <= 2) {
        if (op.s0 > cursor + 1) spans.push([cursor, op.s0]);
        cursor = Math.max(cursor, op.s1);
      }
    }
    if (cursor < lengthEnd - 1) spans.push([cursor, lengthEnd]);

    // Helper: check if a sample point sits inside a room with baseboard: true
    const hasBaseboardAt = (xCm, zCm) => {
      for (const r of ROOMS) {
        if (!r.baseboard) continue;
        if (xCm >= r.x - 1 && xCm <= r.x + getRoomW(r) + 1 && zCm >= r.z - 1 && zCm <= r.z + getRoomD(r) + 1) {
          return true;
        }
      }
      return false;
    };

    const probe = 6; // cm inward probe distance
    for (const [sA, sB] of spans) {
      const segLen = sB - sA;
      if (segLen < 4) continue;
      const midS = (sA + sB) / 2;

      if (rect.isHoriz) {
        // North side (-Z face)
        if (hasBaseboardAt(midS, rect.minZ - probe)) {
          addBox(group, segLen, bbH, bbThick, midS, bbH / 2, rect.minZ - bbThick / 2 - 0.1, bbMat, false, true);
        }
        // South side (+Z face)
        if (hasBaseboardAt(midS, rect.maxZ + probe)) {
          addBox(group, segLen, bbH, bbThick, midS, bbH / 2, rect.maxZ + bbThick / 2 + 0.1, bbMat, false, true);
        }
      } else {
        // West side (-X face)
        if (hasBaseboardAt(rect.minX - probe, midS)) {
          addBox(group, bbThick, bbH, segLen, rect.minX - bbThick / 2 - 0.1, bbH / 2, midS, bbMat, false, true);
        }
        // East side (+X face)
        if (hasBaseboardAt(rect.maxX + probe, midS)) {
          addBox(group, bbThick, bbH, segLen, rect.maxX + bbThick / 2 + 0.1, bbH / 2, midS, bbMat, false, true);
        }
      }
    }
  }

  _addDoorAssembly(group, door, rect, capHeight) {
    const style = DOOR_STYLES?.[door.style] || DOOR_STYLES?.kashmir_cpl || {};
    const visH = Math.min(door.height, capHeight);
    if (visH <= 4) return;

    const s0 = rect.originS + door.offset;
    const s1 = s0 + door.width;
    const midS = (s0 + s1) / 2;
    const thicknessCenter = rect.isHoriz ? (rect.minZ + rect.maxZ) / 2 : (rect.minX + rect.maxX) / 2;

    const isGlass = Boolean(door.isGlass || door.style === 'terrace_glass');
    const frameDepth = Math.max(rect.thickness + 1.5, style.frameDepthCm || (isGlass ? 8 : 14.5));
    const trimW = isGlass ? 5.0 : (style.frameTrimWidthCm || 6.5);
    const trimThick = 1.6;
    const frameMat = makeMat(style.frameColor || (isGlass ? '#4b4f54' : '#beb4a7'), {
      roughness: isGlass ? 0.42 : 0.58,
      metalness: isGlass ? 0.25 : 0.04,
    });

    const addWallAlignedBox = (lenS, h, dT, posS, posY, posT, m) => {
      if (rect.isHoriz) addBox(group, lenS, h, dT, posS, posY, posT, m, true, true);
      else addBox(group, dT, h, lenS, posT, posY, posS, m, true, true);
    };

    // Wrap-around door frame jambs (átfogó tok)
    const jambT = 2.6;
    addWallAlignedBox(jambT, visH, frameDepth, s0 + jambT / 2, visH / 2, thicknessCenter, frameMat);
    addWallAlignedBox(jambT, visH, frameDepth, s1 - jambT / 2, visH / 2, thicknessCenter, frameMat);
    if (visH >= door.height - 1) {
      addWallAlignedBox(door.width, jambT, frameDepth, midS, door.height - jambT / 2, thicknessCenter, frameMat);
    }

    // Exterior & interior flat casing trims (6.5 cm)
    if (!isGlass) {
      for (const side of [-1, 1]) {
        const trimPosT = thicknessCenter + side * (rect.thickness / 2 + trimThick / 2);
        addWallAlignedBox(trimW, visH, trimThick, s0 + 0.5, visH / 2, trimPosT, frameMat);
        addWallAlignedBox(trimW, visH, trimThick, s1 - 0.5, visH / 2, trimPosT, frameMat);
        if (visH >= door.height - 1) {
          addWallAlignedBox(door.width + trimW * 1.15, trimW, trimThick, midS, door.height + trimW / 2 - 2.2, trimPosT, frameMat);
        }
      }
    }

    // Determine exact hinge side & swing sign
    const mappedHinge = door.hinge === 'left' ? 'start' : door.hinge === 'right' ? 'end' : (door.hinge || 'start');
    let dir = 1;
    if (door.swingDir) {
      if (rect.isHoriz) {
        if (rect.outward.z === 0) dir = door.swingDir === 'inward' ? 1 : -1;
        else dir = door.swingDir === 'inward' ? (rect.outward.z < 0 ? 1 : -1) : (rect.outward.z < 0 ? -1 : 1);
      } else {
        dir = door.swingDir === 'inward' ? 1 : -1;
      }
    }

    const leafW = door.width - jambT * 2 + 1;
    const leafH = Math.max(4, visH - (visH >= door.height - 1 ? 2.2 : 0));
    const leafThick = 4.0;

    // Hinge pivot placed at exact opening edge
    const pivot = new THREE.Group();
    const hingeS = mappedHinge === 'start' ? (s0 + jambT - 0.5) : (s1 - jambT + 0.5);
    const hingeT = thicknessCenter + dir * (isGlass ? 0 : 1.5);
    if (rect.isHoriz) {
      pivot.position.set(hingeS * CM, 0, hingeT * CM);
    } else {
      pivot.position.set(hingeT * CM, 0, hingeS * CM);
    }

    // Local axis: leaf extends along +X (or -X if right-hinged) when horizontal, +Z/-Z when vertical
    const spanSign = mappedHinge === 'start' ? 1 : -1;

    if (this.doorsOpen) {
      const openAngle = Math.PI / 6; // 30° open
      if (rect.isHoriz) {
        pivot.rotation.y = spanSign * -dir * openAngle;
      } else {
        pivot.rotation.y = spanSign * dir * openAngle;
      }
    }

    const leafLocalX = rect.isHoriz ? spanSign * (leafW / 2) : 0;
    const leafLocalZ = rect.isHoriz ? 0 : spanSign * (leafW / 2);

    if (isGlass) {
      // Anthracite sash frame + semi-transparent architectural glass pane
      const sashW = 5.5;
      if (rect.isHoriz) {
        addBox(pivot, sashW, leafH, 5.2, spanSign * sashW / 2, leafH / 2, 0, frameMat, true, false);
        addBox(pivot, sashW, leafH, 5.2, spanSign * (leafW - sashW / 2), leafH / 2, 0, frameMat, true, false);
        addBox(pivot, leafW, sashW, 5.2, leafLocalX, sashW / 2, 0, frameMat, true, false);
        if (visH >= door.height - 1) {
          addBox(pivot, leafW, sashW, 5.2, leafLocalX, leafH - sashW / 2, 0, frameMat, true, false);
        }
      }
      const glassMat = new THREE.MeshStandardMaterial({
        color: style.glassColor || '#d9ecf5',
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: style.glassOpacity ?? 0.28,
        side: THREE.DoubleSide,
      });
      const gH = Math.max(4, leafH - sashW * (visH >= door.height - 1 ? 2 : 1));
      const gY = sashW + gH / 2;
      if (rect.isHoriz) {
        addBox(pivot, Math.max(4, leafW - sashW * 2), gH, 1.4, leafLocalX, gY, 0, glassMat, false, false);
      }
      // Interior terrace door handle
      if (visH > 110) {
        const hMat = makeMat(style.handleColor || '#cfd3d7', { metalness: 0.85, roughness: 0.25 });
        const hx = spanSign * (leafW - 3.6);
        const sideSign = rect.outward.z > 0 ? -1 : 1;
        addBox(pivot, 2.8, 13, 1.4, hx, 102, sideSign * 3.1, hMat, false, false);
        addBox(pivot, 11 * -spanSign, 1.6, 1.5, hx - spanSign * 4.5, 102, sideSign * 4.8, hMat, false, false);
      }
    } else {
      // Solid 4 cm Kashmir Premium / security door leaf
      const leafMat = makeMat(style.color || '#c5bcb0', {
        roughness: style.leafRoughness ?? 0.55,
        metalness: 0.02,
      });
      if (rect.isHoriz) {
        addBox(pivot, leafW, leafH, leafThick, leafLocalX, leafH / 2, 0, leafMat, true, true);
      } else {
        addBox(pivot, leafThick, leafH, leafW, 0, leafH / 2, leafLocalZ, leafMat, true, true);
      }

      // Maestro Thema Pro inox lever handle + round rosette + keyhole rosette on BOTH sides
      if (visH > 108) {
        const inoxMat = makeMat(style.handleColor || '#d6d9dc', {
          metalness: style.handleMetalness ?? 0.85,
          roughness: style.handleRoughness ?? 0.25,
        });
        const keySlotMat = makeMat('#2f3134', { roughness: 0.6 });
        const handleOff = leafW - 7.5;

        for (const side of [-1, 1]) {
          const hg = new THREE.Group();
          const hY = 102 * CM;
          const kY = 92 * CM;

          if (rect.isHoriz) {
            hg.position.set(spanSign * handleOff * CM, 0, side * (leafThick / 2 + 0.15) * CM);
            // Rosette
            const rosGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.01, 16);
            rosGeo.rotateX(Math.PI / 2);
            const ros = new THREE.Mesh(rosGeo, inoxMat);
            ros.position.y = hY;
            hg.add(ros);
            // Keyhole rosette
            const kRos = new THREE.Mesh(rosGeo.clone(), inoxMat);
            kRos.position.y = kY;
            hg.add(kRos);
            const slot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.014), keySlotMat);
            slot.position.set(0, kY, side * 0.002);
            hg.add(slot);
            // Neck + brushed steel lever pointing toward hinge
            const neck = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.045), inoxMat);
            neck.position.set(0, hY, side * 0.024);
            hg.add(neck);
            const lever = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.015, 0.016), inoxMat);
            lever.position.set(-spanSign * 0.056, hY, side * 0.046);
            hg.add(lever);
          } else {
            hg.position.set(side * (leafThick / 2 + 0.15) * CM, 0, spanSign * handleOff * CM);
            const rosGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.01, 16);
            rosGeo.rotateZ(Math.PI / 2);
            const ros = new THREE.Mesh(rosGeo, inoxMat);
            ros.position.y = hY;
            hg.add(ros);
            const kRos = new THREE.Mesh(rosGeo.clone(), inoxMat);
            kRos.position.y = kY;
            hg.add(kRos);
            const slot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.008), keySlotMat);
            slot.position.set(side * 0.002, kY, 0);
            hg.add(slot);
            const neck = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.016, 0.016), inoxMat);
            neck.position.set(side * 0.024, hY, 0);
            hg.add(neck);
            const lever = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.015, 0.125), inoxMat);
            lever.position.set(side * 0.046, hY, -spanSign * 0.056);
            hg.add(lever);
          }
          pivot.add(hg);
        }
      }
    }

    group.add(pivot);
  }

  _rebuildWalls() {
    disposeObject(this.wallsGroup);
    this.wallsGroup.clear();
    this.wallEntries = [];

    const defaultWallColor = this.state?.wallColor || APARTMENT_META.wallPaintColor || '#fbfbfa';
    const capHeight = this.wallMode === 'cutaway' ? CUTAWAY_HEIGHT_CM : APARTMENT_META.ceilingHeight;
    const aluMat = makeMat(ALUMINUM_COLOR, { metalness: 0.78, roughness: 0.32 });

    // Pre-assign WALL_TILING panels to parent walls so Auto-Hide & Cutaway hide tiles cleanly
    const tilesByWall = new Map();
    for (const panel of WALL_TILING || []) {
      const pid = this._findParentWallForTile(panel);
      if (!pid) continue;
      if (!tilesByWall.has(pid)) tilesByWall.set(pid, []);
      tilesByWall.get(pid).push(panel);
    }

    for (const wall of WALLS) {
      const group = new THREE.Group();
      const rect = getWallRectCm(wall);
      const rail = isWallRailing(wall);
      const baseWallH = rail ? wall.height : Math.min(wall.height, capHeight);
      const wallColor = rail ? '#ded9cf' : defaultWallColor;

      const mat = makeMat(wallColor, {
        roughness: 0.9,
        transparent: true,
        opacity: 1,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#d9ecf5',
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      const frameMat = makeMat('#4b4f54', { roughness: 0.42, metalness: 0.28 });

      const lengthStart = rect.isHoriz ? rect.minX : rect.minZ;
      const lengthEnd = rect.isHoriz ? rect.maxX : rect.maxZ;
      const thicknessCenter = rect.isHoriz ? (rect.minZ + rect.maxZ) / 2 : (rect.minX + rect.maxX) / 2;

      // Gather openings belonging to this wall
      const openings = [];
      const wallDoors = [];
      for (const d of DOORS) {
        if (d.wallId === wall.id) {
          wallDoors.push(d);
          openings.push({
            s0: rect.originS + d.offset,
            s1: rect.originS + d.offset + d.width,
            bottom: 0,
            top: d.height,
            kind: d.isGlass ? 'glass_door' : 'door',
          });
        }
      }
      for (const win of WINDOWS) {
        if (win.wallId === wall.id) {
          const sill = win.sillHeight ?? 0;
          const top = win.topHeight ?? (sill + (win.height ?? 140));
          openings.push({
            s0: rect.originS + win.offset,
            s1: rect.originS + win.offset + win.width,
            bottom: sill,
            top,
            kind: (win.isTerraceDoor || win.isFixedGlass) ? 'fixed_glass' : 'window',
          });
        }
      }
      openings.sort((a, b) => a.s0 - b.s0);

      const addSegment = (sA, sB, yBot, yTop, m, thick = rect.thickness) => {
        const segLen = sB - sA;
        const segH = yTop - yBot;
        if (segLen <= 0.5 || segH <= 0.5) return;
        const midS = (sA + sB) / 2;
        const midY = (yBot + yTop) / 2;
        if (rect.isHoriz) {
          addBox(group, segLen, segH, thick, midS, midY, thicknessCenter, m, !rail, true);
        } else {
          addBox(group, thick, segH, segLen, thicknessCenter, midY, midS, m, !rail, true);
        }
      };

      let cursor = lengthStart;
      for (const op of openings) {
        if (op.s0 > cursor) {
          addSegment(cursor, op.s0, 0, baseWallH, mat);
        }
        // Sill below window
        if (op.bottom > 0) {
          addSegment(op.s0, op.s1, 0, Math.min(op.bottom, baseWallH), mat);
        }
        // Lintel above opening (when wall height exceeds opening top)
        if (baseWallH > op.top) {
          addSegment(op.s0, op.s1, op.top, baseWallH, mat);
        }
        // Fixed glass walls & windows (anthracite frame + reflective glass)
        const visTop = Math.min(op.top, baseWallH);
        if ((op.kind === 'window' || op.kind === 'fixed_glass') && visTop > op.bottom + 2) {
          addSegment(op.s0, op.s1, op.bottom, visTop, glassMat, 2.2);
          addSegment(op.s0, op.s1, op.bottom, op.bottom + 4.5, frameMat, 7.5);
          if (visTop >= op.top - 1) {
            addSegment(op.s0, op.s1, op.top - 4.5, op.top, frameMat, 7.5);
          }
          addSegment(op.s0, op.s0 + 4.5, op.bottom, visTop, frameMat, 7.5);
          addSegment(op.s1 - 4.5, op.s1, op.bottom, visTop, frameMat, 7.5);
        }
        cursor = Math.max(cursor, op.s1);
      }

      if (cursor < lengthEnd) {
        addSegment(cursor, lengthEnd, 0, baseWallH, mat);
      }

      // Render detailed 3D doors (wrap-around frame + hinged leaf + handles)
      for (const d of wallDoors) {
        this._addDoorAssembly(group, d, rect, baseWallH);
      }

      // Render matching 8.5 cm oak baseboards (szegőléc) on interior faces
      if (!rail) {
        this._addBaseboardsToWall(group, wall, rect, openings);
      }

      // Render wet-room wall tiling panels belonging to this wall
      const panelList = tilesByWall.get(wall.id) || [];
      for (const panel of panelList) {
        const isVert = Math.abs(panel.x2 - panel.x1) < Math.abs(panel.z2 - panel.z1);
        const pStart = isVert ? Math.min(panel.z1, panel.z2) : Math.min(panel.x1, panel.x2);
        const pEnd = isVert ? Math.max(panel.z1, panel.z2) : Math.max(panel.x1, panel.x2);
        const tileH = Math.min(panel.height || 120, baseWallH);
        if (tileH <= 1) continue;

        // Split tile panel around any door openings on this wall
        const tSpans = [];
        let tc = pStart;
        for (const op of openings) {
          if (op.bottom <= 2 && op.s1 > tc && op.s0 < pEnd) {
            if (op.s0 > tc + 1) tSpans.push([tc, Math.min(op.s0, pEnd)]);
            tc = Math.max(tc, op.s1);
          }
        }
        if (tc < pEnd - 1) tSpans.push([tc, pEnd]);

        for (const [ts0, ts1] of tSpans) {
          const spanLen = ts1 - ts0;
          const midS = (ts0 + ts1) / 2;
          const tMat = makeSurfaceMaterial(panel.material, spanLen, tileH);
          const geo = new THREE.PlaneGeometry(spanLen * CM, tileH * CM);
          const mesh = new THREE.Mesh(geo, tMat);
          mesh.receiveShadow = true;

          if (panel.normal === '-x') {
            mesh.rotation.y = -Math.PI / 2;
            mesh.position.set((panel.x1 - 0.15) * CM, (tileH / 2) * CM, midS * CM);
            addBox(group, 0.9, 0.8, spanLen, panel.x1 - 0.2, tileH, midS, aluMat, false, false);
          } else if (panel.normal === '+x') {
            mesh.rotation.y = Math.PI / 2;
            mesh.position.set((panel.x1 + 0.15) * CM, (tileH / 2) * CM, midS * CM);
            addBox(group, 0.9, 0.8, spanLen, panel.x1 + 0.2, tileH, midS, aluMat, false, false);
          } else if (panel.normal === '+z') {
            mesh.position.set(midS * CM, (tileH / 2) * CM, (panel.z1 + 0.15) * CM);
            addBox(group, spanLen, 0.8, 0.9, midS, tileH, panel.z1 + 0.2, aluMat, false, false);
          } else {
            mesh.rotation.y = Math.PI;
            mesh.position.set(midS * CM, (tileH / 2) * CM, (panel.z1 - 0.15) * CM);
            addBox(group, spanLen, 0.8, 0.9, midS, tileH, panel.z1 - 0.2, aluMat, false, false);
          }
          group.add(mesh);
        }
      }

      // Thin crisp architectural cap strip on top edge of walls
      if (!rail) {
        const capMat = makeMat('#e6e4de', { roughness: 0.9, transparent: true, opacity: 1 });
        addSegment(lengthStart, lengthEnd, baseWallH, baseWallH + 1.5, capMat, rect.thickness + 0.4);
      }

      this.wallsGroup.add(group);
      this.wallEntries.push({
        id: wall.id,
        group,
        wall,
        rect,
        cx: ((rect.minX + rect.maxX) / 2) * CM,
        cz: ((rect.minZ + rect.maxZ) / 2) * CM,
        outward: new THREE.Vector3(
          rect.outward?.x ?? -(wall.normalInward?.x || 0),
          0,
          rect.outward?.z ?? -(wall.normalInward?.z || 0)
        ),
      });
    }

    this._updateAutoHideWalls();
  }

  _updateAutoHideWalls() {
    if (this.viewMode === '2d' || this.wallMode !== 'auto') {
      for (const entry of this.wallEntries) {
        entry.group.visible = true;
      }
      return;
    }

    const camPos = this.perspCamera.position;
    const center = new THREE.Vector3(this.bounds.cx * CM, 0, this.bounds.cz * CM);

    for (const entry of this.wallEntries) {
      if (!isWallExterior(entry.wall) || isWallRailing(entry.wall)) {
        entry.group.visible = true;
        continue;
      }
      // Vector from apartment center to camera
      const toCam = new THREE.Vector3(camPos.x - center.x, 0, camPos.z - center.z).normalize();
      const dot = toCam.dot(entry.outward);
      // Hide exterior walls facing the camera so interior & rear walls stay crisp
      entry.group.visible = dot < 0.35;
    }
  }

  _rebuildFurniture() {
    disposeObject(this.furnitureGroup);
    this.furnitureGroup.clear();
    this.furnitureMap.clear();

    for (const item of this.state?.furniture || []) {
      const model = buildFurnitureModel(item);
      model.position.set(item.x * CM, (item.elevation || 0) * CM, item.z * CM);
      model.rotation.y = -(item.rotationY || 0) * (Math.PI / 180);
      model.userData = { furnitureId: item.id };
      model.traverse((child) => {
        child.userData = { furnitureId: item.id };
      });
      this.furnitureGroup.add(model);
      this.furnitureMap.set(item.id, { group: model, item });
    }

    this._updateSelectionOutline();
  }

  _updateSelectionOutline() {
    disposeObject(this.selectionGroup);
    this.selectionGroup.clear();
    if (!this.selectedId) return;
    const entry = this.furnitureMap.get(this.selectedId);
    if (!entry) return;

    const item = entry.item;
    const pad = 4; // cm padding
    const boxGeo = new THREE.BoxGeometry((item.width + pad) * CM, (item.height + 2) * CM, (item.depth + pad) * CM);
    const edges = new THREE.EdgesGeometry(boxGeo);
    const lineMat = new THREE.LineBasicMaterial({ color: ACCENT_COLOR, linewidth: 2 });
    const wire = new THREE.LineSegments(edges, lineMat);
    wire.position.set(item.x * CM, ((item.elevation || 0) + item.height / 2) * CM, item.z * CM);
    wire.rotation.y = -(item.rotationY || 0) * (Math.PI / 180);
    this.selectionGroup.add(wire);
    boxGeo.dispose();

    // Subtle crisp floor halo frame
    const floorGeo = new THREE.PlaneGeometry((item.width + 10) * CM, (item.depth + 10) * CM);
    const floorMat = new THREE.MeshBasicMaterial({
      color: ACCENT_COLOR,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(floorGeo, floorMat);
    halo.rotation.x = -Math.PI / 2;
    halo.rotation.z = (item.rotationY || 0) * (Math.PI / 180);
    halo.position.set(item.x * CM, Math.max(0.015, (item.elevation || 0) * CM + 0.008), item.z * CM);
    this.selectionGroup.add(halo);
  }

  _updateMeasureGraphics() {
    disposeObject(this.measureGroup);
    this.measureGroup.clear();

    if (this.measurePoints.length === 0) {
      this.measureEl.style.display = 'none';
      return;
    }

    const dotGeo = new THREE.SphereGeometry(0.075, 16, 16);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xb84a40 });
    for (const pt of this.measurePoints) {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.set(pt.x * CM, 0.04, pt.z * CM);
      this.measureGroup.add(dot);
    }

    if (this.measurePoints.length === 2) {
      const a = this.measurePoints[0];
      const b = this.measurePoints[1];
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(a.x * CM, 0.045, a.z * CM),
        new THREE.Vector3(b.x * CM, 0.045, b.z * CM),
      ]);
      const lineMat = new THREE.LineBasicMaterial({ color: 0xb84a40, linewidth: 2 });
      this.measureGroup.add(new THREE.Line(lineGeo, lineMat));
    }
  }

  setState(newState, opts = {}) {
    const prevWallColor = this.state?.wallColor;
    const prevRoomStyles = this.state?.roomStyles;
    this.state = newState;

    const floorsChanged = opts.forceAll || !prevRoomStyles || JSON.stringify(prevRoomStyles) !== JSON.stringify(newState.roomStyles);
    const wallsChanged = opts.forceAll || prevWallColor !== newState.wallColor;

    if (floorsChanged) this._rebuildFloors();
    if (wallsChanged) this._rebuildWalls();
    this._rebuildFurniture();
  }

  setSelectedId(id) {
    this.selectedId = id;
    this._updateSelectionOutline();
  }

  setViewMode(mode) {
    this.viewMode = mode === '2d' ? '2d' : '3d';
    if (this.viewMode === '2d') {
      this.activeCamera = this.orthoCamera;
      this.controls3d.enabled = false;
      this.controls2d.enabled = true;
    } else {
      this.activeCamera = this.perspCamera;
      this.controls2d.enabled = false;
      this.controls3d.enabled = true;
    }
    this._resize();
    this._updateAutoHideWalls();
  }

  setWallMode(mode) {
    this.wallMode = mode;
    this._rebuildWalls();
    this._buildFixtures();
  }

  setDoorsOpen(isOpen) {
    this.doorsOpen = Boolean(isOpen);
    this._rebuildWalls();
  }

  setShowSwingArcs(show) {
    this.showSwingArcs = Boolean(show);
    this.doorsArcsGroup.visible = this.showSwingArcs;
  }

  setSnapping({ grid, wall }) {
    if (typeof grid === 'boolean') this.snapToGrid = grid;
    if (typeof wall === 'boolean') this.snapToWall = wall;
  }

  setMeasureMode(active) {
    this.measureMode = Boolean(active);
    if (!this.measureMode) {
      this.measurePoints = [];
      this._updateMeasureGraphics();
    }
    this.renderer.domElement.style.cursor = this.measureMode ? 'crosshair' : 'default';
  }

  clearMeasure() {
    this.measurePoints = [];
    this._updateMeasureGraphics();
  }

  setReadOnly(flag) {
    this.readOnly = Boolean(flag);
  }

  resetCamera() {
    const cx = this.bounds.cx * CM;
    const cz = this.bounds.cz * CM;
    if (this.viewMode === '2d') {
      this.orthoCamera.position.set(cx, 16, cz);
      this.orthoCamera.zoom = 1;
      this.orthoCamera.updateProjectionMatrix();
      this.controls2d.target.set(cx, 0, cz);
      this.controls2d.update();
    } else {
      this.perspCamera.position.set(cx + 6.6, 8.6, cz + 10.4);
      this.controls3d.target.set(cx, 0.5, cz);
      this.controls3d.update();
    }
  }

  _updatePointerNdc(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _pickFurniture() {
    this.raycaster.setFromCamera(this.pointerNdc, this.activeCamera);
    const hits = this.raycaster.intersectObjects(this.furnitureGroup.children, true);
    for (const h of hits) {
      const id = h.object?.userData?.furnitureId;
      if (id) return id;
    }
    return null;
  }

  _pickFloorPointCm(elevationCm = 0) {
    this.raycaster.setFromCamera(this.pointerNdc, this.activeCamera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(elevationCm * CM));
    const target = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, target)) {
      return { x: Math.round(target.x / CM), z: Math.round(target.z / CM) };
    }
    return null;
  }

  _applyWallSnap(item, xCm, zCm) {
    if (!this.snapToWall) return { x: xCm, z: zCm };
    const rad = ((item.rotationY || 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const halfW = (item.width * cos + item.depth * sin) / 2;
    const halfD = (item.width * sin + item.depth * cos) / 2;

    const thresh = 12; // cm snap window
    let sx = xCm;
    let sz = zCm;

    // Candidate interior room wall faces from layout.js
    const xFaces = [0, 420, 432, 600, 610, 790];
    const zFaces = [0, 190, 202, 560, 580, 730];

    for (const xf of xFaces) {
      if (Math.abs((sx - halfW) - xf) < thresh) sx = xf + halfW;
      else if (Math.abs((sx + halfW) - xf) < thresh) sx = xf - halfW;
    }
    for (const zf of zFaces) {
      if (Math.abs((sz - halfD) - zf) < thresh) sz = zf + halfD;
      else if (Math.abs((sz + halfD) - zf) < thresh) sz = zf - halfD;
    }

    return { x: Math.round(sx), z: Math.round(sz) };
  }

  _onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this._updatePointerNdc(e);
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    // 2-Point Tape Measure mode
    if (this.measureMode) {
      const pt = this._pickFloorPointCm(0);
      if (pt) {
        if (this.measurePoints.length >= 2) this.measurePoints = [pt];
        else this.measurePoints.push(pt);
        this._updateMeasureGraphics();
      }
      return;
    }

    const hitId = this._pickFurniture();

    // Conflict-free rule: drag ONLY if already selected, editable, and unlocked!
    if (hitId && hitId === this.selectedId && !this.readOnly) {
      const entry = this.furnitureMap.get(hitId);
      if (entry && !entry.item.locked) {
        const yMeters = (entry.item.elevation || 0) * CM;
        this.dragPlane.set(new THREE.Vector3(0, 1, 0), -yMeters);
        this.raycaster.setFromCamera(this.pointerNdc, this.activeCamera);
        const intersect = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, intersect)) {
          this.draggingItem = entry;
          this.dragMoved = false;
          this.dragOffset.set(
            entry.item.x * CM - intersect.x,
            0,
            entry.item.z * CM - intersect.z
          );
          this.controls3d.enabled = false;
          this.controls2d.enabled = false;
          this.renderer.domElement.setPointerCapture(e.pointerId);
          this.renderer.domElement.style.cursor = 'grabbing';
        }
      }
    }
  }

  _onPointerMove(e) {
    if (!this.draggingItem) return;
    this._updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.activeCamera);
    const intersect = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, intersect)) return;

    let nx = (intersect.x + this.dragOffset.x) / CM;
    let nz = (intersect.z + this.dragOffset.z) / CM;

    if (this.snapToGrid) {
      const step = APARTMENT_META.gridStep || 5;
      nx = Math.round(nx / step) * step;
      nz = Math.round(nz / step) * step;
    } else {
      nx = Math.round(nx);
      nz = Math.round(nz);
    }

    const snapped = this._applyWallSnap(this.draggingItem.item, nx, nz);
    nx = snapped.x;
    nz = snapped.z;

    if (nx !== this.draggingItem.item.x || nz !== this.draggingItem.item.z) {
      this.dragMoved = true;
      this.draggingItem.item = { ...this.draggingItem.item, x: nx, z: nz };
      this.draggingItem.group.position.set(nx * CM, (this.draggingItem.item.elevation || 0) * CM, nz * CM);
      this._updateSelectionOutline();
    }
  }

  _onPointerUp(e) {
    if (this.draggingItem) {
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if capture already lost
      }
      const committed = this.draggingItem.item;
      const didMove = this.dragMoved;
      this.draggingItem = null;
      this.dragMoved = false;
      this.renderer.domElement.style.cursor = this.measureMode ? 'crosshair' : 'default';
      if (this.viewMode === '2d') this.controls2d.enabled = true;
      else this.controls3d.enabled = true;

      if (didMove && this.cb.onItemMoveCommit) {
        this.cb.onItemMoveCommit(committed.id, committed.x, committed.z);
      }
      return;
    }

    // Ignore click selection if user dragged to orbit/pan
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6 || this.measureMode) return;

    this._updatePointerNdc(e);
    const hitId = this._pickFurniture();
    this.setSelectedId(hitId);
    if (this.cb.onSelect) {
      this.cb.onSelect(hitId);
    }
  }

  _bindEvents() {
    const el = this.renderer.domElement;
    this._pd = (e) => this._onPointerDown(e);
    this._pm = (e) => this._onPointerMove(e);
    this._pu = (e) => this._onPointerUp(e);
    this._rs = () => this._resize();

    el.addEventListener('pointerdown', this._pd);
    el.addEventListener('pointermove', this._pm);
    el.addEventListener('pointerup', this._pu);
    el.addEventListener('pointercancel', this._pu);
    window.addEventListener('resize', this._rs);
  }

  _resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const aspect = w / h;

    this.renderer.setSize(w, h, false);
    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    // Size orthographic frustum nicely around the apartment footprint
    const frustumH = 12.8;
    const frustumW = frustumH * aspect;
    this.orthoCamera.left = -frustumW / 2;
    this.orthoCamera.right = frustumW / 2;
    this.orthoCamera.top = frustumH / 2;
    this.orthoCamera.bottom = -frustumH / 2;
    this.orthoCamera.updateProjectionMatrix();
  }

  _projectToOverlay(xCm, yCm, zCm) {
    const v = new THREE.Vector3(xCm * CM, yCm * CM, zCm * CM);
    v.project(this.activeCamera);
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      visible: v.z >= -1 && v.z <= 1,
    };
  }

  _updateOverlays() {
    // Crisp room labels
    const labelY = this.viewMode === '2d' ? 12 : 115;
    for (const { el, room } of this.roomLabelEls.values()) {
      const p = this._projectToOverlay(room.x + getRoomW(room) / 2, labelY, room.z + getRoomD(room) / 2);
      if (p.visible) {
        el.style.display = 'flex';
        el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
      } else {
        el.style.display = 'none';
      }
    }

    // 2D metric dimension labels
    for (const dim of this.dimLabelEls) {
      if (this.viewMode !== '2d') {
        dim.el.style.display = 'none';
        continue;
      }
      const p = this._projectToOverlay(dim.x, 4, dim.z);
      if (p.visible) {
        dim.el.style.display = 'block';
        dim.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
      } else {
        dim.el.style.display = 'none';
      }
    }

    // Tape measure readout
    if (this.measurePoints.length === 2) {
      const a = this.measurePoints[0];
      const b = this.measurePoints[1];
      const distCm = Math.round(Math.hypot(b.x - a.x, b.z - a.z));
      const mid = this._projectToOverlay((a.x + b.x) / 2, 20, (a.z + b.z) / 2);
      if (mid.visible) {
        this.measureEl.style.display = 'block';
        this.measureEl.textContent = `${distCm} cm (${(distCm / 100).toFixed(2)} m)`;
        this.measureEl.style.transform = `translate(${mid.x}px, ${mid.y}px) translate(-50%, -130%)`;
      }
    } else if (this.measurePoints.length === 1) {
      const a = this.measurePoints[0];
      const p = this._projectToOverlay(a.x, 20, a.z);
      this.measureEl.style.display = 'block';
      this.measureEl.textContent = 'Tap 2nd point';
      this.measureEl.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -130%)`;
    } else {
      this.measureEl.style.display = 'none';
    }
  }

  _animate() {
    this._raf = requestAnimationFrame(() => this._animate());
    if (this.viewMode === '2d') {
      this.controls2d.update();
    } else {
      this.controls3d.update();
      this._updateAutoHideWalls();
    }
    this.renderer.render(this.scene, this.activeCamera);
    this._updateOverlays();
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this._pd);
    el.removeEventListener('pointermove', this._pm);
    el.removeEventListener('pointerup', this._pu);
    el.removeEventListener('pointercancel', this._pu);
    window.removeEventListener('resize', this._rs);
    disposeObject(this.scene);
    this.controls3d.dispose();
    this.controls2d.dispose();
    this.renderer.dispose();
  }
}
