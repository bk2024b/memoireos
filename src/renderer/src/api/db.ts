import type {
  FileResult,
  MediaData,
  MediaInfo,
  NewProjectInput,
  OpenEdition,
  ProjectSummary,
  SaveResult
} from '@shared/ipc'

const ipc = window.electron.ipcRenderer

/** Accès à la base locale (processus principal). */
export const db = {
  listProjects: (): Promise<ProjectSummary[]> => ipc.invoke('projects:list'),
  createProject: (input: NewProjectInput): Promise<ProjectSummary> =>
    ipc.invoke('projects:create', input),
  deleteProject: (id: string): Promise<void> => ipc.invoke('projects:delete', id),
  openEdition: (id: string): Promise<OpenEdition | null> => ipc.invoke('edition:open', id),
  saveDocument: (editionId: string, content: string): Promise<SaveResult> =>
    ipc.invoke('document:save', editionId, content),
  addMedia: (bytes: Uint8Array, mime: string, width: number, height: number): Promise<MediaInfo> =>
    ipc.invoke('media:add', bytes, mime, width, height),
  getMedia: (id: string): Promise<MediaData | null> => ipc.invoke('media:get', id),
  /** Enregistrement bloquant, pour la fermeture de la fenêtre. */
  saveDocumentSync: (editionId: string, content: string): boolean =>
    ipc.sendSync('document:save-sync', editionId, content) === true,
  exportProject: (id: string, suggestedName: string): Promise<FileResult> =>
    ipc.invoke('project:export', id, suggestedName),
  importProject: (): Promise<FileResult> => ipc.invoke('project:import')
}
