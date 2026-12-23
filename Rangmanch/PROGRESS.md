# Rangmanch: progress

## Current position
- **Current step:** 5. Canvas and first pen
- **Last finished task:** 4.3 Wire Start <-> Studio navigation and add unit + Playwright tests verifying every preset creates a project with the right size
- **Next action:** build WebGL2 canvas, vector stroke data storage (`stroke.add` command), and mouse/stylus pointer input
- **Last updated:** 2026-12-23

## Steps
Status is one of: Not started, In progress, Done, Blocked.

| Step | Name | Status | Checked how |
| --- | --- | --- | --- |
| 1 | Project setup | Done | `npm run typecheck`, `npm run build`, `npm test` (1/1), `npm run test:e2e` (1/1) |
| 2 | Schema and commands | Done | `npm run typecheck`, `npm test` (9/9 passed) |
| 3 | Design and Studio shell | Done | `npm run typecheck`, `npm run build`, `npm test` (9/9), `npm run test:e2e` (1/1) |
| 4 | Start and New project | Done | `npm run typecheck`, `npm run build`, `npm test` (11/11), `npm run test:e2e` (1/1) |
| 5 | Canvas and first pen | In progress | |
| 6 | Basic tools | Not started | |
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
- [x] 5.1 Add `stroke.add` command, stroke action + point storage in `Project`/`CommandProcessor`, and unit tests
- [x] 5.2 Build WebGL2 2D vector stroke renderer (`src/renderer/src/canvas/WebGLCanvas.ts`) with tile/viewport support and fallback
- [ ] 5.3 Connect Pointer Events (mouse, touch, stylus pressure & tilt) in `StudioCanvas` and verify drawing stores stroke data and passes tests

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
