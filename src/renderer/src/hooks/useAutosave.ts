import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../api/db'

export type SaveState =
  { kind: 'saved'; at: Date | null } | { kind: 'dirty' } | { kind: 'saving' } | { kind: 'error' }

const DEBOUNCE_MS = 600 // enregistre 0,6 s après la dernière frappe
const MAX_WAIT_MS = 2000 // et au plus tard 2 s après la première modification non enregistrée
const RETRY_MS = 3000

/**
 * Sauvegarde automatique d'un document. `getContent` renvoie le JSON actuel (calculé seulement au moment d'enregistrer).
 * En cas d'échec, la modification reste en attente et l'enregistrement est retenté ; à la fermeture de la fenêtre,
 * un enregistrement synchrone est tenté.
 */
export function useAutosave(
  editionId: string,
  getContent: () => string | null
): { state: SaveState; markDirty: () => void; flush: () => Promise<boolean> } {
  const [state, setState] = useState<SaveState>({ kind: 'saved', at: null })
  const dirty = useRef(false)
  const debounce = useRef<number | undefined>(undefined)
  const maxWait = useRef<number | undefined>(undefined)
  const retry = useRef<number | undefined>(undefined)
  const running = useRef<Promise<boolean> | null>(null)
  const getRef = useRef(getContent)
  const flushRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true))
  useEffect(() => {
    getRef.current = getContent
  })

  const clearTimers = useCallback((): void => {
    window.clearTimeout(debounce.current)
    window.clearTimeout(maxWait.current)
    window.clearTimeout(retry.current)
    maxWait.current = undefined
  }, [])

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimers()
    if (running.current) await running.current
    if (!dirty.current) return true
    const content = getRef.current()
    if (content === null) return true
    dirty.current = false
    setState({ kind: 'saving' })
    const job = db
      .saveDocument(editionId, content)
      .then((r) => {
        setState(dirty.current ? { kind: 'dirty' } : { kind: 'saved', at: new Date(r.savedAt) })
        return true
      })
      .catch(() => {
        dirty.current = true
        setState({ kind: 'error' })
        retry.current = window.setTimeout(() => void flushRef.current(), RETRY_MS)
        return false
      })
      .finally(() => {
        running.current = null
      })
    running.current = job
    return job
  }, [editionId, clearTimers])

  useEffect(() => {
    flushRef.current = flush
  }, [flush])

  const markDirty = useCallback((): void => {
    dirty.current = true
    setState((s) => (s.kind === 'dirty' ? s : { kind: 'dirty' }))
    window.clearTimeout(debounce.current)
    debounce.current = window.setTimeout(() => void flushRef.current(), DEBOUNCE_MS)
    if (maxWait.current === undefined) {
      maxWait.current = window.setTimeout(() => void flushRef.current(), MAX_WAIT_MS)
    }
  }, [])

  // Dernier recours : fermeture de la fenêtre, ou fermeture de l'écran avec une modification en attente
  useEffect(() => {
    const saveNow = (): void => {
      if (!dirty.current) return
      const content = getRef.current()
      if (content !== null && db.saveDocumentSync(editionId, content)) dirty.current = false
    }
    window.addEventListener('beforeunload', saveNow)
    return () => {
      window.removeEventListener('beforeunload', saveNow)
      saveNow()
      clearTimers()
    }
  }, [editionId, clearTimers])

  return { state, markDirty, flush }
}
