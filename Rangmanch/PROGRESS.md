# Rangmanch: progress

## Current position
- **Current step:** 6. Basic tools
- **Last finished task:** 5.3 Connect Pointer Events (mouse, touch, stylus pressure & tilt) in `StudioCanvas` and verify drawing stores stroke data and passes tests
- **Next action:** implement Step 6 (Eraser partial/whole-stroke, separate brush/eraser size & opacity, color picker HEX/RGB/HSB/HSL + swatches + eyedropper)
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
| 6 | Basic tools | In progress | |
| 7 | Save and open | Not started | |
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
- [ ] 6.1 Add `stroke.erase` (partial) and `stroke.remove` (whole-stroke) commands in `CommandProcessor` with unit tests
- [ ] 6.2 Implement separate brush/eraser size & opacity state, eraser mode toggle (partial vs whole-stroke), and keyboard shortcuts
- [ ] 6.3 Build `ColorPickerPanel` (color square/wheel, HEX, RGB, HSB, HSL synced conversion, eyedropper, recent & saved swatches) and verify with unit + E2E tests

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
