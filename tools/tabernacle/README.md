# Biblical 3D Teaching Tool — Tabernacle & Mount Sinai

A browser-based, photorealistic real-time 3D teaching tool built to follow along aloud with the construction of the Tabernacle and priestly garments in **Exodus 25, 26, 27, 28, and 30** *(Exodus 29 is intentionally skipped as it focuses on performing the ordination sacrifices)*.

## Core Rules

1. **Exact Biblical Accuracy (Rule #1):** Primary text is the **English Standard Version (ESV)** with a preference toward literal readings, falling back to the Masoretic Hebrew where needed for clarity. Canonical verbatim ESV reference files live in `texts/`.
2. **Photorealistic Visual Excellence (Rule #2):** High attention to physical sky lighting, granite and desert materials, shadows, atmosphere, and responsive performance across mobile and large classroom screens.
3. **Inspiration Credit:** Visual atmosphere and the Mount Sinai desert setting were inspired by **[Bible View](https://bibleview.pages.dev/)**, credited both here and in the in-app **About** menu.

## Quick Start

This directory (`tools/tabernacle/`) is a standalone Yarn 4 + Vite + TypeScript project so it does not modify anything outside `tools/tabernacle/`.

```bash
cd tools/tabernacle
yarn install
yarn dev        # Start local dev server
yarn verify     # Run scope guard + typecheck + unit tests + production build
```

### Scripts

- `yarn dev` — Run Vite dev server
- `yarn build` — Typecheck (`tsc --noEmit`) and build production bundle to `dist/`
- `yarn typecheck` — Strict TypeScript check across `src/`, `scripts/`, and configs
- `yarn guard` — Run `node scripts/check-scope.ts` to verify no files outside `tools/tabernacle/` were modified
- `yarn test` — Run scope guard + Vitest unit tests
- `yarn verify` — Full pre-merge gate: `guard` + `typecheck` + `test:unit` + `build`

## Architecture

Written in **strict TypeScript everywhere** using clean, composable modules and plain typed objects (avoiding classes and inheritance hierarchies):

- `src/engine/` — Reusable 3D biblical visualization engine:
  - `types.ts` — Core typed data model (`ProjectDefinition`, `ProjectItem`, `CameraShot`, `QualityProfile`)
  - `renderer.ts` — Three.js WebGL2 engine (AgX tone mapping, `PCFSoftShadowMap`, quality-tier scaling)
  - `sinaiTerrain.ts` — Deterministic Mount Sinai & Plain of Assembly heightfield, custom PBR slope/elevation/strata splatting shader, instanced Precambrian granite boulders, and arid desert scrub
  - `skyAtmosphere.ts` — Physically-based Rayleigh/Mie `Sky`, baked PMREM HDR environment map, golden raking sunlight, desert atmospheric haze, and sunlit dust motes
  - `proceduralTextures.ts` — Seamlessly tileable procedural sand-ripple and granite normal maps
  - `postProcessing.ts` — `EffectComposer` with high-threshold `UnrealBloomPass` (reserved for solar glint & future sacred-fire item reveals) + `OutputPass`
  - `cameraPath.ts` & `cameraController.ts` — Smooth eased Catmull-Rom Auto-mode camera fly-to (settles at resting pose without looping) and Manual game-style fly controls (`WASD + Q/E + Shift + Mouse` on desktop; touch look/pinch/pan on mobile)
  - `itemRegistry.ts`, `revealSystem.ts`, `input.ts` — Ordered teaching item progression (`↓` / `↑`), highlight toggle (`H`), and fire-reveal animation hooks
- `src/projects/tabernacle/` — Data-driven Tabernacle project definition, Sinai presets, and ordered Exodus 25–28, 30 item outline
- `src/app/` — Project Chooser, About modal, and responsive teaching HUD
- `texts/` — Verbatim ESV reference texts pasted by Aaron
- `scripts/check-scope.ts` — TypeScript scope guard verifying all branch changes stay strictly within `tools/tabernacle/`

## Renderer Decision

Milestone 001 uses **Three.js `WebGLRenderer` (WebGL2)** rather than experimental `WebGPURenderer`. WebGL2 delivers reliable physical `Sky`, PMREM HDR environment maps, soft shadows, AgX tone mapping, custom PBR terrain shaders, and bloom post-processing across desktop browsers, iOS/Android mobile devices, and headless SwiftShader verification without browser flags.

## Git Workflow & Scope Guard

- Feature branches follow `feature/tabernacle-XXX-name` (e.g. `feature/tabernacle-001-scaffold`).
- Every test run (`yarn test`) and pre-merge check (`yarn verify`) runs `scripts/check-scope.ts`, which fails if any committed or uncommitted file path falls outside `tools/tabernacle/`.

## Theological & Visual Research

- `research/scene-brief.md` — Opening scene geography (er-Raha, Ras es-Safsafeh, Jebel Musa), granite & alluvium color swatches, vegetation, golden-hour lighting, and summit cloud (Exod 24:15–18)
- `research/materials.md` — Material and metallurgical reference notes for Exodus 25–28, 30
- `research/prior-art.md` — Survey of prior biblical Tabernacle visualizations
- `texts/verses.jsonl` & `texts/items.md` — 179 verified ESV verses and 232 extracted teaching items (verified word-for-word against esv.org on 2027-01-01)
- `public/assets/ASSETS_LICENSE.md` — Attribution and licenses for Copernicus DEM GLO-30 topography and Poly Haven CC0 PBR textures
