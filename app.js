/**
 * app.js — State management, Undo/Redo (structuredClone), UI panels,
 * Custom Catalog, Custom Colors, Inspector, Layout Slots & JSON Sharing.
 */

import { FLOOR_MATERIALS, FURNITURE_PRESETS, PRESET_FURNITURE_COLORS, PRESET_WALL_COLORS } from './catalog.js';
import { ROOMS } from './layout.js';
import { Planner3D } from './planner3d.js';
import {
  compressImageFile,
  createDefaultState,
  deleteSlot,
  exportStateAsJson,
  listSlots,
  loadAutoSave,
  makeFallbackImageDataUrl,
  normalizeCustomCatalogItem,
  normalizeFurnitureItem,
  normalizeState,
  saveAutoSave,
  saveSlot,
  uid,
} from './storage.js';

const clone = (obj) => structuredClone(obj);
const mobileMq = window.matchMedia('(max-width: 900px)');

let state = loadAutoSave() || createDefaultState();
let selectedId = null;
let pendingUploadedDataUrl = '';

const undoStack = [];
const redoStack = [];
const MAX_HISTORY = 40;

const $ = (id) => document.getElementById(id);

let toastTimer = null;
function showToast(msg, duration = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, duration);
}

function updateHistoryButtons() {
  $('btnUndo').disabled = undoStack.length === 0;
  $('btnRedo').disabled = redoStack.length === 0;
}

function commitState(mutator, { recordHistory = true, forceAll = false } = {}) {
  if (recordHistory) {
    undoStack.push(clone(state));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  }
  const next = clone(state);
  mutator(next);
  next.updatedAt = new Date().toISOString();
  state = next;

  const res = saveAutoSave(state);
  if (!res.ok) {
    showToast(res.error, 4500);
  }

  planner.setState(state, { forceAll });
  $('layoutSubtitle').textContent = state.layoutName || 'Woodland 2';
  updateHistoryButtons();
  renderColorsTab();
  renderSavedCatalog();
  renderInspector();
}

function undo() {
  if (undoStack.length === 0) return;
  redoStack.push(clone(state));
  state = undoStack.pop();
  saveAutoSave(state);
  planner.setState(state, { forceAll: true });
  if (selectedId && !state.furniture.some((f) => f.id === selectedId)) {
    selectedId = null;
    planner.setSelectedId(null);
  }
  $('layoutSubtitle').textContent = state.layoutName || 'Woodland 2';
  updateHistoryButtons();
  renderColorsTab();
  renderSavedCatalog();
  renderInspector();
  showToast('Undone');
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(clone(state));
  state = redoStack.pop();
  saveAutoSave(state);
  planner.setState(state, { forceAll: true });
  $('layoutSubtitle').textContent = state.layoutName || 'Woodland 2';
  updateHistoryButtons();
  renderColorsTab();
  renderSavedCatalog();
  renderInspector();
  showToast('Redone');
}

// Initialize 3D / 2D Planner Engine
const planner = new Planner3D($('canvasContainer'), $('overlayContainer'), {
  onSelect: (id) => {
    selectedId = id;
    renderInspector();
  },
  onItemMoveCommit: (id, x, z) => {
    commitState((draft) => {
      const target = draft.furniture.find((f) => f.id === id);
      if (target) {
        target.x = x;
        target.z = z;
      }
    });
  },
});

planner.setState(state, { forceAll: true });
planner.setReadOnly(mobileMq.matches);
$('layoutSubtitle').textContent = state.layoutName || 'Woodland 2';

mobileMq.addEventListener('change', (e) => {
  planner.setReadOnly(e.matches);
  renderInspector();
});

// Prevent iOS Safari pinch/double-tap page zoom outside canvas
document.addEventListener('gesturestart', (e) => e.preventDefault());

// ---------- TOP BAR CONTROLS ----------
$('btnToggleLeft').addEventListener('click', () => {
  $('leftPanel').classList.toggle('collapsed');
  setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
});
$('btnToggleRight').addEventListener('click', () => {
  $('rightPanel').classList.toggle('collapsed');
  setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
});

for (const btn of document.querySelectorAll('[data-view]')) {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-view]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const mode = btn.dataset.view;
    planner.setViewMode(mode);
    const deskHint = document.querySelector('#canvasHint .desktop-only');
    if (deskHint) {
      deskHint.textContent = mode === '2d'
        ? 'Click item to select · Drag selected item to move · Drag empty space to pan'
        : 'Click item to select · Drag selected item to move · Drag empty space to orbit';
    }
  });
}

