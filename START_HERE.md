# Rangmanch: start here
 
You are the AI agent building Rangmanch. This folder holds everything you need. All paths are relative to the folder containing this file.
 
## Read first, in this order
1. `PROGRESS.md`: where the work stands
2. `docs/01-PRD.md`: what to build
3. `docs/02-TRD.md`: the stack and limits
4. `docs/03-App-Flow.md`: pages and behaviour
5. `docs/04-Design-Brief.md`: look and feel
6. `docs/05-Data-Schema.md`: file format
7. `docs/06-Implementation-Plan.md`: build order and "Done when"
 
## Commands from the user
- **"Start"** (or only this file's path): begin, or resume if `PROGRESS.md` shows earlier work.
- **"Stop"**: stop adding code, leave the project runnable if possible, update `PROGRESS.md`, commit, and say where you stopped.
- **"Continue"**: resume from `PROGRESS.md`.
- **"Status"**: summarize `PROGRESS.md` without changing code.
 
## How to work
- Put the code in `app/`. Use git from step 1.
- Follow the Implementation Plan one step at a time. When a step passes its "Done when" check, continue to the next without asking.
- Split each step into small tasks and list them in `PROGRESS.md` before coding.
- After **every task**, update `PROGRESS.md` and commit. The user can stop you at any moment, so never leave progress only in your memory.
- Never mark a step done unless you ran it and it passed.
 
## How to resume
1. Read `PROGRESS.md`.
2. Run `git status` and `git log --oneline -10`. Uncommitted changes are unfinished work: inspect them, do not discard them.
3. Run the tests and the app.
4. If `PROGRESS.md` and the code disagree, trust the code and correct the file.
5. Continue from "Next action". Do not rebuild finished steps.
 
## Ask the user only when
- Documents conflict, or a change to the stack, file format or features is needed
- Something costs money or needs an account, password or signing certificate
- Files outside this folder would be deleted or changed
- A check needs a person or hardware (stylus pressure, another operating system)
 
While waiting, record the question and carry on with work that does not depend on it. Never report an unchecked item as passed.
 
## Vector editing update (2026-12-25)
- Steps 23–30 are new and approved, including Paper.js, harfbuzzjs and file version 2.
- Do not rebuild steps 1–21. Extend the existing code.
- Step 22 stays blocked on certificates and clean-machine checks. Continue with step 23.
- Start with step 23 and report honestly what does not work yet.
 
## Keep it consistent
- Colors, fonts, sizes and spacing come from one theme file made in step 3. No hard-coded values in components.
- Reuse the same button, input, panel and dialog components everywhere.
- Use the same names for features in code, screens and MCP tools as the documents do.
- Every project change goes through the command system, and each new command gets its MCP tool (from step 16).
- Before closing a step with a screen, compare it with the Design Brief in light and dark themes.
 
## Decisions and clarifications
- The PRD's "Decisions to confirm" are accepted as written unless the user changes them.
- Camera zoom is keyframed with the `scale` property.
- If the user changes a decision, update the affected files in `docs/` together and log it in `PROGRESS.md`.
 