import { BrowserWindow, ipcMain } from 'electron'
import { AuthService } from './authService'
import { createSecureStorage } from './secureStorage'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Compte utilisateur : l'adresse et la clé PUBLIQUE du serveur sont lues dans le fichier .env au moment de la compilation. */
export function registerAuthHandlers(): void {
  const service = new AuthService({
    url: import.meta.env.MAIN_VITE_SUPABASE_URL as string | undefined,
    key: import.meta.env.MAIN_VITE_SUPABASE_ANON_KEY as string | undefined,
    storage: createSecureStorage(),
    onChange: (status) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send('auth:changed', status)
    }
  })
  ipcMain.handle('auth:status', () => service.status())
  ipcMain.handle('auth:sign-in', (_e, email: string, password: string) =>
    service.signIn(text(email), text(password))
  )
  ipcMain.handle('auth:sign-up', (_e, email: string, password: string) =>
    service.signUp(text(email), text(password))
  )
  ipcMain.handle('auth:sign-out', () => service.signOut())
}
