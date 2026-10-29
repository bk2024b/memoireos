import { app, BrowserWindow, dialog, ipcMain, session, shell, WebContentsView } from 'electron'
import type { DownloadItem } from 'electron'
import { createHash } from 'crypto'
import { createReadStream, existsSync, mkdirSync } from 'fs'
import { extname, basename, join } from 'path'

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

let view: WebContentsView | null = null
let host: BrowserWindow | null = null
let pdfFolder: string | null = null
/** Adresses (sans # ) dont la réponse est un PDF, relevées dans les en-têtes. */
const pdfUrls = new Set<string>()

const noHash = (url: string): string => url.split('#')[0]
const roundBounds = (b: Bounds): Bounds => ({
  x: Math.round(b.x),
  y: Math.round(b.y),
  width: Math.max(0, Math.round(b.width)),
  height: Math.max(0, Math.round(b.height))
})

function folder(): string {
  pdfFolder ??= join(app.getPath('documents'), 'MémoireOS', 'Sources')
  return pdfFolder
}

function isPdfUrl(url: string): boolean {
  return pdfUrls.has(noHash(url)) || /\.pdf($|[?#])/i.test(url)
}

function send(channel: string, payload: unknown): void {
  if (host && !host.isDestroyed()) host.webContents.send(channel, payload)
}

function currentState(): Record<string, unknown> {
  const wc = view?.webContents
  if (!wc)
    return {
      url: '',
      title: '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      isPdf: false
    }
  const url = wc.getURL()
  return {
    url,
    title: wc.getTitle(),
    loading: wc.isLoading(),
    canGoBack: wc.navigationHistory.canGoBack(),
    canGoForward: wc.navigationHistory.canGoForward(),
    isPdf: isPdfUrl(url)
  }
}

const emitState = (): void => send('browser:state', currentState())

function sanitize(name: string): string {
  const printable = Array.from(name)
    .filter((c) => c.charCodeAt(0) >= 32)
    .join('')
  const cleaned = printable
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim()
    .slice(0, 150)
  return cleaned || 'document.pdf'
}

/** Chemin libre dans le dossier : « nom.pdf », « nom (2).pdf »… */
function uniquePath(dir: string, name: string): string {
  const ext = extname(name)
  const stem = basename(name, ext)
  let candidate = join(dir, name)
  for (let i = 2; existsSync(candidate); i++) candidate = join(dir, `${stem} (${i})${ext}`)
  return candidate
}

function sha256(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject)
  })
}

/** Les téléchargements du navigateur intégré sont rangés dans le dossier de l'étudiant (le chemin doit être fixé tout de suite). */
function handleDownload(item: DownloadItem): void {
  mkdirSync(folder(), { recursive: true })
  const target = uniquePath(folder(), sanitize(item.getFilename()))
  item.setSavePath(target)
  const url = item.getURLChain()[0] ?? item.getURL()
  const base = { url, name: basename(target) }
  send('browser:download', { ...base, state: 'started', total: item.getTotalBytes() })
  let last = 0
  item.on('updated', () => {
    const now = Date.now()
    if (now - last < 300) return
    last = now
    send('browser:download', {
      ...base,
      state: 'progress',
      received: item.getReceivedBytes(),
      total: item.getTotalBytes()
    })
  })
  item.once('done', (_event, state) => {
    if (state !== 'completed') {
      send('browser:download', { ...base, state: 'failed' })
      return
    }
    sha256(target)
      .then((hash) =>
        send('browser:download', {
          ...base,
          state: 'done',
          path: target,
          sha256: hash,
          size: item.getReceivedBytes()
        })
      )
      .catch(() => send('browser:download', { ...base, state: 'failed' }))
  })
}

