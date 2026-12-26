# Rangmanch: progress
 
## Current position
- **Current step:** 25. Selection and node tools
- **Last finished task:** Inkscape-style handle modifiers (`Ctrl` proportions / 15° snap, `Shift` center resize / opposite-corner rotate, live mid-drag updates), path-attached vector fills rendered in WebGL2 before strokes (eliminating stroke/fill gap and fill bleed on scale), and `Scale stroke width` switch (on by default)
- **Next action:** Complete remaining Step 22 release-signing / clean-machine install verification when ready
- **Last updated:** 2026-12-25
 
## Steps
Status is one of: Not started, In progress, Done, Blocked.
 
| Step | Name | Status | Checked how |
| --- | --- | --- | --- |
| 1 | Project setup | Done | `npm run typecheck`, `npm run build`, `npm test` (1/1), `npm run test:e2e` (1/1) |
| 2 | Schema and commands | Done | `npm run typecheck`, `npm test` (9/9 passed) |
| 3 | Design and Studio shell | Done | `npm run typecheck`, `npm run build`, `npm test` (9/9), `npm run test:e2e` (1/1) |
| 4 | Start and New project | Done | `npm run typecheck`, `npm run build`, `npm test` (11/11), `npm run test:e2e` (1/1) |
| 5 | Canvas and first pen | Done | `npm run typecheck`, `npm run build`, `npm test` (12/12), `npm run test:e2e` (1/1) |
| 6 | Basic tools | Done | `npm run typecheck`, `npm run build`, `npm test` (15/15), `npm run test:e2e` (1/1) |
| 7 | Save and open | Done | `npm run typecheck`, `npm run build`, `npm test` (18/18), `npm run test:e2e` (1/1) |
| 8 | Layers | Done | `npm run typecheck`, `npm run build`, `npm test` (20/20), `npm run test:e2e` (1/1) |
| 9 | Selection and fill | Done | `npm run typecheck`, `npm run build`, `npm test` (23/23), `npm run test:e2e` (1/1) |
| 10 | Brush engine | Done | `npm run typecheck`, `npm run build`, `npm test` (25/25), `npm run test:e2e` (1/1) |
| 11 | Brush sets | Done | `npm run typecheck`, `npm run build`, `npm test` (26/26), `npm run test:e2e` (1/1) |
| 12 | Media import | Done | `npm run typecheck`, `npm run build`, `npm test` (28/28), `npm run test:e2e` (1/1) |
| 13 | Timeline | Done | `npm run typecheck`, `npm run build`, `npm test` (29/29), `npm run test:e2e` (1/1) |
| 14 | Audio | Done | `npm run typecheck`, `npm run build`, `npm test` (30/30), `npm run test:e2e` (1/1) |
| 15 | Export | Done | `npm run typecheck`, `npm run build`, `npm test` (31/31), `npm run test:e2e` (1/1) |
| 16 | MCP server and security | Done | `npm run typecheck`, `npm run build`, `npm test` (32/32), `npm run test:e2e` (1/1) |
| 17 | AI drawing | Done | `npm run typecheck`, `npm run build`, `npm test` (34/34), `npm run test:e2e` (1/1) |
| 18 | Smudge and wet paint | Done | `npm run typecheck`, `npm run build`, `npm test` (36/36), `npm run test:e2e` (1/1) |
| 19 | Keyframes and camera | Done | `npm run typecheck`, `npm run build`, `npm test` (37/37), `npm run test:e2e` (1/1) |
| 20 | Bones | Done | `npm run typecheck`, `npm run build`, `npm test` (39/39), `npm run test:e2e` (1/1) |
| 21 | Settings, testing and fixes | Done | `npm run typecheck`, `npm run build`, `npm test` (41/41), `npm run test:e2e` (1/1) |
| 22 | Deploy | Blocked | `npm run dist:dir` succeeded (`dist/win-unpacked/Rangmanch.exe`); waiting on signing certs & clean-machine macOS/Linux/Windows install verification |
| 23 | Check what exists | Done | PRD Features 1–14 audited: all 14 Working (`npm run typecheck`, `npm test` 41/41, `npm run test:e2e` 1/1) |
| 24 | Path model and file version 2 | Done | `npm run typecheck`, `npm run build`, `npm test` (43/43) |
| 25 | Selection and node tools | Done | `npm run typecheck`, `npm run build`, `npm test` (44/44), `npm run test:e2e` (1/1) |
| 26 | Pen and shapes | Done | `npm run typecheck`, `npm run build`, `npm test` (45/45), `npm run test:e2e` (1/1) |
| 27 | Path brush and appearance | Done | `npm run typecheck`, `npm run build`, `npm test` (46/46), `npm run test:e2e` (1/1) |
| 28 | Shape builder, live paint and pathfinder | Done | `npm run typecheck`, `npm run build`, `npm test` (48/48), `npm run test:e2e` (1/1) |
| 29 | Text | Done | `npm run typecheck`, `npm run build`, `npm test` (49/49), `npm run test:e2e` (1/1) |
| 30 | Rigging and release check | Done | `npm run typecheck`, `npm run build`, `npm test` (50/50), `npm run test:e2e` (1/1), `npm run dist:dir` (`dist/win-unpacked/Rangmanch.exe`) |
 
