/**
 * textures.js — High-DPI procedural HTML <canvas> PBR texture generator
 * (albedo map + bumpMap + roughnessMap) driven strictly by centimeter
 * specs in layout.js SURFACE_MATERIALS.
 * Zero external image URLs — 100% reliable offline & on GitHub Pages.
 */

import * as THREE from 'three';
import { SURFACE_MATERIALS } from './layout.js';

const FALLBACK_SPECS = {
  oak_aqua: { type: 'wood_plank', baseColor: '#c8ab84', grainColor: '#a8875f', grooveColor: '#8b6d49', plankLengthCm: 138, plankWidthCm: 19.1, direction: 'z', roughness: 0.62 },
  oak_std: { type: 'wood_plank', baseColor: '#c9a67c', grainColor: '#a58055', grooveColor: '#84623d', plankLengthCm: 138, plankWidthCm: 19.1, direction: 'z', roughness: 0.65 },
  light_oak: { type: 'wood_plank', baseColor: '#d8c2a1', grainColor: '#b99c74', grooveColor: '#9c7e57', plankLengthCm: 138, plankWidthCm: 19.1, direction: 'z', roughness: 0.66 },
  dark_walnut: { type: 'wood_plank', baseColor: '#7d5d44', grainColor: '#5c412c', grooveColor: '#412b1b', plankLengthCm: 138, plankWidthCm: 19.1, direction: 'z', roughness: 0.62 },
  tile_bath: { type: 'tile_grid', baseColor: '#dfd7cb', variationColor: '#d6cdc0', groutColor: '#eae5dc', tileWidthCm: 60, tileHeightCm: 120, groutWidthCm: 0.3, roughness: 0.78 },
  tile_out: { type: 'tile_grid', baseColor: '#c8c4bc', variationColor: '#bdb8af', groutColor: '#9f9b94', tileWidthCm: 60, tileHeightCm: 60, groutWidthCm: 0.4, roughness: 0.88 },
  gray_tile: { type: 'tile_grid', baseColor: '#c9cac6', variationColor: '#bebfb9', groutColor: '#a3a59e', tileWidthCm: 60, tileHeightCm: 60, groutWidthCm: 0.3, roughness: 0.75 },
  decking: { type: 'tile_grid', baseColor: '#9e8063', variationColor: '#8f7154', groutColor: '#6f563f', tileWidthCm: 120, tileHeightCm: 14, groutWidthCm: 0.5, roughness: 0.85 },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const clean = String(hex || '#cccccc').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function shiftRgb({ r, g, b }, dr, dg = dr, db = dr) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r + dr)},${clamp(g + dg)},${clamp(b + db)})`;
}

function configureTex(canvas, isColor, repeatU, repeatV, anisotropy) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatU, repeatV);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates seamless wood plank canvases (e.g. Swiss Krono 6201 Velence tölgy).
 * World coverage: 4 planks wide (4 * 19.1 = 76.4 cm) x 2 planks long (2 * 138 = 276 cm).
 */
function buildWoodPlankCanvases(spec, seed = 6201) {
  const cols = 4;
  const rows = 2;
  const W = 512;
  const H = 1024;
  const plankW = W / cols;
  const plankH = H / rows;
  const worldW = spec.plankWidthCm * cols;
  const worldH = spec.plankLengthCm * rows;

  const albedo = document.createElement('canvas');
  albedo.width = W;
  albedo.height = H;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = W;
  bump.height = H;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = W;
  rough.height = H;
  const rctx = rough.getContext('2d');

  const base = hexToRgb(spec.baseColor || '#c8ab84');
  const grain = hexToRgb(spec.grainColor || '#a8875f');
  const baseRoughVal = Math.round((spec.roughness ?? 0.62) * 255);

  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = `rgb(${baseRoughVal},${baseRoughVal},${baseRoughVal})`;
  rctx.fillRect(0, 0, W, H);

  const rand = mulberry32(seed);
  // Staggered vertical end joints per plank column
  const stagger = [0, 0.37, 0.68, 0.21];

  for (let c = 0; c < cols; c++) {
    const x0 = c * plankW;
    const offsetY = stagger[c % stagger.length] * plankH;

    // Draw extra wrapped segment above/below for seamless repeat along Z
    for (let r = -1; r <= rows; r++) {
      const y0 = r * plankH + offsetY;
      const shadeShift = (rand() - 0.5) * 18;
      const warmShift = (rand() - 0.5) * 8;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, plankW, plankH);
      ctx.clip();

      ctx.fillStyle = shiftRgb(base, shadeShift + warmShift, shadeShift, shadeShift - warmShift * 0.5);
      ctx.fillRect(x0, y0, plankW, plankH);

      // Subtle cross-plank lighting gradient for natural oak richness
      const grad = ctx.createLinearGradient(x0, y0, x0 + plankW, y0);
      grad.addColorStop(0, 'rgba(0,0,0,0.04)');
      grad.addColorStop(0.5, 'rgba(255,250,240,0.05)');
      grad.addColorStop(1, 'rgba(0,0,0,0.045)');
      ctx.fillStyle = grad;
      ctx.fillRect(x0, y0, plankW, plankH);

      // Longitudinal fine wood grain fibers (along Z axis)
      for (let i = 0; i < 42; i++) {
        const gx = x0 + rand() * plankW;
        const alpha = 0.06 + rand() * 0.14;
        ctx.strokeStyle = `rgba(${grain.r},${grain.g},${grain.b},${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.6 + rand() * 1.4;
        ctx.beginPath();
        const wave = (rand() - 0.5) * 10;
        const freq = 0.006 + rand() * 0.01;
        ctx.moveTo(gx, y0);
        for (let yy = 0; yy <= plankH; yy += 64) {
          ctx.lineTo(gx + Math.sin(yy * freq) * wave, y0 + yy);
        }
        ctx.stroke();

        // Mirror faint grain into bump & roughness
        bctx.strokeStyle = `rgba(170,170,170,${(alpha * 0.55).toFixed(3)})`;
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(gx, y0);
        bctx.lineTo(gx + wave * 0.25, y0 + plankH);
        bctx.stroke();
      }

      // Subtle oak knot occasionally
      if (rand() > 0.65) {
        const kx = x0 + 18 + rand() * (plankW - 36);
        const ky = y0 + 60 + rand() * (plankH - 120);
        ctx.fillStyle = `rgba(${grain.r - 22},${grain.g - 20},${grain.b - 18},0.28)`;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 4 + rand() * 4, 8 + rand() * 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4V-groove chamfered seams on ALL 4 edges
      ctx.strokeStyle = spec.grooveColor || '#8b6d49';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(x0 + 1.3, y0 + 1.3, plankW - 2.6, plankH - 2.6);

      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x0 + 0.6, y0 + 0.6, plankW - 1.2, plankH - 1.2);

      // Recessed V-groove on bumpMap
      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 3.2;
      bctx.strokeRect(x0 + 1.2, y0 + 1.2, plankW - 2.4, plankH - 2.4);

      // Higher matte roughness in groove
      rctx.strokeStyle = 'rgb(220,220,220)';
      rctx.lineWidth = 3;
      rctx.strokeRect(x0 + 1.2, y0 + 1.2, plankW - 2.4, plankH - 2.4);

      ctx.restore();
    }
  }

  return { albedo, bump, rough, worldW, worldH };
}

