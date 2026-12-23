# Rangmanch: progress

## Current position
- **Current step:** 14. Audio
- **Last finished task:** 13.3 Build `TimelinePanel` (playback controls, frame/seconds input, time ruler, per-layer tracks with cel blocks, camera track, drag layer ends) and E2E test
- **Next action:** implement Step 14 (Web Audio playback/sync, waveform display, trim/split/move/volume/fade commands, and voice recording)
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
| 14 | Audio | In progress | |
| 15 | Export | Not started | |
| 16 | MCP server and security | Not started | |
| 17 | AI drawing | Not started | |
| 18 | Smudge and wet paint | Not started | |
| 19 | Keyframes and camera | Not started | |
| 20 | Bones | Not started | |
| 21 | Settings, testing and fixes | Not started | |
| 22 | Deploy | Not started | |

## Tasks for the current step
- [ ] 14.1 Add audio edit commands (`audio.trim`, `audio.split`, `audio.volume`, `audio.fade`) in `CommandProcessor` + unit tests
- [ ] 14.2 Implement Web Audio playback/mixing synced to `currentFrame` and project fps + waveform peak extraction
- [ ] 14.3 Add `MediaRecorder` voice recording (with clear microphone-denied error) and audio track controls in `TimelinePanel`

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
