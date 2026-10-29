import { app, dialog, ipcMain } from 'electron'
import { mkdirSync, promises as fs } from 'fs'
import { join } from 'path'
import { openDatabase } from './database'
import { Repository } from './repository'
import type { FileResult, NewProjectInput } from '../../shared/ipc'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Ouvre la base locale (dossier de données de l'application) et branche les échanges avec l'interface. */
export function registerDbHandlers(): () => void {
  const dir = app.getPath('userData')
  mkdirSync(dir, { recursive: true })
  const db = openDatabase(join(dir, 'memoireos.sqlite'))
  const repo = new Repository(db)

  ipcMain.handle('projects:list', () => repo.listProjects())
  ipcMain.handle('projects:create', (_e, input: NewProjectInput) =>
    repo.createProject({
      title: text(input?.title),
      students: Array.isArray(input?.students) ? input.students.map(text) : [],
      institution: text(input?.institution),
      supervisor: text(input?.supervisor),
      deadline: text(input?.deadline)
    })
  )
  ipcMain.handle('projects:delete', (_e, id: string) => repo.deleteProject(text(id)))
  ipcMain.handle('edition:open', (_e, id: string) => repo.openEdition(text(id)))
  ipcMain.handle('document:save', (_e, id: string, content: string) =>
    repo.saveDocument(text(id), text(content))
  )
  ipcMain.handle(
    'media:add',
    (_e, bytes: Uint8Array, mime: string, width: number, height: number) =>
      repo.addMedia(new Uint8Array(bytes), text(mime), Number(width), Number(height))
  )
  ipcMain.handle('media:get', (_e, id: string) => repo.getMedia(text(id)))
  // Version synchrone : appelée à la fermeture de la fenêtre, quand on ne peut plus attendre de réponse
  ipcMain.on('document:save-sync', (event, id: string, content: string) => {
    try {
      repo.saveDocument(text(id), text(content))
      event.returnValue = true
    } catch {
      event.returnValue = false
    }
  })

  ipcMain.handle(
    'project:export',
    async (_e, id: string, suggestedName: string): Promise<FileResult> => {
      try {
        const backup = repo.exportProject(text(id))
        const safe =
          text(suggestedName)
            .replace(/[\\/:*?"<>|]+/g, '_')
            .trim() || 'memoire'
        const { canceled, filePath } = await dialog.showSaveDialog({
          defaultPath: `${safe}.memoire`,
          filters: [{ name: 'Copie de secours MémoireOS', extensions: ['memoire'] }]
        })
        if (canceled || !filePath) return { canceled: true }
        await fs.writeFile(filePath, JSON.stringify(backup), 'utf8')
        return { canceled: false, path: filePath }
      } catch (e) {
        return { canceled: false, error: messageOf(e) }
      }
    }
  )

  ipcMain.handle('project:import', async (): Promise<FileResult> => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Copie de secours MémoireOS', extensions: ['memoire'] }]
      })
      if (canceled || !filePaths[0]) return { canceled: true }
      const data = JSON.parse(await fs.readFile(filePaths[0], 'utf8')) as unknown
      return { canceled: false, path: filePaths[0], projectId: repo.importProject(data) }
    } catch (e) {
      return { canceled: false, error: messageOf(e) }
    }
  })

  return () => db.close()
}
