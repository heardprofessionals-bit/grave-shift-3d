# Grave Shift 3D — Engine

Three.js + Vite + TypeScript recreation of **Grave Shift 3D** (1977 Route 9 Gas-N-Go night-shift horror).

## Setup & Commands

```bash
npm install
npm run dev      # Local dev server (http://localhost:5173)
npm run build    # Type-check (tsc --noEmit) + production bundle
npm run preview  # Preview production build
```

## Vercel & `@gameplay`

- `tsconfig.json` includes `"node"` in `"types"` and `"@types/node": "^22.10.0"` in `devDependencies` for clean `tsc --noEmit && vite build` on Vercel.
- `@gameplay` is aliased to `../gameplay/src` in `tsconfig.json` and `vite.config.ts`. Currently `src/game/simulation.ts` provides a self-contained 5-night simulation so the build passes standalone until `grave-shift/gameplay/src` is wired in.
- Exposes `window.__GRAVE_SHIFT_PERF__()` returning `{ drawCalls, triangles, fps, cpuMs, gpuMs, frameTimeP95Ms }`.

## Controls

- `WASD` / Arrows: Walk
- `Mouse`: Look (Pointer Lock)
- `E` / Left Click: Inspect target (Customer, Register, CCTV Monitors, Shoplift Mirror, Wall Phone, Radio)
- `Hold F`: Serve · `Hold X`: Refuse · `Hold C` (or Wall Phone): Call Sheriff
- `Tab`: Logbook · `P` / `Esc`: Settings (VHS/CRT FX toggle & sensitivity)
