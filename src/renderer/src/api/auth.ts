import type { AuthResult, AuthStatus } from '@shared/ipc'

const ipc = window.electron.ipcRenderer

export const auth = {
  status: (): Promise<AuthStatus> => ipc.invoke('auth:status'),
  signIn: (email: string, password: string): Promise<AuthResult> =>
    ipc.invoke('auth:sign-in', email, password),
  signUp: (email: string, password: string): Promise<AuthResult> =>
    ipc.invoke('auth:sign-up', email, password),
  signOut: (): Promise<void> => ipc.invoke('auth:sign-out'),
  /** Renvoie la fonction qui arrête l'écoute. */
  onChange: (callback: (status: AuthStatus) => void): (() => void) =>
    ipc.on('auth:changed', (_event, status: AuthStatus) => callback(status))
}
