# UI-UX Design Brief: Rangmanch
 
Dec 23, 2026 · @sid
 
The artwork is the focus: quiet panels, one crimson accent and tools that stay in predictable places.
 
## Style
 
- **Mood:** clean and minimal, with a little playfulness in empty states. Theatre is the theme: the canvas is the stage.
- **Reference apps:** PENUP for relaxed, detailed drawing and FlipaClip for a simple timeline. Borrow the ideas, not their look, icons or artwork.
- **Shape and spacing:** 8 px grid, 8 px corner radius, thin borders, almost no shadows.
- **Icons:** [Lucide](https://lucide.dev), 20 px, with custom icons only for brushes and bones.
 
## Color palette
 
The app follows the system theme at first, and the user can switch.
 
| Role | Light | Dark |
| --- | --- | --- |
| Primary (crimson) | #B4233C | #F0647A |
| Secondary (blue) | #1F4E9A | #7FA8EE |
| Background | #F6F5F3 | #17171A |
| Panel surface | #FFFFFF | #222227 |
| Area around canvas | #E4E2DE | #101012 |
| Border | #DAD7D2 | #3A3A42 |
| Text | #1E1E22 | #F2F1EF |
| Muted text | #5F5F68 | #ABA9B2 |
| Error | #B3261E | #FF8A80 |
| Success | #1E7A46 | #6FD39A |
| Text on primary | #FFFFFF | #17171A |
 
- Primary marks the main action and the selected tool. Secondary marks keyframes, bones and links.
- Errors always have an icon and words, since error red is close to crimson.
- The listed text colors pass a 4.5:1 contrast check on both background and panels.
 
## Typography
 
Both fonts are free to bundle, so they work offline.
 
- **Heading:** [Mukta](https://fonts.google.com/specimen/Mukta) SemiBold, which also covers Devanagari for रङ्गमञ्च. Screen title 24 px, dialog title 18 px, panel title 14 px.
- **Body:** [Inter](https://fonts.google.com/specimen/Inter) Regular, 13 px in panels and 14 px in dialogs. Labels are never below 12 px.
- **Numbers:** Inter with tabular figures for time, frame and size boxes.
- **Nepali body text:** falls back to Mukta.
 
## Components
 
- **Buttons:** 36 px high. Primary is filled crimson, secondary has a border, and tool buttons are 40×40 px icons with tooltips and shortcuts.
- **Inputs:** 32 px high with a label. Sliders always have a number box. Invalid values get a red border and a short reason.
- **Cards:** used for recent projects and brushes. A thumbnail, a name and one line of detail; the selected card has a 2 px crimson border.
- **Modals:** 480 px wide, dimmed backdrop, main action bottom right. Esc closes, except while saving.
- **Navigation:** no menus of pages. A Studio top bar, a left tool rail, right panels and a bottom timeline; panels collapse.
- **States:** every control has hover, pressed, disabled and a visible 2 px keyboard focus ring.
 
## Vector editing
 
- **Tool rail:** selection, node, pen, brush, shapes, shape builder, text, then the other tools. Group related tools in flyouts so the rail fits at 1280×720.
- **Options strip:** shows only the settings of the active tool, such as smoothing or node actions.
- **Right column:** Appearance (brush style, thickness, opacity, color, fill, ends) above Layers. Text settings appear when text is selected. Pathfinder buttons appear when two or more shapes are selected. Live paint sits in the shape builder flyout.
- **Nodes:** 8 px markers, square for corner and round for smooth; handles are thin lines with round ends, in Secondary blue. Selected nodes are filled. Each has a larger click area.
 
## Screens
 
The smallest supported window is 1280×720.
 
### Start
 
- **Layout, top to bottom:** app name and Settings; New project and Open buttons; grid of recent projects.
- **Key elements:** project cards with thumbnail, name, size and last edit; empty state.
 
### New project dialog
 
- **Layout, top to bottom:** name; size preset tiles; width, height and aspect lock; fps; background; Cancel and Create.
- **Key elements:** preset tiles drawn in their true shape.
 
### Studio
 
- **Layout, top to bottom:** top bar (48 px); middle row of tool rail (56 px), canvas and right column (280 px); timeline (220 px, resizable).
- **Key elements:** size and opacity sliders in a strip above the canvas; color swatch at the bottom of the tool rail; Layers in the right column.
 
### Brush library panel
 
- **Layout, top to bottom:** search; group tabs; brush list.
- **Key elements:** name and preview stroke for each brush.
 
### Color picker panel
 
- **Layout, top to bottom:** color square and hue slider; HEX, RGB, HSB and HSL boxes; eyedropper; recent and saved swatches.
- **Key elements:** old and new color side by side.
 
### Layers panel
 
- **Layout, top to bottom:** blend mode and opacity; layer list; Add, Import, Group, Duplicate, Delete.
- **Key elements:** thumbnail, type icon, name, hide and lock.
 
### Timeline
 
- **Layout, top to bottom:** playback and frame buttons; time ruler; one track per layer, then camera.
- **Key elements:** crimson playhead, blue keyframe diamonds, audio waveforms, onion skin toggle.
 
### Manch (rig mode)
 
- **Layout, top to bottom:** top bar with mode label and Done; rig tools on the left, canvas in the middle, bone tree on the right; timeline.
- **Key elements:** blue bones, round joints, weight colors.
 
### Export dialog
 
- **Layout, top to bottom:** format; size; frame range; estimate; progress; Cancel and Export.
 
### Settings dialog
 
- **Layout, top to bottom:** theme; shortcuts; AI connection switch, address, token and New token.
 
### AI activity panel
 
- **Layout, top to bottom:** connection status; current action; Pause, Stop, Undo AI actions; action log; Disconnect.
- **Key elements:** a visible “AI is drawing” badge on the canvas. The connection request is a modal with Allow and Deny.
 
### Recovery dialog
 
- **Layout, top to bottom:** message; saved and autosave times; Discard and Restore.
 