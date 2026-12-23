# Rangmanch: progress

## Current position
- **Current step:** 11. Brush sets
- **Last finished task:** 10.3 Build `BrushLibraryPanel` (search, group tabs, preview strokes) and wire second-click Brush toggle in `StudioShell`
- **Next action:** implement Step 11 (add JSON brush presets for Pens, Pencils, Markers, Calligraphy, Crayons & pastels, Airbrushes, and Patterns, and test deterministic replay)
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
| 8 | Layers | Done | `npm run typecheck`, `npm run build`, `npm test` (20/20), `npm run test:e2e` (1/1) |
| 9 | Selection and fill | Done | `npm run typecheck`, `npm run build`, `npm test` (23/23), `npm run test:e2e` (1/1) |
| 10 | Brush engine | Done | `npm run typecheck`, `npm run build`, `npm test` (25/25), `npm run test:e2e` (1/1) |
| 11 | Brush sets | In progress | |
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
- [x] 11.1 Add JSON brush settings files for Pens, Pencils, Markers, Calligraphy, Crayons & pastels, Airbrushes, and Patterns in `src/shared/brushes/presets/`
- [ ] 11.2 Enhance `WebGLCanvas` tip shapes (stipple, bokeh, bubbles, smiley, leaf, ginkgo, flower, suns, halftone, dotted) for Pattern brushes
- [ ] 11.3 Add unit tests verifying every listed brush loads, draws, and replays identically

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