/**
 * Generates seamless ceramic tile grid canvases (e.g. Boost Natural Kaolin / Ash / Terrace).
 * World coverage: 2 x 2 tiles for natural tonal variation without visible repetition.
 */
function buildTileGridCanvases(spec, seed = 3060) {
  const cols = 2;
  const rows = 2;
  const worldW = (spec.tileWidthCm || 60) * cols;
  const worldH = (spec.tileHeightCm || 60) * rows;

  // Choose sharp high-DPI canvas resolution preserving aspect ratio
  const maxDim = 512;
  const aspect = worldW / worldH;
  const W = aspect >= 1 ? maxDim : Math.max(256, Math.round(maxDim * aspect));
  const H = aspect >= 1 ? Math.max(256, Math.round(maxDim / aspect)) : maxDim;

  const tileW = W / cols;
  const tileH = H / rows;
  const groutPxX = Math.max(2, ((spec.groutWidthCm || 0.3) / worldW) * W);
  const groutPxY = Math.max(2, ((spec.groutWidthCm || 0.3) / worldH) * H);

  const albedo = document.createElement('canvas');
  albedo.width = W;
  albedo.height = H;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = W;
  bump.height = H;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = W;
  rough.height = H;
  const rctx = rough.getContext('2d');

  // Fill background with grout color
  ctx.fillStyle = spec.groutColor || '#e8e2d8';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#4a4a4a';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = 'rgb(240,240,240)'; // Matte grout
  rctx.fillRect(0, 0, W, H);

  const base = hexToRgb(spec.baseColor || '#dfd7cb');
  const alt = hexToRgb(spec.variationColor || spec.baseColor || '#d6cdc0');
  const tileRoughVal = Math.round((spec.roughness ?? 0.76) * 255);
  const rand = mulberry32(seed);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tileW + groutPxX / 2;
      const y = r * tileH + groutPxY / 2;
      const w = tileW - groutPxX;
      const h = tileH - groutPxY;

      const mix = rand();
      const jitter = (rand() - 0.5) * 6;
      const col = shiftRgb(
        {
          r: base.r * (1 - mix) + alt.r * mix,
          g: base.g * (1 - mix) + alt.g * mix,
          b: base.b * (1 - mix) + alt.b * mix,
        },
        jitter
      );

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);

      // Subtle mineral / clay clouding (Atlas Concorde Boost Natural aesthetic)
      for (let m = 0; m < 10; m++) {
        const mx = x + rand() * w;
        const my = y + rand() * h;
        const rad = Math.min(w, h) * (0.25 + rand() * 0.45);
        const shade = rand() > 0.5 ? 'rgba(255,253,248,0.06)' : 'rgba(90,82,72,0.05)';
        const rg = ctx.createRadialGradient(mx, my, 2, mx, my, rad);
        rg.addColorStop(0, shade);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(x, y, w, h);
      }

      // Ultra-fine natural matte stone speckle
      for (let s = 0; s < 140; s++) {
        const sx = x + rand() * w;
        const sy = y + rand() * h;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(70,62,54,0.05)';
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }

      // Subtle edge highlight for realistic rectified ceramic tile bevel
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.restore();

      // Raised tile face on bumpMap & smoother roughness
      bctx.fillStyle = '#cfcfcf';
      bctx.fillRect(x, y, w, h);
      rctx.fillStyle = `rgb(${tileRoughVal},${tileRoughVal},${tileRoughVal})`;
      rctx.fillRect(x, y, w, h);
    }
  }

  return { albedo, bump, rough, worldW, worldH };
}

