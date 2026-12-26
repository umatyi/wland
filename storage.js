/**
 * storage.js — Version-safe state normalization, localStorage persistence,
 * named layout slots, JSON import/export, and safe image compression.
 */

import { APARTMENT_META, INITIAL_FURNITURE, ROOMS } from './layout.js';

export const SCHEMA_VERSION = 1;
const AUTOSAVE_KEY = 'woodland2_w2a0808_autosave_v14';
const SLOTS_KEY = 'woodland2_w2a0808_slots_v14';

function inferPresetId(item = {}) {
  if (typeof item.presetId === 'string' && item.presetId) return item.presetId;
  const s = `${item.id || ''} ${item.name || ''}`.toLowerCase();
  if (s.includes('flyghöjd') || s.includes('flyghojd') || s.includes('állólámpa') || s.includes('lamp')) return 'floor_lamp';
  if (s.includes('örträsk') || s.includes('ortrask') || s.includes('oertraesk')) return 'ortrask_table';
  if (s.includes('friheten')) return 'friheten_sofa';
  if (s.includes('ålhult') || s.includes('alhult')) return 'alhult_table';
  if (s.includes('léces') || s.includes('slatted')) return 'slatted_chair';
  if (s.includes('kitchen') || s.includes('konyhapult') || s.includes('counter')) return 'kitchen_counter';
  if (s.includes('upper')) return 'upper_cabinet';
  if (s.includes('fridge') || s.includes('hűtő') || s.includes('huto')) return 'fridge';
  if (s.includes('wardrobe') || s.includes('szekrény') || s.includes('gardrób') || s.includes('gardrob')) return 'wardrobe';
  if (s.includes('dining') || s.includes('étkező') || s.includes('bistro') || s.includes('asztal') && !s.includes('dohányzó')) return 'dining_table';
  if (s.includes('coffee') || s.includes('dohányzó')) return 'coffee_table';
  if (s.includes('sofa') || s.includes('kanapé') || s.includes('kanape')) return 'sofa';
  if (s.includes('armchair') || s.includes('fotel')) return 'armchair';
  if (s.includes('chair') || s.includes('szék')) return 'chair';
  if (s.includes('tv')) return 'tv_console';
  if (s.includes('bed') || s.includes('ágy') || s.includes('franciaágy')) return 'double_bed';
  if (s.includes('nightstand') || s.includes('éjjeli')) return 'nightstand';
  if (s.includes('desk') || s.includes('íróasztal')) return 'desk';
  if (s.includes('rug') || s.includes('szőnyeg')) return 'rug';
  if (s.includes('plant') || s.includes('növény')) return 'plant';
  if (s.includes('vanity') || s.includes('sink') || s.includes('mosdó')) return 'vanity';
  if (s.includes('shower') || s.includes('zuhany')) return 'shower';
  return 'box';
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Generates a crisp fallback SVG card for furniture with missing or failed images.
 */
export function makeFallbackImageDataUrl(name, width, depth, height, color = '#d8d2c7') {
  const safeName = String(name || 'Furniture')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 28);
  const dims = `${Math.round(width || 0)} × ${Math.round(depth || 0)} × ${Math.round(height || 0)} cm`;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240">
      <rect width="400" height="240" fill="#f1efe9"/>
      <rect x="20" y="20" width="360" height="200" rx="10" fill="#faf9f6" stroke="#ded9ce" stroke-width="2"/>
      <rect x="165" y="54" width="70" height="46" rx="6" fill="${color}" stroke="#9b958b" stroke-width="1.5"/>
      <rect x="155" y="70" width="12" height="30" rx="4" fill="${color}" stroke="#9b958b" stroke-width="1.5"/>
      <rect x="233" y="70" width="12" height="30" rx="4" fill="${color}" stroke="#9b958b" stroke-width="1.5"/>
      <text x="200" y="142" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="16" font-weight="600" fill="#2c2c28">${safeName}</text>
      <text x="200" y="168" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="13" fill="#6d6961">${dims}</text>
      <text x="200" y="196" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="11" fill="#9a958b">No photo loaded</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function normalizeFurnitureItem(item = {}) {
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : fallback;
  };
  return {
    id: typeof item.id === 'string' && item.id ? item.id : uid('f'),
    presetId: inferPresetId(item),
    name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Custom Item',
    width: Math.max(5, num(item.width, 80)),
    depth: Math.max(5, num(item.depth, 50)),
    height: Math.max(1, num(item.height, 75)),
    elevation: Math.max(0, num(item.elevation, 0)),
    x: num(item.x, 160),
    z: num(item.z, 420),
    rotationY: Number.isFinite(Number(item.rotationY)) ? Math.round(Number(item.rotationY)) % 360 : 0,
    color: typeof item.color === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(item.color)
      ? item.color
      : '#c9c4bb',
    locked: Boolean(item.locked),
    imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : '',
    storeUrl: typeof item.storeUrl === 'string' ? item.storeUrl : '',
    notes: typeof item.notes === 'string' ? item.notes : '',
    price: typeof item.price === 'string' ? item.price : '',
  };
}