function createView(): WebContentsView {
  // Session à part : cookies et connexions du navigateur intégré, séparés du reste de l'application
  const ses = session.fromPartition('persist:sources-browser')
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  ses.webRequest.onHeadersReceived((details, callback) => {
    if (details.resourceType === 'mainFrame') {
      const headers = details.responseHeaders ?? {}
      const type = headers['content-type'] ?? headers['Content-Type'] ?? []
      if (type.some((v) => v.toLowerCase().includes('application/pdf')))
        pdfUrls.add(noHash(details.url))
    }
    callback({})
  })
  ses.on('will-download', (_event, item) => handleDownload(item))

  const v = new WebContentsView({
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      plugins: true
    }
  })
  const wc = v.webContents
  // Sans « Electron » dans l'identifiant du navigateur, moins de sites se comportent de façon inhabituelle
  wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|memoireos)\/[\w.-]+/gi, ''))
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void wc.loadURL(url).catch(() => undefined)
    return { action: 'deny' }
  })
  wc.on('will-navigate', (event, url) => {
    if (!/^https?:\/\//i.test(url)) event.preventDefault()
  })
  wc.on('did-start-loading', emitState)
  wc.on('did-stop-loading', emitState)
  wc.on('did-navigate', emitState)
  wc.on('did-navigate-in-page', emitState)
  wc.on('page-title-updated', emitState)
  return v
}

/** Lecture des informations de la page (exécutée dans la page, sans accès à l'application). */
const EXTRACT_SCRIPT = `(() => {
  const metas = Array.from(document.querySelectorAll('meta'))
    .map((m) => ({ name: (m.getAttribute('name') || m.getAttribute('property') || m.getAttribute('itemprop') || '').toLowerCase(), content: m.getAttribute('content') || '' }))
    .filter((m) => m.name && m.content)
  const ld = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => (s.textContent || '').slice(0, 20000))
  const link = document.querySelector('link[rel="canonical"]')
  return { url: location.href, title: document.title, lang: document.documentElement.lang || '', canonical: link ? link.getAttribute('href') || '' : '', metas, ld }
})()`

export function registerBrowserHandlers(): void {
  ipcMain.handle('browser:attach', (event, bounds: Bounds) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return currentState()
    host = win
    view ??= createView()
    if (!win.contentView.children.includes(view)) win.contentView.addChildView(view)
    view.setBounds(roundBounds(bounds))
    return currentState()
  })
  ipcMain.handle('browser:detach', () => {
    if (view && host && !host.isDestroyed() && host.contentView.children.includes(view)) {
      host.contentView.removeChildView(view)
    }
  })
  ipcMain.on('browser:bounds', (_event, bounds: Bounds) => view?.setBounds(roundBounds(bounds)))

  ipcMain.handle('browser:navigate', async (_event, url: string) => {
    if (!view || !/^https?:\/\//i.test(url)) return
    await view.webContents.loadURL(url).catch(() => undefined)
  })
  ipcMain.on('browser:back', () => view?.webContents.navigationHistory.goBack())
  ipcMain.on('browser:forward', () => view?.webContents.navigationHistory.goForward())
  ipcMain.on('browser:reload', () => view?.webContents.reload())
  ipcMain.on('browser:stop', () => view?.webContents.stop())

  ipcMain.handle('browser:extract', async () => {
    if (!view) return null
    return await view.webContents.executeJavaScript(EXTRACT_SCRIPT)
  })

  // Télécharge la page courante (si c'est un PDF) ou une adresse précise
  ipcMain.handle('browser:download-current', () => {
    if (view) view.webContents.downloadURL(noHash(view.webContents.getURL()))
  })
  ipcMain.handle('browser:download-url', (_event, url: string) => {
    if (view && /^https?:\/\//i.test(url)) view.webContents.downloadURL(url)
  })

  ipcMain.handle('browser:get-folder', () => folder())
  ipcMain.handle('browser:choose-folder', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
    if (!result.canceled && result.filePaths[0]) pdfFolder = result.filePaths[0]
    return folder()
  })
  ipcMain.handle('browser:reveal', (_event, path: string) => shell.showItemInFolder(path))
}
