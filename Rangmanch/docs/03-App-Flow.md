# App Flow: Rangmanch
 
Dec 23, 2026 · @sid
 
Rangmanch opens straight to a Start screen and then the Studio, with no website landing page, sign up or login.
 
## Pages
 
| Page | Type | What is on it |
| --- | --- | --- |
| Start | Screen (replaces landing and dashboard) | New, Open, recent projects, Settings |
| New project | Dialog | Name, fps, size, background |
| Studio | Main screen | Top bar, tools, canvas, color and layers, timeline |
| Brush library | Panel | Brush groups with preview strokes |
| Color picker | Panel | Wheel, HEX, RGB, HSB, HSL, swatches |
| Layers | Panel | Layer list and layer settings |
| Timeline | Panel below canvas | Tracks, frames, keyframes, playback |
| Manch (rig mode) | Studio mode | Bones, weights, poses |
| Export | Dialog | Format, size, range |
| Settings | Dialog | Theme, shortcuts, AI connection |
| AI activity | Panel | Connection, current action, pause, stop, undo |
| Recovery | Dialog | Restore or discard an autosave |
 
**Sign up / Login:** none.
 
## User journey
 
### Make a first animation
 
1. User opens the app and lands on **Start**.
2. Clicks **New project**, enters name, fps and size, then clicks **Create**.
3. Lands in **Studio** with one drawing layer and one frame.
4. Picks a brush and color, sets size and opacity, and draws.
5. Clicks **Add frame**, turns on **Onion skin**, and draws the next pose.
6. Imports audio, then drags its ends on the timeline.
7. Clicks **Play** to check.
8. Clicks **Export**, picks MP4, and gets a video with sound.
 
### Rig and move a character
 
1. Draws the character, with body parts on separate layers.
2. Clicks **Manch**, then **Add bone**, and draws the joints.
3. Checks the weights and fixes them with **Paint weights**.
4. Poses the character at frame 1 and clicks **Add keyframe**.
5. Moves to a later frame, poses again, and adds another keyframe.
6. Clicks **Play** and sees the movement.
 
### Work with AI
 
1. Opens **Settings** and turns on **AI connection**.
2. Copies the address and token into the AI client.
3. Clicks **Allow** when the app asks about the connection.
4. Asks the AI to draw or animate something.
5. Watches it work on a new layer, and can **Pause**, **Stop** or **Undo**.
6. Edits the result by hand.
 
### Return to a project
 
1. Double-clicks a `.rgm` file, or picks it on **Start**.
2. If a newer autosave exists, chooses **Restore** or **Discard**.
3. Continues in **Studio**.
 
## Button and action map
 
### Start, New project and Recovery
 
| Page | Element | On click | Next page / result |
| --- | --- | --- | --- |
| Start | New project | Opens form | New project |
| Start | Open | File picker | Studio |
| Start | Recent project | Loads it | Studio |
| Start | Remove from recent | Removes the entry, keeps the file | Start |
| Start | Settings | Opens dialog | Settings |
| New project | Size preset | Fills width and height | Preview updates |
| New project | Aspect lock | Links width and height | Stays |
| New project | Create | Checks values | Studio |
| New project | Cancel | Closes | Start |
| Recovery | Restore | Loads autosave | Studio |
| Recovery | Discard | Deletes autosave after confirmation | Studio with saved file |
 
### Studio top bar
 
| Page | Element | On click | Next page / result |
| --- | --- | --- | --- |
| Studio | Home | Asks to save if changed | Start |
| Studio | Save / Save as | Writes `.rgm` | Saved message |
| Studio | Undo / Redo | Steps through history | Canvas updates |
| Studio | Zoom, Rotate view, Fit | Changes the view only | Canvas updates |
| Studio | Import | File picker | New media layer |
| Studio | Export | Opens dialog | Export |
| Studio | Manch | Switches mode | Manch |
| Studio | AI status | Opens panel | AI activity |
 
### Tools and color
 
| Page | Element | On click | Next page / result |
| --- | --- | --- | --- |
| Studio | Brush | Selects brush; second click opens list | Brush library |
| Brush library | A brush | Makes it active | Panel closes |
| Studio | Eraser | Selects eraser, partial or whole stroke | Eraser settings shown |
| Studio | Smudge | Selects smudge | Drag to blend |
| Studio | Fill | Selects fill | Click fills area |
| Studio | Selection (lasso, freehand, rectangle, ellipse) | Selects tool | Selection outline |
| Studio | Move, Scale, Rotate, Flip, Copy, Paste, Delete | Changes selection | Canvas updates |
| Studio | Size and opacity sliders | Sets value for active tool | Cursor updates |
| Studio | Color swatch | Opens panel | Color picker |
| Color picker | Wheel or value box | Sets color | All formats update |
| Color picker | Eyedropper | Picks from canvas | Color set |
| Color picker | Save swatch | Stores color | Swatch list |
 