export function normalizeCustomCatalogItem(item = {}) {
  const norm = normalizeFurnitureItem(item);
  return {
    id: norm.id,
    presetId: norm.presetId || 'box',
    name: norm.name,
    width: norm.width,
    depth: norm.depth,
    height: norm.height,
    elevation: norm.elevation,
    color: norm.color,
    imageUrl: norm.imageUrl,
    storeUrl: norm.storeUrl,
    notes: norm.notes,
    price: norm.price,
  };
}

export function createDefaultRoomStyles() {
  const styles = {};
  for (const r of ROOMS) {
    styles[r.id] = {
      floorMaterial: r.floorMaterial || 'light_oak',
      wallColor: r.wallColor || '#ebe7e0',
    };
  }
  return styles;
}

export function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    apartmentName: APARTMENT_META.name,
    layoutName: 'Starter Plan',
    updatedAt: new Date().toISOString(),
    wallColor: APARTMENT_META.wallPaintColor || '#f7f6f2',
    roomStyles: createDefaultRoomStyles(),
    customColors: [
      { id: 'cc_sage', name: 'Kitchen Sage', hex: '#9aa896' },
      { id: 'cc_clay', name: 'Warm Clay', hex: '#c89b82' },
    ],
    customCatalog: [],
    furniture: INITIAL_FURNITURE.map(normalizeFurnitureItem),
  };
}

/**
 * Version-safe loader: accepts partial or older JSON files and fills defaults
 * cleanly without crashing.
 */
export function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;

  const roomStyles = createDefaultRoomStyles();
  if (raw.roomStyles && typeof raw.roomStyles === 'object') {
    for (const r of ROOMS) {
      const incoming = raw.roomStyles[r.id];
      if (incoming && typeof incoming === 'object') {
        if (typeof incoming.floorMaterial === 'string') {
          roomStyles[r.id].floorMaterial = incoming.floorMaterial;
        }
        if (typeof incoming.wallColor === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(incoming.wallColor)) {
          roomStyles[r.id].wallColor = incoming.wallColor;
        }
      }
    }
  }

  const customColors = Array.isArray(raw.customColors)
    ? raw.customColors
        .filter((c) => c && typeof c.hex === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.hex))
        .map((c) => ({
          id: typeof c.id === 'string' && c.id ? c.id : uid('cc'),
          name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : c.hex.toUpperCase(),
          hex: c.hex,
        }))
    : base.customColors;

  const customCatalog = Array.isArray(raw.customCatalog)
    ? raw.customCatalog.map(normalizeCustomCatalogItem)
    : [];

  const furniture = Array.isArray(raw.furniture)
    ? raw.furniture.map(normalizeFurnitureItem)
    : base.furniture;

  return {
    schemaVersion: SCHEMA_VERSION,
    apartmentName: typeof raw.apartmentName === 'string' ? raw.apartmentName : base.apartmentName,
    layoutName: typeof raw.layoutName === 'string' && raw.layoutName.trim() ? raw.layoutName.trim() : 'Imported Plan',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    wallColor: typeof raw.wallColor === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw.wallColor)
      ? raw.wallColor
      : base.wallColor,
    roomStyles,
    customColors,
    customCatalog,
    furniture,
  };
}

export function saveAutoSave(state) {
  try {
    const payload = { ...state, schemaVersion: SCHEMA_VERSION, updatedAt: new Date().toISOString() };
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    console.warn('Auto-save failed:', err);
    return {
      ok: false,
      error: 'Browser storage is full. Try exporting your plan as JSON or using smaller reference photos.',
    };
  }
}

export function loadAutoSave() {
  try {
    const text = localStorage.getItem(AUTOSAVE_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text);
    return normalizeState(parsed);
  } catch (err) {
    console.warn('Failed to read auto-save:', err);
    return null;
  }
}

export function listSlots() {
  try {
    const text = localStorage.getItem(SLOTS_KEY);
    if (!text) return [];
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSlot(name, state) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return { ok: false, error: 'Please enter a layout name.' };
  const slots = listSlots();
  const payload = {
    ...normalizeState(state),
    layoutName: cleanName,
    updatedAt: new Date().toISOString(),
  };
  const existingIdx = slots.findIndex((s) => s.layoutName.toLowerCase() === cleanName.toLowerCase());
  if (existingIdx >= 0) {
    slots[existingIdx] = payload;
  } else {
    slots.unshift(payload);
  }
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
    return { ok: true, slots };
  } catch (err) {
    console.warn('Failed to save slot:', err);
    return {
      ok: false,
      error: 'Could not save layout slot — browser storage is full. Export JSON to keep a backup.',
    };
  }
}

export function deleteSlot(name) {
  const slots = listSlots().filter((s) => s.layoutName !== name);
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
    return { ok: true, slots };
  } catch {
    return { ok: false, error: 'Could not update saved slots.' };
  }
}

export function exportStateAsJson(state) {
  const payload = {
    ...normalizeState(state),
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeFile = (payload.layoutName || 'woodland2-plan')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFile || 'woodland2-plan'}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Resize and compress a user-uploaded image via <canvas> so it stays tiny
 * inside localStorage (~400px wide, JPEG quality ~0.75).
 */
export function compressImageFile(file, maxWidth = 400, quality = 0.75) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        // Prefer WebP if supported and smaller, fallback to JPEG
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
