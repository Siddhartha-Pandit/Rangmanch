# Rangmanch: progress
 
## Current position
- **Current step:** 24. Path model and file version 2
- **Last finished task:** 23.3 Fix any gaps discovered during the audit and record the feature-by-feature report in `PROGRESS.md`
- **Next action:** implement Step 24 (Path and Text records in Data Schema, `.rgm` v2 upgrade from v1, and path/text commands)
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
| 24 | Path model and file version 2 | In progress | |
| 25 | Selection and node tools | Not started | |
| 26 | Pen and shapes | Not started | |
| 27 | Path brush and appearance | Not started | |
| 28 | Shape builder, live paint and pathfinder | Not started | |
| 29 | Text | Not started | |
| 30 | Rigging and release check | Not started | |
 
## Tasks for the current step
- [ ] 24.1 Add Path (`subpaths`, `stroke`, `fill`, `widthProfile`), Node (`id`, `x`, `y`, `inX`, `inY`, `outX`, `outY`, `kind`), RegionFill (live paint), Text (`content`, `fontId`, `size`, `x`, `y`, `spacing`, `align`, `color`), and Weight (`nodeId`) to `src/shared/schema/`
- [ ] 24.2 Upgrade `.rgm` archive reader/writer to schema version 2 (`src/main/rgm/archive.ts`) with step-by-step v1 -> v2 upgrade preserving v1 strokes unchanged
- [ ] 24.3 Add `path.add`, `path.update`, `path.delete`, `text.add`, `text.update`, `text.delete` commands in `CommandProcessor` + unit tests verifying v1 upgrade and v2 save/reopen/undo
 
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
- 2026-12-25: added live paint bucket and pathfinder to step 28.
 