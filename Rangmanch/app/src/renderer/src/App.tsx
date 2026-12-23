import { useEffect, useState, type JSX } from 'react'
import { StartScreen } from './screens/StartScreen'
import { useProjectStore } from './store/projectStore'
import { StudioShell } from './studio/StudioShell'
import type { ThemeMode } from './theme/tokens'

function getInitialTheme(): ThemeMode {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

export function App(): JSX.Element {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)
  const screen = useProjectStore((s) => s.screen)
  const project = useProjectStore((s) => s.project)
  const activeLayerId = useProjectStore((s) => s.activeLayerId)
  const brushColor = useProjectStore((s) => s.brushColor)
  const dispatchCommand = useProjectStore((s) => s.dispatchCommand)
  const undo = useProjectStore((s) => s.undo)
  const redo = useProjectStore((s) => s.redo)
  const canUndo = useProjectStore((s) => s.canUndo())
  const canRedo = useProjectStore((s) => s.canRedo())
  const goHome = useProjectStore((s) => s.goHome)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const toggleTheme = (): void => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))

  if (screen === 'studio' && project && activeLayerId) {
    return (
      <StudioShell
        theme={theme}
        onToggleTheme={toggleTheme}
        onGoHome={goHome}
        project={project}
        activeLayerId={activeLayerId}
        brushColor={brushColor}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={() => undo()}
        onRedo={() => redo()}
        onCommitStroke={(celId, brushSize, brushOpacity, points) =>
          dispatchCommand({
            type: 'stroke.add',
            payload: {
              celId,
              brushId: 'pen-gel',
              color: brushColor,
              size: brushSize,
              opacity: brushOpacity / 100,
              points
            }
          })
        }
      />
    )
  }

  return <StartScreen theme={theme} onToggleTheme={toggleTheme} />
}