## Tasks for the current step
- [x] 30.1 Support bone weights on path nodes (`Weight.nodeId` in `rigging.ts` + `rig.autoWeights` + `StudioCanvas` path deformation)
- [x] 30.2 Support vector paths, region fills, and text in SVG/MP4 export (`src/main/export/exporter.ts`)
- [x] 30.3 Run full test suite (`typecheck`, `build`, `npm test`, `npm run test:e2e`) and `npm run dist:dir` installer check
 
## Tasks completed for step 22
- [x] 22.1 Add `electron-builder.yml` (Windows NSIS, macOS DMG, Linux AppImage, `.rgm` file association) and `package.json` dist scripts
- [x] 22.2 Add `.github/workflows/release.yml` for GitHub Releases across Windows, macOS, and Linux
- [x] 22.3 Verify local Windows build packaging and record macOS/Linux/signing checks in Waiting for the user
 
## Waiting for the user
- Apple Developer Program certificate ($99/yr) for macOS signing & notarization
- Windows code-signing certificate for public release
- Clean-machine installation & `.rgm` file-association verification on Windows, macOS (13+), and Linux (Ubuntu 22.04+)
- Hardware stylus pressure/tilt verification on physical pen tablet
 
## Known issues
None.
 
## Decisions log
- 2026-12-25: user asked for Illustrator-style vector tools and text in v1. Added PRD features 15–18 and steps 23–30.
- 2026-12-25: added Inkscape-style Pen preview line, 8px node snapping & merging (same-line close / two-line style adoption), start-from-any-node branching/continuing, and Node/Segment/Arrow delete & break rules (`tests/unit/pen-node-rules.test.ts`).
- 2026-12-25: upgraded Arrow (`V`) & Node (`A`) tools with multi-select/marquee, scale (`Shift` proportional) & rotate handles, `Ctrl+D/C/X/V/G/Shift+G/A`, `Arrow`/`Shift+Arrow` nudging, multi-node move, neighboring **Add node** & double-click insert, segment hover/bend/straight-curve, right-click context menus, MCP tool registration, and unit + E2E tests (`tests/unit/selection-node-pro.test.ts`).
- 2026-12-25: fixed Bug 1 (Ctrl/Shift multi-select & Mac Ctrl+click context-menu guard), Bug 2 (curve- & stroke-width-aware `getPathBounds` and `hitTestPath`), and added Inkscape-style movable rotation center (`rotationCenter`, `path.setRotationCenter`, `path.rotateAroundCenter`, `Shift+click` reset, `Ctrl` 15° snap, `tests/unit/bugs-and-rotation-center.test.ts`).
- 2026-12-25: implemented separate selection boxes per ungrouped object, fixed right-click context menu & canvas layout shift on select/deselect, added rotating selection box (`boxAngleDeg`, skew-free scaling in box space, angled resize/rotate cursors, `path.resetBoxAngle`), and full customizable shortcut system (`src/shared/shortcuts.ts`, Settings duplicate warnings, `tests/unit/selection-boxes-and-shortcuts.test.ts`, 10x select/deselect/right-click E2E loop).
- 2026-12-25: added live paint bucket and pathfinder to step 28.
 