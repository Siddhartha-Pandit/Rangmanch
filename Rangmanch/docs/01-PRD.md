# PRD: Rangmanch
 
Dec 23, 2026 · @sid
 
## Overview
 
Rangmanch is a desktop app for vector drawing, painting and 2D animation that people and AI models can both control. Artists can draw, rig and animate a character in one place, without moving between separate apps.
 
**App idea:** Draw with rich brushes, then bring the drawings to life with frames, layers, sound and bones. Everything you can do by hand, an AI can do through MCP.
 
**Audience (assumed):** artists, students and content creators who make illustrations and short 2D animations.
 
## Goals
 
- A new user can create a project, draw, animate and export a video without leaving the app.
- Drawing stays smooth, targeting 60 frames per second on an ordinary laptop.
- Strokes are saved as editable vector data.
- A saved `.rgm` file reopens looking exactly the same.
- Every editing action available to the user is also available to AI.
 
## Out of scope (v1)
 
These wait for v2 or later:
 
- Tablet, phone and web versions
- User accounts, cloud sync and working together online
- An AI model built into the app (AI connects from outside through MCP)
- Reusable symbols and lip sync
- Shape tweening and motion paths
- 3D
- Gradient mesh, image tracing and advanced typography
 
## Features
 
### Feature 1: New and recent projects
 
- **What it does:** starts or reopens a project.
- **What the user does:** enters a name, picks fps (8, 12, 15, 24, 25, 30, 60 or custom), a ratio or custom size in px, and a background. Or opens a recent or `.rgm` file.
- **What happens next:** the canvas opens with one drawing layer and one frame. Presets are 1:1 (2048×2048), 9:16 (1080×1920), 16:9 (1920×1080), 4:5 (1080×1350), 4:3 (2048×1536) and A4 (2480×3508).
- **Edge cases:** an empty name becomes “Untitled”. Sizes are limited to 64–8192 px and fps to 1–60. A missing recent file shows a message and can be removed from the list.
 
### Feature 2: Brushes
 
- **What it does:** draws vector strokes with these brushes:
  - **Watercolor:** stain 1, square, splatter, dry, round, water blending 1 and 2, default smudge
  - **Oil:** blending 1 and 2, rough on dry, flat tip, clear, watery oil 1, smooth round tip
  - **Calligraphy:** brush pen 1 and 2, smooth, round tip, dry, large
  - **Pencils:** mechanical, colored 1 and 2, H, 4B and 8B mechanical, flat tip stick
  - **Airbrushes:** clouds, cloud 1, soft, spray, solid, shadow
  - **Markers:** marking, flat tip, permanent, pigment, brush tip
  - **Crayons and pastels:** chalk, crayon, dry oil, hard, soft, wax
  - **Pens:** oblique, horizontal flat and vertical flat nib fountain, fine nib, gel, ballpoint, dip 1 and 2
  - **Patterns:** smoke 1 and 2, stipple 1 and 2, bokeh, bubbles 1 and 2, smiley face, heart, grass, maple leaf 1 and 2, ginkgo, flower 1 and 2, suns, starlight, sparkles 2, dotted line, halftone
- **What the user does:** picks a brush from a list with preview strokes, then draws with mouse, finger or stylus.
- **What happens next:** the stroke appears at once and is saved with its points, pressure, tilt, brush and color.
- **Edge cases:** without pressure support, speed or a fixed width is used. Drawing on a hidden or locked layer is blocked with a message. Very long strokes must not freeze the app.
 
### Feature 3: Size, opacity and eraser
 
- **What it does:** controls brush and eraser size and opacity separately.
- **What the user does:** moves a slider, types a number or uses a shortcut. Chooses partial or whole-stroke erasing.
- **What happens next:** the cursor shows the new size. Lower eraser opacity fades paint instead of removing it.
- **Edge cases:** size stays within 1–1000 px and opacity within 1–100%. Erasing changes only the active layer. Undo restores erased strokes.
 
### Feature 4: Color picker
 
- **What it does:** selects colors in HEX, RGB, HSB or HSL.
- **What the user does:** uses the wheel, types a value, uses the eyedropper or picks a saved or recent color.
- **What happens next:** all formats update together and the next stroke uses the color.
- **Edge cases:** invalid values are rejected and the last color stays. The eyedropper on a transparent area changes nothing.
 
### Feature 5: Fill and smudge
 
