import { app, safeStorage } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { AsyncStorage } from './authService'

/**
 * Stockage de la session de connexion, chiffré avec le coffre du système (Windows : DPAPI).
 * Si le chiffrement n'est pas disponible, rien n'est écrit sur le disque (la session reste en mémoire).
 */
export function createSecureStorage(): AsyncStorage {
  const file = join(app.getPath('userData'), 'auth-session.bin')
  let cache: Record<string, string> | null = null

  async function load(): Promise<Record<string, string>> {
    if (cache) return cache
    try {
      cache = JSON.parse(safeStorage.decryptString(await fs.readFile(file))) as Record<
        string,
        string
      >
    } catch {
      cache = {}
    }
    return cache
  }

  async function persist(): Promise<void> {
    if (!safeStorage.isEncryptionAvailable()) return
    const tmp = `${file}.tmp`
    await fs.writeFile(tmp, safeStorage.encryptString(JSON.stringify(cache ?? {})))
    await fs.rename(tmp, file)
  }

  return {
    getItem: async (key) => (await load())[key] ?? null,
    setItem: async (key, value) => {
      ;(await load())[key] = value
      await persist()
    },
    removeItem: async (key) => {
      delete (await load())[key]
      await persist()
    }
  }
}