### Vector tools
 
| Page | Element | On click | Next page / result |
| --- | --- | --- | --- |
| Studio | Selection arrow | Selects objects | Transform box |
| Studio | Node tool | Selects a path | Nodes and handles shown |
| Studio | Add node, Delete node, Delete segment | Edits selected nodes | Path redraws |
| Studio | Break, Join, Corner, Smooth | Edits selected nodes | Path redraws |
| Studio | Pen | Click or drag places nodes | New path |
| Studio | Brush | Draws freehand | Editable path |
| Studio | Smoothing | Sets node reduction | Applies to new paths |
| Studio | Rectangle, Ellipse, Polygon | Drag to draw | New shape |
| Studio | Shape builder | Click, drag or Alt-click an area | Fill, merge or delete |
| Studio | Live paint bucket | Click an enclosed area | Area colored, paths unchanged |
| Right panel | Unite, Subtract, Intersect, Exclude, Divide | Combines selected shapes | New paths |
| Studio | Text | Click and type | Text object |
| Studio | Convert to paths | Turns text into shapes | Node editing |
| Right panel | Brush style, thickness, color, fill, ends | Restyles selection | Canvas updates |
 
### Layers
 
| Page | Element | On click | Next page / result |
| --- | --- | --- | --- |
| Layers | Add / Import | New layer | Top of list |
| Layers | Duplicate, Merge, Group | Applies to selected layers | List updates |
| Layers | Delete | Removes layer, can undo | List updates |
| Layers | Name | Double-click edits | Renamed |
| Layers | Drag | Reorders | Canvas updates |
| Layers | Hide, Lock, Clip | Toggles | Icon changes |
| Layers | Opacity, Blend mode | Changes look | Canvas updates |
 
### Timeline
 
| Page | Element | On click | Next page / result |
| --- | --- | --- | --- |
| Timeline | Play / Pause, Loop | Controls playback | Canvas animates |
| Timeline | Frame | Goes to frame | Canvas shows it |
| Timeline | Add, Copy, Delete, Hold frame | Edits frames | Track updates |
| Timeline | Onion skin | Toggles | Nearby frames shown faintly |
| Timeline | Drag layer ends | Sets start and duration | Track updates |
| Timeline | Time box | Types frames or seconds | Track updates |
| Timeline | Add keyframe | Stores values | Keyframe marker |
| Timeline | Easing | Picks curve | Motion changes |
| Timeline | Trim, Split, Move, Volume, Fade | Edits audio or video | Track updates |
| Timeline | Record audio | Asks for microphone, records | New audio layer |
| Timeline | Camera | Selects camera track | Camera frame shown |
 
### Manch, Export, Settings and AI
 
| Page | Element | On click | Next page / result |
| --- | --- | --- | --- |
| Manch | Add bone | Draws joint | Bone tree updates |
| Manch | Auto weights | Links strokes to bones | Colors show weights |
| Manch | Paint weights | Adjusts influence | Deformation updates |
| Manch | Pose | Drags joint | Character bends |
| Manch | Delete bone | Removes bone and its weights | Can undo |
| Manch | Done | Leaves mode | Studio |
| Export | Format, Size, Range | Sets options | Estimate updates |
| Export | Export | Asks where to save | Progress bar |
| Export | Cancel | Stops and cleans up | Studio |
| Settings | Light / Dark | Changes theme | Applies at once |
| Settings | Shortcuts | Shows and edits keys | Saved |
| Settings | AI connection | Turns server on or off | Address and token shown |
| Settings | New token | Replaces token | Old clients disconnected |
| AI activity | Allow / Deny | Answers connection request | Connected or refused |
| AI activity | Pause / Resume, Stop | Controls AI work | Status updates |
| AI activity | Undo AI actions | Reverts AI changes | Canvas updates |
| AI activity | Disconnect | Ends connection | Status: off |
 
## Error and empty states
 
| Situation | What the user sees |
| --- | --- |
| Wrong password | Not used. A wrong AI token is refused and listed in AI activity |
| No recent projects | “No projects yet” with New project and Open |
| Empty canvas or timeline | A short hint to draw or add a frame |
| Network failure | The app works offline. A lost AI connection stops AI work and keeps what was drawn |
| Missing recent file | “File not found” with Remove from list |
| Damaged or newer `.rgm` | Explains why it cannot open; the file is not changed |
| Unsupported import | Names the file and the supported types |
| Save fails | Keeps the old file and offers Save as |
| Disk full during export | Stops, removes the partial file and says how to retry |
| Hidden or locked layer | “Unlock or show this layer to draw” |
| Microphone denied | Explains how to allow it in system settings |
| Invalid AI command | Error returned to the AI; nothing changes |
| App crashed | Recovery dialog at next start |
 