- **What it does:** fills enclosed areas and smudges or blends paint.
- **What the user does:** taps an area to fill, or drags across paint to smudge.
- **What happens next:** the result is saved as an editable action, replayed in order.
- **Edge cases:** small gaps are closed up to an adjustable limit. An open area fills the canvas only after confirmation. Smudging an empty area does nothing.
 
### Feature 6: Selection, transform and canvas view
 
- **What it does:** selects parts of a drawing and changes them.
- **What the user does:** selects with lasso, freehand, rectangle or ellipse, then moves, scales, rotates, flips, copies, pastes or deletes. Zooms, pans, rotates the view, undoes and redoes.
- **What happens next:** selected strokes change and stay vector.
- **Edge cases:** a partly selected stroke is split at the selection edge. An empty selection does nothing. Undo history holds at least 100 steps.
 
### Feature 7: Layers
 
- **What it does:** keeps drawings, images, videos and audio separate. Camera moves have their own track.
- **What the user does:** adds, deletes, duplicates, renames, reorders, merges, groups, hides, locks or clips layers, and sets opacity and blend mode.
- **What happens next:** the canvas and timeline update together.
- **Edge cases:** the last drawing layer cannot be deleted. Merging media into a drawing layer is blocked. Locked layers cannot be changed.
 
### Feature 8: Import images, video and audio
 
- **What it does:** brings PNG, JPG, WebP, SVG, MP4, WebM, MOV, MP3, WAV and M4A into a project.
- **What the user does:** imports or drags in a file, then moves, resizes or trims it. Draws over video on a layer above.
- **What happens next:** each file gets its own layer and track, and a copy is stored in the project.
- **Edge cases:** unsupported or damaged files show a clear error. Large files show progress and a size warning. A video’s frame rate is matched to the project without changing its speed.
 
### Feature 9: Timeline and frames
 
- **What it does:** controls what shows and when.
- **What the user does:** adds, copies, deletes and holds frames. Drags a layer’s ends to set start and duration, or types frames or seconds. Uses onion skin, loop and play. Trims, splits, moves and fades audio.
- **What happens next:** playback shows the layers and sound in sync.
- **Edge cases:** duration is at least one frame. Changing fps keeps timing in seconds, after a warning. Slow playback drops picture frames but keeps audio in time.
 
### Feature 10: Keyframes and camera
 
- **What it does:** animates position, scale, rotation, opacity and the camera.
- **What the user does:** sets keyframes and chooses an easing curve.
- **What happens next:** the app calculates the frames between them.
- **Edge cases:** one keyframe holds its value. Two keyframes on the same frame replace each other. Deleting a layer removes its keyframes and can be undone.
 
### Feature 11: Bones
 
- **What it does:** moves a drawn character with a skeleton.
- **What the user does:** draws joints, checks or paints bone weights, poses and sets keyframes.
- **What happens next:** strokes bend with the bones, and poses animate on the timeline.
- **Edge cases:** strokes without weights stay still. Loops in the bone chain are blocked. Editing a rigged drawing gives new strokes weights automatically. Imported images and video cannot be rigged in v1.
 
### Feature 12: Save and open .rgm
 
- **What it does:** stores the whole project in one file.
- **What the user does:** saves, or double-clicks a `.rgm` file.
- **What happens next:** layers, strokes, media, audio, bones and timeline are restored. The app also autosaves.
- **Edge cases:** a failed save keeps the previous file. A damaged or newer-version file is rejected with a message. After a crash, the app offers the autosave. The file is not private unless encryption is added.
 
### Feature 13: Export
 
- **What it does:** exports MP4 with sound, GIF, PNG sequence, single image or SVG.
- **What the user does:** picks format, size and frame range.
- **What happens next:** a progress bar runs, then the file is saved.
- **Edge cases:** GIF has no sound. SVG embeds textured and wet brushwork as images. Cancel or low disk space leaves no half-written file.
 
### Feature 14: AI control through MCP
 
- **What it does:** lets an AI model create, draw, edit and animate in Rangmanch.
- **What the user does:** turns on the MCP server, approves a connection and gives the AI a request.
- **What happens next:** the AI uses the same commands as the buttons. It draws on its own layer by default, with human-like strokes, while the user watches. It can request a canvas image to check its work.
- **Edge cases:** the user can pause, stop or undo at any time. Invalid commands return an error and change nothing. Unapproved and remote connections are refused. Overwriting a file needs confirmation.
 
### Feature 15: Selection and node tools
 
