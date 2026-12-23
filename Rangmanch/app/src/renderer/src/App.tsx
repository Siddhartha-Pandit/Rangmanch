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
  const goHome = useProjectStore((s) => s.goHome)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const toggleTheme = (): void => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))

  if (screen === 'studio' && project) {
    return (
      <StudioShell
        theme={theme}
        onToggleTheme={toggleTheme}
        onGoHome={goHome}
        projectName={project.name}
        projectWidth={project.width}
        projectHeight={project.height}
        projectFps={project.fps}
      />
    )
  }

  return <StartScreen theme={theme} onToggleTheme={toggleTheme} />
}
