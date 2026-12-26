# Woodland 2 — 3D Home Planner

An interactive 2D/3D home planning web app for our **Woodland 2** two-room apartment (~49 m²).  
No build step required — runs directly on **GitHub Pages** or any local web server.

## How to Open & Preview
> **Important:** Do **not** double-click `index.html` directly (browsers block JavaScript modules from `file://`).  
> Instead, open it via Antigravity's local preview server or publish the folder to **GitHub Pages**:
> 1. In your GitHub repo, go to **Settings → Pages**.
> 2. Under **Build and deployment**, select **Deploy from a branch** → `main` / `/ (root)`.
> 3. Save, and open the GitHub Pages link on your laptop or iPhone 13 Safari.

## Files Included
- `index.html` — The main page structure and pinned Three.js (`three@0.188.0`) import map.
- `styles.css` — Minimalist architectural design, desktop side panels, and iPhone 13 safe-area mobile viewer mode.
- **`layout.js`** — **The only file you need to edit** to plug in exact blueprint measurements (all in integer cm).
- `catalog.js` — Starter furniture presets, flooring textures, and default color palettes.
- `storage.js` — Auto-save, named layout slots, version-safe JSON export/import (`schemaVersion: 1`), and automatic photo compression.
- `planner3d.js` — The Three.js WebGL 2D/3D engine (single source of truth).
- `app.js` — Controls, undo/redo, custom item creator, custom color swatches, and inspector card.
