# Rangmanch: progress

## Current position
- **Current step:** 7. Save and open
- **Last finished task:** 6.3 Build `ColorPickerPanel` (color square/wheel, HEX, RGB, HSB, HSL synced conversion, eyedropper, recent & saved swatches) and verify with unit + E2E tests
- **Next action:** implement Step 7 (`.rgm` zip save/open with `fflate`, recent files, autosave, recovery dialog, and `.rgm` file association)
- **Last updated:** 2026-12-23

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
| 7 | Save and open | In progress | |
| 8 | Layers | Not started | |
| 9 | Selection and fill | Not started | |
| 10 | Brush engine | Not started | |
| 11 | Brush sets | Not started | |
| 12 | Media import | Not started | |
| 13 | Timeline | Not started | |
| 14 | Audio | Not started | |
| 15 | Export | Not started | |
| 16 | MCP server and security | Not started | |
| 17 | AI drawing | Not started | |
| 18 | Smudge and wet paint | Not started | |
| 19 | Keyframes and camera | Not started | |
| 20 | Bones | Not started | |
| 21 | Settings, testing and fixes | Not started | |
| 22 | Deploy | Not started | |

## Tasks for the current step
- [ ] 7.1 Install `fflate` and implement `.rgm` zip serializer/deserializer (`src/main/rgm/archive.ts`) with mimetype-first, manifest sha256, binary `.bin` stroke points, zip-slip/oversized guards, and atomic temp-file save
- [ ] 7.2 Add Electron IPC handlers for Save, Save As, Open, Recent files (`recent.json`), Autosave (`autosave/`), and `.rgm` file association
- [ ] 7.3 Build `RecoveryDialog` + wire Start/Studio Save & Open flows + add unit & E2E tests for round-trip reopen and crash recovery

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
