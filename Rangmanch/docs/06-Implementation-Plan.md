# Implementation Plan: Rangmanch

Dec 23, 2026 · @sid

Build Rangmanch in 22 steps, starting with a working pen and saved file, then animation, AI control, advanced brushes and bones.

## Rules for the agent

- Build one step at a time, in order.
- After each step, run the app and its tests, then check “Done when”.
- Report what works and what does not, then continue unless the user says stop.
- Make every change to a project go through the command system, so AI can use it too.
- Do not add features outside the PRD. These six documents replace the earlier build prompt.
- Ask before changing the stack, the file format or a feature. If documents conflict, ask.

## Steps

### Foundation

| Step | Build | Done when |
| --- | --- | --- |
| 1. Project setup | Electron, TypeScript, React, electron-vite, tests, security settings | A window opens and a sample test passes |
| 2. Schema and commands | Data Schema types, Zod checks, command system, undo history | Tests add, undo and redo a layer and reject bad data |
| 3. Design and Studio shell | Colors, fonts, buttons, inputs, panel layout | Light and dark shells match the Design Brief at 1280×720 |
| 4. Start and New project | Start screen, size presets, fps, background | Each preset creates a project with the right size |
| 5. Canvas and first pen | WebGL2 canvas, vector stroke, mouse and stylus | Drawing is smooth and the stroke data is stored |
| 6. Basic tools | Eraser, size, opacity, color picker, undo, redo | Brush and eraser keep separate values and all color formats agree |
| 7. Save and open | `.rgm`, recent files, autosave, recovery, file association | A reopened file looks the same, and a forced crash recovers |

### Drawing

| Step | Build | Done when |
| --- | --- | --- |
| 8. Layers | All layer actions, groups, blend modes, clipping | Every action works, undoes and survives reopening |
| 9. Selection and fill | Selection shapes, transforms, zoom, pan, rotate view, fill | Selected strokes move and stay vector; fill closes small gaps |
| 10. Brush engine | Brush settings files, textures, scatter, preview list | A new brush works by adding only a settings file |
| 11. Brush sets | Pens, pencils, markers, calligraphy, crayons, airbrushes, patterns | Each listed brush draws and replays identically |

### Animation

| Step | Build | Done when |
| --- | --- | --- |
| 12. Media import | FFmpeg, image and video layers, SVG cleaning | Every listed image and video type imports or shows a clear error |
| 13. Timeline | Cels, frames, hold, onion skin, layer start and duration | A 24-frame drawing animation plays at the chosen fps |
| 14. Audio | Audio tracks, waveform, trim, split, fade, recording | Sound stays in sync after editing and reopening |
| 15. Export | MP4, GIF, PNG sequence, image, SVG | Each export opens in another program and matches the canvas |

### AI control

| Step | Build | Done when |
| --- | --- | --- |
| 16. MCP server and security | Local server, token, Origin check, approval, tools for all built commands | An AI client creates and exports a project; wrong tokens are refused |
| 17. AI drawing | Canvas image feedback, human-like progressive strokes, pause, stop, undo | The user watches AI draw on its own layer and can stop it at once |

### Advanced art and rigging

Every step from here also adds its MCP tools.

| Step | Build | Done when |
| --- | --- | --- |
| 18. Smudge and wet paint | Smudge, watercolor, oil, blending brushes | Colors mix and replay identically after reopening |
| 19. Keyframes and camera | Properties, easing, camera track | A layer and camera animate and export correctly |
| 20. Bones | Bones, weights, inverse kinematics, poses | A drawn character waves using bones, by hand and by AI |

### Release

| Step | Build | Done when |
| --- | --- | --- |
| 21. Settings, testing and fixes | Shortcuts, error and empty states, performance, security review | TRD targets are measured and no known bug loses work |
| 22. Deploy | Installers for Windows, macOS and Linux, signing, GitHub Releases | A clean computer on each system installs it and opens a `.rgm` file |