for (const btn of document.querySelectorAll('.wall-btn')) {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.wall-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    planner.setWallMode(btn.dataset.wall);
  });
}

$('btnMeasure').addEventListener('click', () => {
  const active = $('btnMeasure').classList.toggle('active');
  planner.setMeasureMode(active);
  if (active) showToast('Tap two points on the floor to measure cm');
});

$('btnDoorsOpen').addEventListener('click', () => {
  const open = $('btnDoorsOpen').classList.toggle('active');
  planner.setDoorsOpen(open);
  showToast(open ? 'Doors slightly open (30°)' : 'Doors closed');
});

$('btnSwingArcs').addEventListener('click', () => {
  const show = $('btnSwingArcs').classList.toggle('active');
  planner.setShowSwingArcs(show);
});

$('btnSnapGrid').addEventListener('click', () => {
  const active = $('btnSnapGrid').classList.toggle('active');
  planner.setSnapping({ grid: active });
});

$('btnSnapWall').addEventListener('click', () => {
  const active = $('btnSnapWall').classList.toggle('active');
  planner.setSnapping({ wall: active });
});

$('btnUndo').addEventListener('click', undo);
$('btnRedo').addEventListener('click', redo);
$('btnResetCam').addEventListener('click', () => planner.resetCamera());

// Tabs
for (const tabBtn of document.querySelectorAll('.tab-btn')) {
  tabBtn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
    tabBtn.classList.add('active');
    $(`tab-${tabBtn.dataset.tab}`).classList.add('active');
  });
}

// ---------- CATALOG PRESETS ----------
function addFurnitureToPlan(template) {
  const item = normalizeFurnitureItem({
    ...template,
    id: uid('f'),
    x: 210,
    z: 360,
    rotationY: 0,
    locked: false,
  });
  commitState((draft) => {
    draft.furniture.push(item);
  });
  selectedId = item.id;
  planner.setSelectedId(item.id);
  renderInspector();
  showToast(`Added ${item.name}`);
}

function renderCatalogPresets() {
  const container = $('presetList');
  container.innerHTML = '';
  for (const preset of FURNITURE_PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'preset-card';
    btn.innerHTML = `
      <span class="preset-swatch" style="background:${preset.color}"></span>
      <span class="preset-name">${preset.name}</span>
      <span class="preset-dims">${preset.width} × ${preset.depth} × ${preset.height} cm</span>
    `;
    btn.addEventListener('click', () => {
      addFurnitureToPlan({ ...preset, presetId: preset.id });
    });
    container.appendChild(btn);
  }
}

// ---------- CUSTOM ITEM CREATOR & SAVED ITEMS ----------
$('ciImageFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const compressed = await compressImageFile(file, 400, 0.75);
    pendingUploadedDataUrl = compressed;
    $('ciPreviewImg').src = compressed;
    $('ciPreviewWrap').hidden = false;
    showToast('Photo compressed & ready');
  } catch (err) {
    showToast(err.message || 'Could not process image', 3500);
  }
});

$('ciClearImg').addEventListener('click', () => {
  pendingUploadedDataUrl = '';
  $('ciImageFile').value = '';
  $('ciPreviewWrap').hidden = true;
});

function readCustomItemForm() {
  return normalizeCustomCatalogItem({
    id: uid('cat'),
    presetId: 'box',
    name: $('ciName').value.trim() || 'Custom Item',
    width: $('ciW').value,
    depth: $('ciD').value,
    height: $('ciH').value,
    elevation: $('ciElev').value,
    color: $('ciColor').value,
    imageUrl: pendingUploadedDataUrl || $('ciImageUrl').value.trim(),
    storeUrl: $('ciStoreUrl').value.trim(),
    notes: $('ciNotes').value.trim(),
  });
}

function resetCustomItemForm() {
  $('customItemForm').reset();
  $('ciW').value = '147';
  $('ciD').value = '39';
  $('ciH').value = '147';
  $('ciElev').value = '0';
  $('ciColor').value = '#ebe8e2';
  pendingUploadedDataUrl = '';
  $('ciPreviewWrap').hidden = true;
}

