# TRD: Rangmanch
 
Dec 23, 2026 · @sid
 
Rangmanch is a local desktop app built with Electron and TypeScript, with no server, database or accounts.
 
## Stack
 
### Frontend
 
| Decision | Choice | Reason |
| --- | --- | --- |
| Desktop shell | Electron, latest stable (45 now) | One codebase for Windows, macOS and Linux |
| Language | TypeScript, strict mode | Catches mistakes early, especially in AI-written code |
| Build | electron-vite | Fast reload with little setup |
| Interface | React | Widely known, so AI agents write it well |
| App state | Zustand | Small and simple |
| Drawing | Own WebGL2 engine | The brushes need custom shaders; WebGL2 is simpler than WebGPU |
| Path geometry | Paper.js core | Handles curve fitting, intersections and merging areas; drawing stays in our WebGL2 engine |
| Text shaping | HarfBuzz (harfbuzzjs) | Shapes Devanagari correctly and gives letter outlines |
| Heavy work | Web Workers | Keeps drawing smooth |
| Audio | Web Audio API | Built in and keeps playback in time |
| Video and GIF | FFmpeg (LGPL build with OpenH264), run as a separate process | One tool converts imports and writes exports |
 
### Backend
 
- **None.** The Electron main process handles files, FFmpeg and the MCP server, because the app runs entirely on the user’s computer.
- **Commands:** one typed command system, validated with Zod, serves both buttons and MCP. MCP requests pass from the main process to the drawing window.
 
### Database
 
- **None.** Projects are `.rgm` files (zip, read and written with fflate), and settings are a local JSON file. There are no records that need querying.
 
### Hosting
 
- **GitHub Releases** for installers built with electron-builder, because it is free for a public project and needs no server.
 
### Testing
 
- **Vitest** for commands and file format, and **Playwright** for app flows, to catch broken features after each phase.
 
## Tools
 
- **Authentication:** none for users, since there are no accounts. AI connections use a random local token plus the user’s approval.
- **Payments:** none, since the PRD has no paid features.
- **Email / notifications:** none by email. Messages appear inside the app.
- **Analytics:** none, so the app works offline and sends no user data. Errors go to a local log file.
 
## APIs
 
The app calls no paid online API. Anyone using an AI model pays that provider separately.
 
| API | Used for | Auth method | Limits / cost |
| --- | --- | --- | --- |
| [MCP](https://modelcontextprotocol.io/specification/latest/basic/transports/streamable-http), Streamable HTTP, using [`@modelcontextprotocol/server` v2](https://ts.sdk.modelcontextprotocol.io/) | AI control | Local token and Origin check | Free; this computer only |
| WebGL2 | Rendering | None | Texture size depends on the graphics card |
| Pointer Events | Mouse, touch, pressure, tilt | None | Pressure and tilt depend on the device |
| Web Audio | Playback and mixing | None | Free |
| MediaRecorder | Voice recording | System microphone permission | Free |
| FFmpeg (bundled program) | Media conversion and export | None | Free; follow its LGPL terms and check H.264 patent terms before selling |
 
An AI client that only supports stdio will need a small bridge program.
 
### Release costs
 
- **macOS:** the [Apple Developer Program](https://developer.apple.com/support/enrollment/) costs 99 USD a year and is needed to sign and notarize the app.
- **Windows:** ship test builds unsigned, then buy a code-signing certificate before public release. Microsoft’s [Artifact Signing](https://learn.microsoft.com/azure/artifact-signing/quickstart) accepts individual developers only in the US and Canada.
- **Linux:** ship an AppImage, which has no signing fee.
 
## Constraints
 
### Performance
 
These are targets to test, on a reference laptop with 8 GB RAM and integrated graphics, using a 1920×1080 project.
 
- Drawing at 60 frames per second, with under 30 ms from pen to screen
- Playback at the project fps with 10 layers
- A project with 100 frames opens in under 3 seconds
- Large canvases, up to 8192 px, are drawn in tiles, limited by the graphics card
- Undo stores commands, at least 100 steps
 
### Security
 
- Context isolation and sandbox on, Node integration off, strict content security policy
- MCP is off by default, listens on 127.0.0.1 only, checks Origin and token, and asks before the first connection
- AI can read and write only the open project and folders the user picked
- Every command, file and imported SVG is validated; scripts in SVG are removed
- Zip entries cannot write outside the project, and oversized files are rejected
- `.rgm` files are not encrypted
 
### Device support
 
- **Windows:** 10 and 11, 64-bit
- **macOS:** 13 Ventura or later, since [Electron 44 dropped macOS 12](https://electronjs.org/docs/latest/breaking-changes)
- **Linux:** Ubuntu 22.04 or later, 64-bit
- **Input:** mouse, touchpad, touch screen and pen tablet
- **Browsers:** not supported in v1
 