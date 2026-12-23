# Rangmanch: progress

## Current position
- **Current step:** 4. Start and New project
- **Last finished task:** 3.3 Build Studio shell and verify Light/Dark themes at 1280x720
- **Next action:** split Step 4 (Start and New project) into tasks in `PROGRESS.md` and implement the Start screen and New project dialog
- **Last updated:** 2026-12-23

## Steps
Status is one of: Not started, In progress, Done, Blocked.

| Step | Name | Status | Checked how |
| --- | --- | --- | --- |
| 1 | Project setup | Done | `npm run typecheck`, `npm run build`, `npm test` (1/1), `npm run test:e2e` (1/1) |
| 2 | Schema and commands | Done | `npm run typecheck`, `npm test` (9/9 passed) |
| 3 | Design and Studio shell | Done | `npm run typecheck`, `npm run build`, `npm test` (9/9), `npm run test:e2e` (1/1) |
| 4 | Start and New project | In progress | |
| 5 | Canvas and first pen | Not started | |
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
- [ ] 4.1 Make `CommandProcessor` sandbox-safe and create presets (`src/shared/presets.ts`) + Zustand project store (`src/renderer/src/store/projectStore.ts`)
- [ ] 4.2 Build `StartScreen` and `NewProjectDialog` with true-shape preset tiles, aspect lock, fps presets/custom, and background options
- [ ] 4.3 Wire Start <-> Studio navigation and add unit + Playwright tests verifying every preset creates a project with the right size

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