const canvasCache = new Map();

function getCachedCanvases(materialId) {
  if (canvasCache.has(materialId)) return canvasCache.get(materialId);
  const spec = SURFACE_MATERIALS[materialId] || FALLBACK_SPECS[materialId] || SURFACE_MATERIALS.velence_tolgy || FALLBACK_SPECS.light_oak;
  let hash = 0;
  for (let i = 0; i < materialId.length; i++) hash = (hash * 31 + materialId.charCodeAt(i)) | 0;
  const built = spec.type === 'wood_plank'
    ? buildWoodPlankCanvases(spec, Math.abs(hash) + 17)
    : buildTileGridCanvases(spec, Math.abs(hash) + 53);
  const entry = { ...built, spec };
  canvasCache.set(materialId, entry);
  return entry;
}

/**
 * Builds a metric-scaled PBR MeshStandardMaterial with high-DPI CanvasTexture
 * (albedo map + bumpMap + roughnessMap) ready to be disposed safely when removed.
 */
export function makeSurfaceMaterial(materialId, spanUCm, spanVCm, opts = {}) {
  const { albedo, bump, rough, worldW, worldH, spec } = getCachedCanvases(materialId);
  const repeatU = Math.max(0.1, spanUCm / worldW);
  const repeatV = Math.max(0.1, spanVCm / worldH);
  const aniso = opts.anisotropy ?? 4;

  const map = configureTex(albedo, true, repeatU, repeatV, aniso);
  const bumpMap = configureTex(bump, false, repeatU, repeatV, aniso);
  const roughnessMap = configureTex(rough, false, repeatU, repeatV, aniso);

  if (opts.offsetU || opts.offsetV) {
    map.offset.set(opts.offsetU || 0, opts.offsetV || 0);
    bumpMap.offset.set(opts.offsetU || 0, opts.offsetV || 0);
    roughnessMap.offset.set(opts.offsetU || 0, opts.offsetV || 0);
  }

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: spec.type === 'wood_plank' ? 0.008 : 0.006,
    roughnessMap,
    roughness: 1.0, // Driven by roughnessMap
    metalness: 0.02,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}