$('customItemForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const item = readCustomItemForm();
  commitState((draft) => {
    draft.customCatalog.unshift(item);
    draft.furniture.push(normalizeFurnitureItem({ ...item, id: uid('f'), x: 210, z: 360 }));
  });
  resetCustomItemForm();
  showToast(`Saved & added "${item.name}"`);
});

$('btnSaveCatalogOnly').addEventListener('click', () => {
  if (!$('ciName').value.trim()) {
    showToast('Enter an item name first');
    return;
  }
  const item = readCustomItemForm();
  commitState((draft) => {
    draft.customCatalog.unshift(item);
  });
  resetCustomItemForm();
  showToast(`Saved "${item.name}" to My Items`);
});

function renderSavedCatalog() {
  const container = $('savedCatalogList');
  container.innerHTML = '';
  if (!state.customCatalog.length) {
    container.innerHTML = '<p class="panel-hint">No saved items yet. Add your real IKEA or store pieces above.</p>';
    return;
  }
  for (const item of state.customCatalog) {
    const row = document.createElement('div');
    row.className = 'saved-item-row';
    const fallback = makeFallbackImageDataUrl(item.name, item.width, item.depth, item.height, item.color);
    const imgSrc = item.imageUrl || fallback;

    const img = document.createElement('img');
    img.src = imgSrc;
    img.alt = item.name;
    img.onerror = () => {
      img.onerror = null;
      img.src = fallback;
    };

    const info = document.createElement('div');
    info.innerHTML = `<div class="preset-name">${escapeHtml(item.name)}</div>
      <div class="preset-dims">${item.width}×${item.depth}×${item.height} cm</div>`;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '4px';
    const addBtn = document.createElement('button');
    addBtn.className = 'btn-secondary';
    addBtn.style.padding = '5px 8px';
    addBtn.textContent = '+ Add';
    addBtn.addEventListener('click', () => addFurnitureToPlan(item));

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-danger';
    delBtn.style.padding = '5px 7px';
    delBtn.textContent = '×';
    delBtn.title = 'Remove from My Items';
    delBtn.addEventListener('click', () => {
      commitState((draft) => {
        draft.customCatalog = draft.customCatalog.filter((c) => c.id !== item.id);
      });
    });

    actions.append(addBtn, delBtn);
    row.append(img, info, actions);
    container.appendChild(row);
  }
}

// ---------- COLORS & FLOORING ----------
$('ccPicker').addEventListener('input', (e) => {
  $('ccHex').value = e.target.value;
});
$('ccHex').addEventListener('input', (e) => {
  if (/^#[0-9a-f]{6}$/i.test(e.target.value)) {
    $('ccPicker').value = e.target.value;
  }
});

$('customColorForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const hex = $('ccPicker').value;
  const name = $('ccName').value.trim();
  if (!name) return;
  commitState((draft) => {
    draft.customColors.push({ id: uid('cc'), name, hex });
  });
  $('ccName').value = '';
  showToast(`Saved color "${name}"`);
});

function renderColorsTab() {
  // Wall colors (preset + custom)
  const wallWrap = $('wallColorSwatches');
  wallWrap.innerHTML = '';
  const allWallColors = [
    ...PRESET_WALL_COLORS.map((c) => ({ name: c.name, hex: c.hex })),
    ...state.customColors.map((c) => ({ name: c.name, hex: c.hex })),
  ];
  for (const c of allWallColors) {
    const btn = document.createElement('button');
    btn.className = `swatch-btn ${state.wallColor?.toLowerCase() === c.hex.toLowerCase() ? 'active' : ''}`;
    btn.title = `${c.name} (${c.hex})`;
    btn.innerHTML = `<span class="swatch-dot" style="background:${c.hex}"></span><span>${escapeHtml(c.name.slice(0, 10))}</span>`;
    btn.addEventListener('click', () => {
      commitState((draft) => {
        draft.wallColor = c.hex;
      }, { forceAll: true });
    });
    wallWrap.appendChild(btn);
  }

  // Per-room flooring
  const floorWrap = $('roomFloorList');
  floorWrap.innerHTML = '';
  for (const room of ROOMS) {
    const row = document.createElement('div');
    row.className = 'room-floor-row';
    const currentMat = state.roomStyles?.[room.id]?.floorMaterial || room.floorMaterial;
    const label = document.createElement('span');
    label.textContent = room.label;
    const select = document.createElement('select');
    for (const fm of FLOOR_MATERIALS) {
      const opt = document.createElement('option');
      opt.value = fm.id;
      opt.textContent = fm.label;
      if (fm.id === currentMat) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      commitState((draft) => {
        draft.roomStyles[room.id] = {
          ...(draft.roomStyles[room.id] || {}),
          floorMaterial: select.value,
        };
      }, { forceAll: true });
    });
    row.append(label, select);
    floorWrap.appendChild(row);
  }

  // Saved custom palette chips
  const customWrap = $('customColorList');
  customWrap.innerHTML = '';
  for (const c of state.customColors) {
    const chip = document.createElement('span');
    chip.className = 'custom-chip';
    chip.innerHTML = `<span class="custom-chip-dot" style="background:${c.hex}"></span><span>${escapeHtml(c.name)}</span>`;
    const del = document.createElement('button');
    del.className = 'mini-link';
    del.style.color = '#8e8a80';
    del.textContent = '×';
    del.title = 'Delete swatch';
    del.addEventListener('click', () => {
      commitState((draft) => {
        draft.customColors = draft.customColors.filter((x) => x.id !== c.id);
      });
    });
    chip.appendChild(del);
    customWrap.appendChild(chip);
  }
}

