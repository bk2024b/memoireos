import { useEffect, useRef, useState } from 'react'
import { CATALOG, resolveInput } from '@core/sources'
import {
  extractReferenceDraft,
  type DraftField,
  type RawPage,
  type ReferenceDraft
} from '@core/references'
import './SourcesLab.css'

interface NavState {
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  isPdf: boolean
}

interface DownloadEvent {
  url: string
  name: string
  state: 'started' | 'progress' | 'done' | 'failed'
  received?: number
  total?: number
  path?: string
  sha256?: string
  size?: number
}

interface Saved {
  id: number
  draft: ReferenceDraft
  /** Adresses dont le téléchargement correspond à cette fiche. */
  fileUrls: string[]
  file: { state: 'none' | 'downloading' | 'done' | 'failed'; path?: string; sha256?: string }
}

const EMPTY_NAV: NavState = {
  url: '',
  title: '',
  loading: false,
  canGoBack: false,
  canGoForward: false,
  isPdf: false
}
const ipc = window.electron.ipcRenderer
const noHash = (u: string): string => u.split('#')[0]

const BADGE: Record<string, [string, string]> = {
  detected: ['b-detected', 'Détecté'],
  inferred: ['b-inferred', 'À vérifier'],
  missing: ['b-missing', 'À compléter'],
  edited: ['b-edited', 'Saisi']
}

