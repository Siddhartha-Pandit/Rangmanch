export interface ShortcutBinding {
  id: string
  label: string
  category: 'Tools' | 'Edit' | 'Object' | 'View' | 'File' | 'Timeline'
  combo: string
}

export const DEFAULT_SHORTCUT_LIST: ShortcutBinding[] = [
  // Tools
  { id: 'tool.arrow', label: 'Select (Arrow)', category: 'Tools', combo: 'V' },
  { id: 'tool.node', label: 'Node tool', category: 'Tools', combo: 'A' },
  { id: 'tool.pen', label: 'Pen', category: 'Tools', combo: 'P' },
  { id: 'tool.brush', label: 'Brush', category: 'Tools', combo: 'B' },
  { id: 'tool.eraser', label: 'Eraser', category: 'Tools', combo: 'E' },
  { id: 'tool.text', label: 'Text', category: 'Tools', combo: 'T' },
  { id: 'tool.livePaint', label: 'Live paint bucket', category: 'Tools', combo: 'K' },
  { id: 'tool.shapeBuilder', label: 'Shape builder', category: 'Tools', combo: 'Shift+M' },
  { id: 'tool.rect', label: 'Rectangle', category: 'Tools', combo: 'R' },
  { id: 'tool.ellipse', label: 'Ellipse', category: 'Tools', combo: 'O' },
  { id: 'tool.polygon', label: 'Polygon', category: 'Tools', combo: 'Y' },
  { id: 'tool.smudge', label: 'Smudge', category: 'Tools', combo: 'S' },
  { id: 'tool.fill', label: 'Fill', category: 'Tools', combo: 'G' },
  { id: 'tool.selection', label: 'Lasso selection', category: 'Tools', combo: 'L' },
  { id: 'tool.eyedropper', label: 'Eyedropper', category: 'Tools', combo: 'I' },

  // Edit
  { id: 'edit.undo', label: 'Undo', category: 'Edit', combo: 'Ctrl+Z' },
  { id: 'edit.redo', label: 'Redo', category: 'Edit', combo: 'Ctrl+Shift+Z' },
  { id: 'edit.cut', label: 'Cut', category: 'Edit', combo: 'Ctrl+X' },
  { id: 'edit.copy', label: 'Copy', category: 'Edit', combo: 'Ctrl+C' },
  { id: 'edit.paste', label: 'Paste', category: 'Edit', combo: 'Ctrl+V' },
  { id: 'edit.duplicate', label: 'Duplicate', category: 'Edit', combo: 'Ctrl+D' },
  { id: 'edit.delete', label: 'Delete', category: 'Edit', combo: 'Delete' },
  { id: 'edit.selectAll', label: 'Select all', category: 'Edit', combo: 'Ctrl+A' },
  { id: 'edit.deselect', label: 'Deselect', category: 'Edit', combo: 'Escape' },

  // Object
  { id: 'object.group', label: 'Group', category: 'Object', combo: 'Ctrl+G' },
  { id: 'object.ungroup', label: 'Ungroup', category: 'Object', combo: 'Ctrl+Shift+G' },
  { id: 'object.forward', label: 'Bring forward', category: 'Object', combo: 'Ctrl+]' },
  { id: 'object.backward', label: 'Send backward', category: 'Object', combo: 'Ctrl+[' },
  { id: 'object.front', label: 'Bring to front', category: 'Object', combo: 'Ctrl+Shift+]' },
  { id: 'object.back', label: 'Send to back', category: 'Object', combo: 'Ctrl+Shift+[' },

  // View
  { id: 'view.zoomIn', label: 'Zoom in', category: 'View', combo: 'Ctrl+=' },
  { id: 'view.zoomOut', label: 'Zoom out', category: 'View', combo: 'Ctrl+-' },
  { id: 'view.fit', label: 'Fit view', category: 'View', combo: 'Ctrl+0' },

  // File
  { id: 'file.new', label: 'New project', category: 'File', combo: 'Ctrl+N' },
  { id: 'file.open', label: 'Open project', category: 'File', combo: 'Ctrl+O' },
  { id: 'file.save', label: 'Save', category: 'File', combo: 'Ctrl+S' },
  { id: 'file.saveAs', label: 'Save as', category: 'File', combo: 'Ctrl+Shift+S' },
  { id: 'file.export', label: 'Export', category: 'File', combo: 'Ctrl+E' },

  // Timeline
  { id: 'timeline.playPause', label: 'Play / Pause', category: 'Timeline', combo: 'Enter' },
  { id: 'timeline.prevFrame', label: 'Previous frame', category: 'Timeline', combo: ',' },
  { id: 'timeline.nextFrame', label: 'Next frame', category: 'Timeline', combo: '.' }
]

export const DEFAULT_SHORTCUT_MAP: Record<string, string> = Object.fromEntries(
  DEFAULT_SHORTCUT_LIST.map((b) => [b.id, b.combo])
)

export function normalizeCombo(combo: string): string {
  const parts = combo
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
  const mods: string[] = []
  let key = ''
  for (const p of parts) {
    const low = p.toLowerCase()
    if (low === 'ctrl' || low === 'cmd' || low === 'meta' || low === 'mod') {
      if (!mods.includes('Ctrl')) mods.push('Ctrl')
    } else if (low === 'shift') {
      if (!mods.includes('Shift')) mods.push('Shift')
    } else if (low === 'alt' || low === 'option') {
      if (!mods.includes('Alt')) mods.push('Alt')
    } else {
      key = p.length === 1 ? p.toUpperCase() : p
    }
  }
  return [...mods, key].filter(Boolean).join('+')
}

export function formatShortcutForPlatform(combo: string, isMac = false): string {
  if (!isMac) return combo
  return combo.replace(/Ctrl\+/g, 'Cmd+')
}

export function findDuplicateShortcuts(map: Record<string, string>): Record<string, string[]> {
  const byCombo = new Map<string, string[]>()
  for (const [id, raw] of Object.entries(map)) {
    const norm = normalizeCombo(raw)
    if (!norm) continue
    const arr = byCombo.get(norm) ?? []
    arr.push(id)
    byCombo.set(norm, arr)
  }
  const dups: Record<string, string[]> = {}
  for (const [norm, ids] of byCombo.entries()) {
    if (ids.length > 1) dups[norm] = ids
  }
  return dups
}

export function matchesShortcutEvent(
  e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean },
  combo: string
): boolean {
  const norm = normalizeCombo(combo)
  if (!norm) return false
  const parts = norm.split('+')
  const needCtrl = parts.includes('Ctrl')
  const needShift = parts.includes('Shift')
  const needAlt = parts.includes('Alt')
  const targetKey = parts[parts.length - 1] ?? ''

  const hasCtrl = e.ctrlKey || e.metaKey
  if (hasCtrl !== needCtrl) return false
  if (e.altKey !== needAlt) return false
  if (e.shiftKey !== needShift && !(targetKey === '=' && e.key === '+' && needCtrl)) {
    return false
  }

  const evKey = e.key === '+' && targetKey === '=' ? '=' : e.key
  if (targetKey.length === 1) {
    return evKey.toUpperCase() === targetKey.toUpperCase()
  }
  return evKey.toLowerCase() === targetKey.toLowerCase()
}