// ---------- INSPECTOR (DESKTOP + MOBILE SHEET) ----------
$('btnDeselect').addEventListener('click', () => {
  selectedId = null;
  planner.setSelectedId(null);
  renderInspector();
});

$('btnCloseMobileSheet').addEventListener('click', () => {
  selectedId = null;
  planner.setSelectedId(null);
  renderInspector();
});

function buildInspectorContent(item, readOnly) {
  const wrap = document.createElement('div');
  const fallback = makeFallbackImageDataUrl(item.name, item.width, item.depth, item.height, item.color);

  const img = document.createElement('img');
  img.className = 'inspector-photo';
  img.src = item.imageUrl || fallback;
  img.alt = item.name;
  img.onerror = () => {
    img.onerror = null;
    img.src = fallback;
  };
  wrap.appendChild(img);

  const heading = document.createElement('h3');
  heading.className = 'inspector-heading';
  heading.textContent = item.name;
  wrap.appendChild(heading);

  const meta = document.createElement('div');
  meta.className = 'inspector-meta';
  meta.textContent = `${item.width} × ${item.depth} × ${item.height} cm` + (item.elevation > 0 ? ` · Elev: ${item.elevation} cm` : '');
  wrap.appendChild(meta);

  if (item.notes) {
    const notes = document.createElement('div');
    notes.className = 'inspector-notes';
    notes.textContent = item.notes;
    wrap.appendChild(notes);
  }

  if (item.storeUrl) {
    const link = document.createElement('a');
    link.className = 'store-link-btn';
    link.href = item.storeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Open Store Link ↗';
    wrap.appendChild(link);
  }

  if (readOnly) {
    return wrap;
  }

  // Desktop Editing Controls
  const form = document.createElement('div');
  form.className = 'stack-form';

  const updateItem = (patch) => {
    commitState((draft) => {
      const target = draft.furniture.find((f) => f.id === item.id);
      if (target) Object.assign(target, patch);
    });
  };

  form.innerHTML = `
    <label class="field">
      <span>Name</span>
      <input type="text" id="insName" value="${escapeAttr(item.name)}" />
    </label>
    <div class="row-3">
      <label class="field"><span>W (cm)</span><input type="number" id="insW" min="5" value="${item.width}" /></label>
      <label class="field"><span>D (cm)</span><input type="number" id="insD" min="5" value="${item.depth}" /></label>
      <label class="field"><span>H (cm)</span><input type="number" id="insH" min="1" value="${item.height}" /></label>
    </div>
    <div class="row-2">
      <label class="field"><span>Elevation (cm)</span><input type="number" id="insElev" min="0" max="260" value="${item.elevation || 0}" /></label>
      <label class="field"><span>Color</span><input type="color" id="insColor" value="${item.color}" /></label>
    </div>
    <label class="field"><span>Store Link</span><input type="url" id="insStoreUrl" value="${escapeAttr(item.storeUrl)}" placeholder="https://www.ikea.com/..." /></label>
    <label class="field"><span>Notes / Price</span><input type="text" id="insNotes" value="${escapeAttr(item.notes)}" placeholder="Optional notes" /></label>
  `;

  // Quick color palette chips for furniture (presets + custom)
  const paletteRow = document.createElement('div');
  paletteRow.style.display = 'flex';
  paletteRow.style.flexWrap = 'wrap';
  paletteRow.style.gap = '4px';
  const combinedColors = [...PRESET_FURNITURE_COLORS, ...state.customColors];
  for (const c of combinedColors) {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.title = c.name;
    dot.style.width = '20px';
    dot.style.height = '20px';
    dot.style.padding = '0';
    dot.style.borderRadius = '50%';
    dot.style.background = c.hex;
    dot.style.border = item.color.toLowerCase() === c.hex.toLowerCase() ? '2px solid #2c5f4f' : '1px solid rgba(0,0,0,0.2)';
    dot.addEventListener('click', () => updateItem({ color: c.hex }));
    paletteRow.appendChild(dot);
  }
  form.appendChild(paletteRow);

  // Wire field changes
  form.querySelector('#insName').addEventListener('change', (e) => updateItem({ name: e.target.value.trim() || item.name }));
  form.querySelector('#insW').addEventListener('change', (e) => updateItem({ width: Math.max(5, Number(e.target.value) || item.width) }));
  form.querySelector('#insD').addEventListener('change', (e) => updateItem({ depth: Math.max(5, Number(e.target.value) || item.depth) }));
  form.querySelector('#insH').addEventListener('change', (e) => updateItem({ height: Math.max(1, Number(e.target.value) || item.height) }));
  form.querySelector('#insElev').addEventListener('change', (e) => updateItem({ elevation: Math.max(0, Number(e.target.value) || 0) }));
  form.querySelector('#insColor').addEventListener('change', (e) => updateItem({ color: e.target.value }));
  form.querySelector('#insStoreUrl').addEventListener('change', (e) => updateItem({ storeUrl: e.target.value.trim() }));
  form.querySelector('#insNotes').addEventListener('change', (e) => updateItem({ notes: e.target.value.trim() }));

  wrap.appendChild(form);

  // Actions grid
  const actions = document.createElement('div');
  actions.className = 'action-grid';

  const mkBtn = (label, cls, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  };

  actions.append(
    mkBtn('Rotate +90°', 'btn-secondary', () => updateItem({ rotationY: (item.rotationY + 90) % 360 })),
    mkBtn('Rotate +15°', 'btn-secondary', () => updateItem({ rotationY: (item.rotationY + 15) % 360 })),
    mkBtn('Duplicate', 'btn-secondary', () => {
      const dup = normalizeFurnitureItem({ ...item, id: uid('f'), x: item.x + 25, z: item.z + 25, locked: false });
      commitState((draft) => {
        draft.furniture.push(dup);
      });
      selectedId = dup.id;
      planner.setSelectedId(dup.id);
      renderInspector();
    }),
    mkBtn(item.locked ? 'Unlock' : 'Lock', 'btn-secondary', () => updateItem({ locked: !item.locked })),
  );

  wrap.appendChild(actions);

  const delBtn = mkBtn('Delete Item', 'btn-danger', () => {
    commitState((draft) => {
      draft.furniture = draft.furniture.filter((f) => f.id !== item.id);
    });
    selectedId = null;
    planner.setSelectedId(null);
    renderInspector();
  });
  delBtn.style.width = '100%';
  delBtn.style.marginTop = '8px';
  wrap.appendChild(delBtn);

  return wrap;
}

