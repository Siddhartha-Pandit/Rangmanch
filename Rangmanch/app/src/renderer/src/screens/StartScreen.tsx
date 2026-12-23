import { AlertCircle, FolderOpen, Moon, Plus, Settings, Sun, Trash2 } from 'lucide-react'
import { useState, type JSX } from 'react'
import { RecoveryDialog } from '../components/RecoveryDialog'
import { SettingsDialog } from '../components/SettingsDialog'
import { Button, Card, ToolButton } from '../components/ui'
import { useProjectStore } from '../store/projectStore'
import type { ThemeMode } from '../theme/tokens'
import { NewProjectDialog } from './NewProjectDialog'
import './StartScreen.css'

export interface StartScreenProps {
  theme: ThemeMode
  onToggleTheme: () => void
}

export function StartScreen({ theme, onToggleTheme }: StartScreenProps): JSX.Element {
  const [newDialogOpen, setNewDialogOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const recentProjects = useProjectStore((s) => s.recentProjects)
  const statusError = useProjectStore((s) => s.statusError)
  const pendingRecovery = useProjectStore((s) => s.pendingRecovery)
  const openProjectDialog = useProjectStore((s) => s.openProjectDialog)
  const openProjectPath = useProjectStore((s) => s.openProjectPath)
  const removeRecentProject = useProjectStore((s) => s.removeRecentProject)
  const restoreAutosave = useProjectStore((s) => s.restoreAutosave)
  const discardAutosave = useProjectStore((s) => s.discardAutosave)

  return (
    <div className="rm-start-screen" data-testid="start-screen">
      <header className="rm-start-header">
        <div>
          <h1 className="rm-start-title">Rangmanch</h1>
          <p className="rm-start-subtitle">Vector drawing, painting, and 2D animation studio</p>
        </div>
        <div className="rm-start-actions">
          <ToolButton
            label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            data-testid="theme-toggle"
            icon={theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
            onClick={onToggleTheme}
          />
          <Button variant="secondary" data-testid="settings-btn" onClick={() => setSettingsOpen(true)}>
            <Settings size={20} />
            Settings
          </Button>
        </div>
      </header>

      <div className="rm-start-actions">
        <Button
          variant="primary"
          data-testid="new-project-btn"
          onClick={() => setNewDialogOpen(true)}
        >
          <Plus size={20} />
          New project
        </Button>
        <Button
          variant="secondary"
          data-testid="open-project-btn"
          onClick={() => void openProjectDialog()}
        >
          <FolderOpen size={20} />
          Open
        </Button>
      </div>

      {statusError ? (
        <div className="rm-field-error" role="alert">
          <AlertCircle size={16} />
          {statusError}
        </div>
      ) : null}

      <section className="rm-recent-section" aria-label="Recent projects">
        <h2 className="rm-section-title">Recent projects</h2>
        {recentProjects.length === 0 ? (
          <div className="rm-recent-empty" data-testid="recent-empty">
            <p className="rm-start-subtitle">No projects yet</p>
            <div className="rm-start-actions">
              <Button variant="primary" onClick={() => setNewDialogOpen(true)}>
                <Plus size={20} />
                New project
              </Button>
              <Button variant="secondary" onClick={() => void openProjectDialog()}>
                <FolderOpen size={20} />
                Open
              </Button>
            </div>
          </div>
        ) : (
          <div className="rm-recent-grid">
            {recentProjects.map((item) => (
              <Card
                key={item.path}
                onClick={() => {
                  if (!item.missing) {
                    void openProjectPath(item.path)
                  }
                }}
              >
                <strong>{item.name}</strong>
                <span className="rm-preset-dims rm-tabular">
                  {item.width} × {item.height} ·{' '}
                  {item.missing ? 'File not found' : new Date(item.lastOpened).toLocaleDateString()}
                </span>
                {item.missing ? (
                  <Button
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      void removeRecentProject(item.path)
                    }}
                  >
                    <Trash2 size={16} />
                    Remove from list
                  </Button>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </section>

      <NewProjectDialog open={newDialogOpen} onClose={() => setNewDialogOpen(false)} />
      <SettingsDialog
        open={settingsOpen}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onClose={() => setSettingsOpen(false)}
      />
      <RecoveryDialog
        autosave={pendingRecovery}
        onRestore={(id) => void restoreAutosave(id)}
        onDiscard={(id) => void discardAutosave(id)}
      />
    </div>
  )
}