export default function SourcesLab(): React.JSX.Element {
  const holderRef = useRef<HTMLDivElement>(null)
  const [nav, setNav] = useState<NavState>(EMPTY_NAV)
  const [input, setInput] = useState('')
  const [siteId, setSiteId] = useState(CATALOG[0].id)
  const [folder, setFolder] = useState('')
  const [draft, setDraft] = useState<ReferenceDraft | null>(null)
  const [edited, setEdited] = useState<Set<string>>(new Set())
  const [alsoPdf, setAlsoPdf] = useState(true)
  const [saved, setSaved] = useState<Saved[]>([])
  const [downloads, setDownloads] = useState<DownloadEvent[]>([])
  const [message, setMessage] = useState('')
  const nextId = useRef(1)

  // Le navigateur est une vue native placée par-dessus la fenêtre : on lui donne la place de ce cadre
  useEffect(() => {
    const bounds = (): { x: number; y: number; width: number; height: number } => {
      const r = (holderRef.current as HTMLDivElement).getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    void ipc.invoke('browser:attach', bounds()).then((s: NavState) => {
      setNav(s)
      setInput(s.url)
    })
    void ipc.invoke('browser:get-folder').then((f: string) => setFolder(f))
    const update = (): void => ipc.send('browser:bounds', bounds())
    const observer = new ResizeObserver(update)
    observer.observe(holderRef.current as HTMLDivElement)
    window.addEventListener('resize', update)
    const offState = ipc.on('browser:state', (_e, s: NavState) => {
      setNav(s)
      if (s.url) setInput(s.url)
    })
    const offDownload = ipc.on('browser:download', (_e, d: DownloadEvent) => {
      setDownloads((list) =>
        [d, ...list.filter((x) => !(x.url === d.url && x.name === d.name))].slice(0, 8)
      )
      setSaved((list) =>
        list.map((s) => {
          if (!s.fileUrls.some((u) => noHash(u) === noHash(d.url))) return s
          if (d.state === 'done')
            return { ...s, file: { state: 'done', path: d.path, sha256: d.sha256 } }
          if (d.state === 'failed') return { ...s, file: { state: 'failed' } }
          return { ...s, file: { state: 'downloading' } }
        })
      )
    })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
      offState()
      offDownload()
      void ipc.invoke('browser:detach')
    }
  }, [])

  const site = CATALOG.find((s) => s.id === siteId) ?? CATALOG[0]
  const go = (): void => {
    if (input.trim()) void ipc.invoke('browser:navigate', resolveInput(input, site))
  }

  const keep = async (): Promise<void> => {
    const raw = (await ipc.invoke('browser:extract')) as RawPage | null
    if (!raw) return
    setDraft(extractReferenceDraft(raw, new Date().toISOString()))
    setEdited(new Set())
    setMessage('')
  }

  const edit = (patch: Partial<ReferenceDraft>, field?: DraftField): void => {
    setDraft((d) => (d ? { ...d, ...patch } : d))
    if (field) setEdited((s) => new Set(s).add(field))
  }

  const save = (): void => {
    if (!draft) return
    const fileUrls: string[] = []
    if (nav.isPdf) {
      fileUrls.push(nav.url)
      void ipc.invoke('browser:download-current')
    } else if (alsoPdf && draft.pdfUrl) {
      fileUrls.push(draft.pdfUrl)
      void ipc.invoke('browser:download-url', draft.pdfUrl)
    }
    setSaved((list) => [
      {
        id: nextId.current++,
        draft,
        fileUrls,
        file: { state: fileUrls.length ? 'downloading' : 'none' }
      },
      ...list
    ])
    setDraft(null)
    setMessage('Référence enregistrée (en mémoire, pour l’essai).')
  }

  const badge = (field: DraftField): React.JSX.Element => {
    const key = edited.has(field) ? 'edited' : (draft?.origins[field] ?? 'missing')
    const [cls, label] = BADGE[key]
    return <span className={`badge ${cls}`}>{label}</span>
  }

  const mb = (n?: number): string => (n ? `${(n / 1048576).toFixed(1)} Mo` : '')

  return (
    <div className="slab">
      <div className="slab-bar">
        <button
          disabled={!nav.canGoBack}
          onClick={() => ipc.send('browser:back')}
          aria-label="Précédent"
        >
          ←
        </button>
        <button
          disabled={!nav.canGoForward}
          onClick={() => ipc.send('browser:forward')}
          aria-label="Suivant"
        >
          →
        </button>
        <button
          onClick={() => ipc.send(nav.loading ? 'browser:stop' : 'browser:reload')}
          aria-label="Actualiser"
        >
          {nav.loading ? '✕' : '↻'}
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go()}
          placeholder="Adresse, ou recherche sur le site choisi"
          aria-label="Adresse ou recherche"
        />
        <select
          value={siteId}
          onChange={(e) => setSiteId(e.target.value)}
          aria-label="Chercher sur"
        >
          {CATALOG.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button className="slab-primary" onClick={go}>
          Aller
        </button>
        <button onClick={() => void keep()} disabled={!nav.url || nav.url === 'about:blank'}>
          Garder ce document
        </button>
      </div>

      <div className="slab-main">
        <div ref={holderRef} className="slab-holder" />
        <div className="slab-panel">
          <div className="card">
            <p className="muted">Dossier des PDF sur cet ordinateur</p>
            <p className="mono">{folder}</p>
            <button
              onClick={() =>
                void ipc.invoke('browser:choose-folder').then((f: string) => setFolder(f))
              }
            >
              Changer…
            </button>
          </div>

          {draft && (
            <div className="card">
              <h3>Garder ce document</h3>
              <p className="muted">Vérifie les informations avant de les enregistrer.</p>
              <div className="slab-row">
                <label htmlFor="f-title">Titre</label>
                {badge('title')}
              </div>
              <input
                id="f-title"
                type="text"
                value={draft.title}
                onChange={(e) => edit({ title: e.target.value }, 'title')}
              />
              <div className="slab-row">
                <label htmlFor="f-auth">Auteur(s), un par ligne</label>
                {badge('authors')}
              </div>
              <textarea
                id="f-auth"
                rows={3}
                value={draft.authors.join('\n')}
                onChange={(e) =>
                  edit({ authors: e.target.value.split('\n').filter((x) => x.trim()) }, 'authors')
                }
              />
              <div className="slab-row">
                <label htmlFor="f-year">Année</label>
                {badge('year')}
              </div>
              <input
                id="f-year"
                type="text"
                value={draft.year}
                onChange={(e) => edit({ year: e.target.value }, 'year')}
              />
              <div className="slab-row">
                <label htmlFor="f-cont">Revue ou site</label>
                {badge('container')}
              </div>
              <input
                id="f-cont"
                type="text"
                value={draft.container}
                onChange={(e) => edit({ container: e.target.value }, 'container')}
              />
              <div className="slab-row">
                <label htmlFor="f-doi">DOI</label>
                {badge('doi')}
              </div>
              <input
                id="f-doi"
                type="text"
                value={draft.doi}
                onChange={(e) => edit({ doi: e.target.value }, 'doi')}
              />
              <label>Adresse</label>
              <p className="mono">{draft.url}</p>
              <label>Consulté le</label>
              <p className="muted">
                {new Date(draft.accessedAt).toLocaleString('fr-FR')} (automatique)
              </p>
              {nav.isPdf ? (
                <p className="muted">
                  Ce document est un PDF : il sera enregistré dans ton dossier.
                </p>
              ) : draft.pdfUrl ? (
                <label>
                  <input
                    type="checkbox"
                    checked={alsoPdf}
                    onChange={(e) => setAlsoPdf(e.target.checked)}
                  />{' '}
                  Télécharger aussi le PDF
                </label>
              ) : null}
              <div className="slab-row" style={{ marginTop: 12 }}>
                <button onClick={() => setDraft(null)}>Annuler</button>
                <button className="slab-primary" onClick={save}>
                  Enregistrer la référence
                </button>
              </div>
            </div>
          )}

          {message && <p className="muted">{message}</p>}

          {saved.length > 0 && <h3>Références enregistrées</h3>}
          {saved.map((s) => (
            <div key={s.id} className="card">
              <strong>{s.draft.title || '(sans titre)'}</strong>
              <p className="muted">
                {s.draft.authors.join(', ') || 'Auteur à compléter'} · {s.draft.year || 's. d.'} ·{' '}
                {s.draft.container}
              </p>
              <p className="muted">
                Fichier :{' '}
                {s.file.state === 'none'
                  ? 'aucun'
                  : s.file.state === 'downloading'
                    ? 'téléchargement…'
                    : s.file.state === 'failed'
                      ? 'échec'
                      : 'enregistré'}
              </p>
              {s.file.path && (
                <>
                  <p className="mono">{s.file.path}</p>
                  <p className="mono">empreinte {s.file.sha256?.slice(0, 16)}…</p>
                  <button onClick={() => void ipc.invoke('browser:reveal', s.file.path)}>
                    Afficher dans le dossier
                  </button>
                </>
              )}
            </div>
          ))}

          {downloads.length > 0 && <h3>Téléchargements</h3>}
          {downloads.map((d) => (
            <div key={d.url + d.name} className="card">
              <strong>{d.name}</strong>
              <p className="muted">
                {d.state === 'done'
                  ? `terminé · ${mb(d.size)}`
                  : d.state === 'failed'
                    ? 'échec'
                    : `en cours ${mb(d.received)} / ${mb(d.total)}`}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