function renderInspector() {
  const desktopWrap = $('inspectorDesktop');
  const mobileSheet = $('mobileInspectorSheet');
  const mobileWrap = $('inspectorMobile');
  const isMobile = mobileMq.matches;
  const item = state.furniture.find((f) => f.id === selectedId) || null;

  $('btnDeselect').hidden = !item;

  if (!item) {
    desktopWrap.innerHTML = `<div class="inspector-empty">
      <p><strong>No item selected</strong></p>
      <p class="panel-hint">Click any furniture piece in 2D or 3D to view its photo, exact cm dimensions, store link, and edit controls.</p>
    </div>`;
    mobileSheet.hidden = true;
    mobileWrap.innerHTML = '';
    return;
  }

  desktopWrap.innerHTML = '';
  desktopWrap.appendChild(buildInspectorContent(item, false));

  if (isMobile) {
    mobileWrap.innerHTML = '';
    mobileWrap.appendChild(buildInspectorContent(item, true));
    mobileSheet.hidden = false;
  } else {
    mobileSheet.hidden = true;
  }
}

// ---------- SAVED LAYOUTS & JSON IMPORT / EXPORT ----------
$('btnLayoutsOpen').addEventListener('click', () => {
  renderSlotsList();
  $('layoutsModal').hidden = false;
});
$('btnCloseLayoutsModal').addEventListener('click', () => {
  $('layoutsModal').hidden = true;
});
$('layoutsModal').addEventListener('click', (e) => {
  if (e.target === $('layoutsModal')) $('layoutsModal').hidden = true;
});

