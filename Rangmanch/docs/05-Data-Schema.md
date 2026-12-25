# Data Schema: Rangmanch
 
Dec 23, 2026 · @sid
 
Rangmanch has no server or database, so its schema is the structure of the `.rgm` project file and a few local settings files.
 
## Package layout
 
A `.rgm` file is a zip package.
 
```text
mycharacter.rgm
  mimetype              application/x-rangmanch (first, uncompressed)
  manifest.json         version and file list
  project.json          settings, layers, timeline, camera
  cels/<id>.json        drawing actions in one cel
  cels/<id>.bin         stroke points
  rigs/<id>.json        bones
  rigs/<id>.bin         bone weights
  brushes/<id>.json     copies of the brushes used
  assets/<sha256>.<ext> imported images, video, audio
  preview.png           thumbnail
```
 
A **cel** is one drawing that stays on screen for one or more frames. IDs are UUIDs, time is counted in frames, and positions are in canvas pixels from the top left.
 
## Records and fields
 
### Relationships
 
- A **project** has many layers and assets, and one camera.
- A **drawing layer** has many cels and at most one rig.
- A **cel** has an ordered list of actions.
- A **media layer** points to one asset.
- A **rig** has bones in a tree, and weights that link stroke points to bones.
- **Keyframes** point to a layer, a bone or the camera.
 
### Manifest and project
 
| Record | Field | Type | Notes |
| --- | --- | --- | --- |
| Manifest | format | string | Always `rangmanch` |
| Manifest | version | integer | 2 adds paths and text |
| Manifest | appVersion | string | App that saved it |
| Manifest | files | list | Path, size, sha256 |
| Project | id, name | UUID, string |  |
| Project | width, height | integer | 64–8192 |
| Project | fps | integer | 1–60 |
| Project | background | string or null | Hex color; null is transparent |
| Project | durationFrames | integer | At least 1 |
| Project | layerOrder | list of IDs | Bottom to top |
| Project | createdAt, updatedAt | ISO date-time |  |
 
### Layers, cels and assets
 
| Record | Field | Type | Notes |
| --- | --- | --- | --- |
| Layer | id, name | UUID, string |  |
| Layer | type | enum | drawing, image, video, audio, group |
| Layer | parentId | UUID or null | Group it belongs to |
| Layer | visible, locked, clipped | boolean |  |
| Layer | opacity | number | 0–1 |
| Layer | blendMode | enum | normal, multiply, screen, overlay and others |
| Layer | startFrame, duration | integer | When and how long it shows |
| Layer | transform | object | x, y, scaleX, scaleY, rotation |
| Layer | assetId | string or null | Media layers only |
| Layer | rigId | UUID or null | Drawing layers only |
| Media settings | trimIn, trimOut, speed | numbers | Video and audio |
| Media settings | volume, fadeIn, fadeOut | numbers | Video and audio |
| Cel | id, layerId | UUID |  |
| Cel | startFrame, holdFrames | integer | Cels on a layer cannot overlap |
| Cel | actionIds | list of IDs | Replayed in order |
| Asset | id | string | sha256 of the file |
| Asset | kind, originalName | string |  |
| Asset | width, height, seconds | number | Where they apply |
 
### Drawing actions
 
| Record | Field | Type | Notes |
| --- | --- | --- | --- |
| Action | id | UUID |  |
| Action | type | enum | stroke, erase, smudge, fill |
| Action | brushId | string | Not used by fill |
| Action | color | string | `#RRGGBB` |
| Action | size, opacity | number | 1–1000 px, 0.01–1 |
| Action | seed | integer | Same texture on every replay |
| Action | transform | object | Moves it without changing points |
| Action | source | enum | user or ai |
| Action | pointOffset, pointCount | integer | Position in the `.bin` file |
| Fill | x, y, tolerance, gapSize | number | Starting point and limits |
| Point | x, y | float32 |  |
| Point | pressure, tiltX, tiltY, time | float32 | Time in milliseconds |
 
Speed is calculated from position and time. Whole-stroke erase removes the stroke; partial erase is saved as an `erase` action.
 
### Paths and text (file version 2)
 
| Record | Field | Type | Notes |
| --- | --- | --- | --- |
| Action | type | enum | adds `path` and `text` |
| Path | subpaths | list | Each has nodes and a `closed` flag |
| Path | stroke | object or null | brushId, color, size, opacity, seed, ends |
| Path | fill | string or null | `#RRGGBB` |
| Path | widthProfile | list | Position along path (0–1), width factor |
| Node | id, x, y | UUID, numbers | |
| Node | inX, inY, outX, outY | numbers | Handles, relative to the node |
| Node | kind | enum | corner, smooth |
| Region fill | id, pathIds, x, y, color | Live paint: the bounding paths, a point inside the area and its color; removed if the area no longer exists |
| Text | content, fontId, size | string, string, number | |
| Text | x, y, spacing, align, color | mixed | |
| Weight | actionId, nodeId | UUID | Used instead of pointIndex for paths; applies to the node and its handles |
 
Shapes and shape builder results are saved as paths. Version 1 files open unchanged: existing strokes stay as `stroke` actions, with an optional **Convert to path** command.
 
### Rigs and animation
 
| Record | Field | Type | Notes |
| --- | --- | --- | --- |
| Brush | id, name, group | string |  |
| Brush | tip, spacing, jitter, scatter, grain, wetness, mixing | mixed | Engine settings |
| Brush | pressureCurve | list | Effect on size and opacity |
| Rig | id, layerId | UUID |  |
| Bone | id, parentId, name | UUID, string | No loops |
| Bone | x, y, length, angle | number | Rest pose |
| Weight | actionId, pointIndex | UUID, integer |  |
| Weight | boneIds, values | lists | Up to 4; values add to 1 |
| Keyframe | targetType, targetId | enum, UUID | layer, bone, camera |
| Keyframe | property | enum | position, scale, rotation, opacity |
| Keyframe | frame, value | integer, number or pair | One per target, property and frame |
| Keyframe | easing | enum | linear, easeIn, easeOut, easeInOut, hold |
| Camera | x, y, zoom, rotation | number | Default view |
 
## Local app data
 
These stay in the app’s data folder and never travel inside a `.rgm` file.
 
| File | Contents |
| --- | --- |
| settings.json | Theme, shortcuts, last brush and eraser settings, AI connection on or off |
| recent.json | Project path, name, size, last opened, thumbnail |
| swatches.json | Saved and recent colors |
| autosave/ | Latest unsaved copy of each open project |
| secrets.bin | AI token, encrypted with Electron safeStorage |
| logs/ | Errors and AI action log, without the token |
 
## Rules
 
- **Validation:** every JSON file and command is checked with Zod before use. Missing references and out-of-range values are rejected.
- **Safe opening:** check `mimetype` and `format` first. Block paths that leave the package and files above the size limit.
- **Safe saving:** write a temporary file, verify it, then replace the old one.
- **Versions:** older files are upgraded step by step when opened. Newer files are refused.
- **Assets:** identical files are stored once, and unused ones are removed on save.
- **Undo:** history lives in memory and is not saved in the file.
 