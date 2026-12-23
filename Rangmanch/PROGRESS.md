# Rangmanch: progress

## Current position
- **Current step:** 18. Smudge and wet paint
- **Last finished task:** 17.3 Show visible "AI is drawing" badge on the canvas stage and add unit tests for progressive AI drawing & stop/undo
- **Next action:** implement Step 18 (smudge tool, watercolor & oil brush presets, wet paint mixing, and MCP smudge command)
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
| 11 | Brush sets | Done | `npm run typecheck`, `npm run build`, `npm test` (26/26), `npm run test:e2e` (1/1) |
| 12 | Media import | Done | `npm run typecheck`, `npm run build`, `npm test` (28/28), `npm run test:e2e` (1/1) |
| 13 | Timeline | Done | `npm run typecheck`, `npm run build`, `npm test` (29/29), `npm run test:e2e` (1/1) |
| 14 | Audio | Done | `npm run typecheck`, `npm run build`, `npm test` (30/30), `npm run test:e2e` (1/1) |
| 15 | Export | Done | `npm run typecheck`, `npm run build`, `npm test` (31/31), `npm run test:e2e` (1/1) |
| 16 | MCP server and security | Done | `npm run typecheck`, `npm run build`, `npm test` (32/32), `npm run test:e2e` (1/1) |
| 17 | AI drawing | Done | `npm run typecheck`, `npm run build`, `npm test` (34/34), `npm run test:e2e` (1/1) |
| 18 | Smudge and wet paint | In progress | |
| 19 | Keyframes and camera | Not started | |
| 20 | Bones | Not started | |
| 21 | Settings, testing and fixes | Not started | |
| 22 | Deploy | Not started | |

## Tasks for the current step
- [ ] 18.1 Add JSON brush presets for Watercolor (8 brushes) and Oil (7 brushes) in `src/shared/brushes/presets/`
- [ ] 18.2 Add `stroke.smudge` command in `CommandProcessor` + wet paint / smudge color mixing in `WebGLCanvas` & `StudioCanvas`
- [ ] 18.3 Add unit tests verifying smudge & wet paint mix colors and replay identically after `.rgm` reopening

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
