# Rangmanch: progress

## Current position
- **Current step:** 20. Bones
- **Last finished task:** 19.3 Add blue keyframe diamonds, Add Keyframe, and Easing selector to `TimelinePanel` + unit tests
- **Next action:** implement Step 20 (bones, weights, inverse kinematics, pose keyframes, Manch rig mode UI, and `.rgm` rig binary persistence)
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
| 18 | Smudge and wet paint | Done | `npm run typecheck`, `npm run build`, `npm test` (36/36), `npm run test:e2e` (1/1) |
| 19 | Keyframes and camera | Done | `npm run typecheck`, `npm run build`, `npm test` (37/37), `npm run test:e2e` (1/1) |
| 20 | Bones | In progress | |
| 21 | Settings, testing and fixes | Not started | |
| 22 | Deploy | Not started | |

## Tasks for the current step
- [ ] 20.1 Add `rig.addBone`, `rig.deleteBone`, `rig.autoWeights`, `rig.paintWeights`, and `rig.pose` commands in `CommandProcessor` (loop prevention, blocking media rigging)
- [ ] 20.2 Implement 2D bone kinematics (FK/IK) and Linear Blend Skinning deformation in `src/shared/rigging.ts` + `.rgm` `rigs/<id>.json` & `rigs/<id>.bin` persistence
- [ ] 20.3 Build Manch rig mode UI (blue bones, round joints, weight colors, Bone tree panel, Done button) + unit & E2E tests

## Waiting for the user
None.

## Known issues
None.

## Decisions log
None.
