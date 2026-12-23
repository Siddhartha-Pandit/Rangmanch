# Rangmanch: progress

## Current position
- **Current step:** 8. Layers
- **Last finished task:** 7.3 Build `RecoveryDialog` + wire Start/Studio Save & Open flows + add unit & E2E tests for round-trip reopen and crash recovery
- **Next action:** implement Step 8 (duplicate, merge, group, hide, lock, clip, opacity, blend mode, and LayersPanel UI)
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
| 7 | Save and open | Done | `npm run typecheck`, `npm run build`, `npm test` (18/18), `npm run test:e2e` (1/1) |
| 8 | Layers | In progress | |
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
- [ ] 8.1 Add `layer.duplicate`, `layer.merge`, and `layer.group` commands in `CommandProcessor` (blocking merging media into drawing layer) + unit tests
- [ ] 8.2 Support layer opacity, blend mode, clipping, and group hierarchy in `WebGLCanvas` / `StudioCanvas`
- [ ] 8.3 Build `LayersPanel` UI (blend mode, opacity, list with type icon, name edit, hide, lock, clip, drag reorder, add, group, duplicate, delete) and E2E test

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