$('btnSaveSlot').addEventListener('click', () => {
  const name = $('slotNameInput').value.trim();
  if (!name) {
    showToast('Enter a name like "Idea A"');
    return;
  }
  const res = saveSlot(name, state);
  if (!res.ok) {
    showToast(res.error, 4500);
    return;
  }
  state = { ...state, layoutName: name };
  saveAutoSave(state);
  $('layoutSubtitle').textContent = name;
  $('slotNameInput').value = '';
  renderSlotsList();
  showToast(`Saved "${name}"`);
});

function renderSlotsList() {
  const wrap = $('slotsList');
  const slots = listSlots();
  wrap.innerHTML = '';
  if (!slots.length) {
    wrap.innerHTML = '<p class="panel-hint">No saved slots yet.</p>';
    return;
  }
  for (const s of slots) {
    const row = document.createElement('div');
    row.className = 'slot-row';
    const d = s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : '';
    row.innerHTML = `<div class="slot-info"><span class="slot-name">${escapeHtml(s.layoutName)}</span><span class="slot-date">${d} · ${(s.furniture || []).length} items</span></div>`;
    const btns = document.createElement('div');
    btns.style.display = 'flex';
    btns.style.gap = '4px';

    const loadBtn = document.createElement('button');
    loadBtn.className = 'btn-secondary';
    loadBtn.style.padding = '5px 9px';
    loadBtn.textContent = 'Load';
    loadBtn.addEventListener('click', () => {
      const normalized = normalizeState(s);
      commitState((draft) => Object.assign(draft, normalized), { forceAll: true });
      selectedId = null;
      planner.setSelectedId(null);
      renderInspector();
      $('layoutsModal').hidden = true;
      showToast(`Loaded "${normalized.layoutName}"`);
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-danger';
    delBtn.style.padding = '5px 8px';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      deleteSlot(s.layoutName);
      renderSlotsList();
    });

    btns.append(loadBtn, delBtn);
    row.appendChild(btns);
    wrap.appendChild(row);
  }
}

$('btnExportJson').addEventListener('click', () => {
  exportStateAsJson(state);
  showToast('Exported JSON file');
});

$('inputImportJson').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const normalized = normalizeState(parsed);
    commitState((draft) => Object.assign(draft, normalized), { forceAll: true });
    selectedId = null;
    planner.setSelectedId(null);
    renderInspector();
    $('layoutsModal').hidden = true;
    showToast(`Imported "${normalized.layoutName}"`);
  } catch {
    showToast('Invalid JSON file. Please pick a saved Woodland 2 export.', 4000);
  } finally {
    e.target.value = '';
  }
});

$('btnResetStarter').addEventListener('click', () => {
  if (!confirm('Reset to the starter Woodland 2 layout? Your current changes will be pushed to Undo history.')) return;
  const fresh = createDefaultState();
  commitState((draft) => Object.assign(draft, fresh), { forceAll: true });
  selectedId = null;
  planner.setSelectedId(null);
  renderInspector();
  $('layoutsModal').hidden = true;
  showToast('Reset to Starter Plan');
});

// Keyboard shortcuts (desktop)
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return;
  }
  if (!selectedId || mobileMq.matches) return;
  if (e.key.toLowerCase() === 'r') {
    commitState((draft) => {
      const target = draft.furniture.find((f) => f.id === selectedId);
      if (target && !target.locked) target.rotationY = (target.rotationY + 90) % 360;
    });
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    commitState((draft) => {
      draft.furniture = draft.furniture.filter((f) => f.id !== selectedId);
    });
    selectedId = null;
    planner.setSelectedId(null);
    renderInspector();
  }
});

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[m]);
}

function escapeAttr(str) {
  return escapeHtml(str);
}

// Initial render
renderCatalogPresets();
renderSavedCatalog();
renderColorsTab();
renderInspector();
updateHistoryButtons();