- **What it does:** edits drawings as paths, in the way Inkscape and Illustrator do.
- **What the user does:** uses the arrow (V) to click or marquee-select objects (`Shift`/`Ctrl` to add/remove, `Ctrl+A` select all, `Esc` clear). Each ungrouped object shows its own selection box (grouped objects share one box); dragging any selected object moves all of them together, and scaling/rotating transforms each object around its own center or rotation cross. Clicking a selected object again toggles rotate mode with a rotating selection box, angled cursors, and a movable rotation-center cross (snaps to center/corners/nodes, `Shift+click` resets to center, `Ctrl` rotates in 15° steps, moves with object & persists in `.rgm`). Scaling a rotated object follows the box's own sides without skewing, and "Reset box angle" straightens the box without moving the shape. Also supports nudge (`Arrow` 1 px, `Shift+Arrow` 10 px), duplicate (`Ctrl+D`), copy/cut/paste, group (`Ctrl+G`), ungroup (`Ctrl+Shift+G`), flip, reorder (`Ctrl+]`, `Ctrl+[`, `Ctrl+Shift+]`, `Ctrl+Shift+[`), lock, hide, and delete (`Delete`). Uses the node tool (A) to select/marquee-select multiple nodes (`Ctrl+A` all nodes) and move them together, drag handles, bend any segment directly (straight segments become curves), highlight segments on hover, double-click a line or select neighboring nodes and click **Add node** to insert midpoints, switch corner/smooth, break/join/merge, or right-click any node/segment/object/empty space for a context menu. Full keyboard shortcuts (including `Ctrl++`/`-`/`0`, `Space+drag` pan, `Ctrl+N/O/S/Shift+S/E`, `Enter` play/pause or pen finish, `,`/`.`) are customizable in Settings with duplicate warnings.
- **What happens next:** the path redraws with the same brush style, thickness and color.
- **Edge cases:** a path keeps at least two nodes, otherwise it is removed. **Add node** is disabled with an explanation when selected nodes are not neighbors. Every change goes through `CommandProcessor` with full Undo/Redo and MCP tool support. Lasso and freehand selection keep their current behaviour.
 
### Feature 16: Pen, path brush and shapes
 
- **What it does:** creates editable paths.
- **What the user does:** with the pen (P), clicks for corners or drags for curves while a live preview line follows the mouse. Nodes snap within ~8 screen pixels and light up. Clicking the first node closes the shape with one node there; Backspace removes the last node; Enter or right-click finishes; Esc cancels. Starting on an end node continues the line, starting on a middle node branches, and starting on a line segment inserts a node there. With the brush (B), draws freehand like Inkscape's pencil and sets smoothing. Draws rectangles, ellipses and polygons.
- **What happens next:** each result has nodes and handles. The right panel applies any brush style, thickness, opacity, color, fill, tapered ends and width at chosen points, and the style follows the path.
- **Edge cases:** more smoothing means fewer nodes. Pressure is kept as a width profile. Smudge and water blending stay freehand effects without node editing. Heavy textures may preview simply while dragging.
 
### Feature 17: Shape builder
 
- **What it does:** works with areas enclosed by paths.
- **What the user does:** hovers to highlight an area, clicks to fill it, drags across areas to merge them, or Alt-clicks to delete one.
- **What happens next:** the result is a new editable path.
- **Live paint bucket (K):** colors enclosed areas without cutting the paths. The color follows when nodes move and the area stays closed.
- **Pathfinder panel:** unite, subtract, intersect, exclude and divide selected shapes with one click.
- **Shortcut:** shape builder is Shift+M.
- **Edge cases:** an open area is not highlighted. Small gaps follow the gap setting. Undo restores the original paths.
 
### Feature 18: Text
 
- **What it does:** adds editable text, including Nepali and Maithili in Devanagari.
- **What the user does:** uses the text tool (T), types, selects letters, and sets font, size, spacing, alignment and color. Can convert text to paths to edit nodes.
- **What happens next:** text is an object on a drawing layer and can be animated with its layer.
- **Edge cases:** converted text cannot be retyped except by undoing. A missing font shows a warning and a fallback. Empty text is removed.
 
All four features work through MCP. Bones can weight path nodes and handles.
 
## Decisions to confirm
 
The PRD assumes these answers. Change any that are wrong.
 
- [ ] The audience is artists, students and content creators.
- [ ] Symbols, lip sync, shape tweening and motion paths can wait for v2. Text is in v1.
- [ ] Windows, macOS and Linux all ship in v1.
- [ ] `.rgm` files are not encrypted.
 