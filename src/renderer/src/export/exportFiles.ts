import { Packer } from 'docx'
import { buildDocx, type ExportMeta, type ExportZone } from '@core/export-docx'

interface SaveResult {
  canceled: boolean
  path?: string
}

/** Feuilles de style de la page courante, pour reconstituer un document autonome. */
function collectCss(): string {
  const out: string[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) out.push(rule.cssText)
    } catch {
      // feuille inaccessible : ignorée
    }
  }
  return out.join('\n')
}

const PRINT_CSS = `
@page { size: 210mm 297mm; margin: 0; }
html, body { display: block !important; height: auto !important; overflow: visible !important; margin: 0 !important; background: #fff !important; }
.pages { display: block !important; padding: 0 !important; gap: 0 !important; zoom: 1 !important; }
.page { box-shadow: none !important; margin: 0 !important; overflow: hidden; break-after: page; height: calc(297mm - 1px) !important; }
.pages > div:last-child .page { break-after: auto; }
.page-cap { display: none !important; }
`

/** PDF : même rendu que l'écran, produit par le moteur d'affichage (via le processus principal). */
export async function exportPagesToPdf(pagesEl: HTMLElement, name: string): Promise<SaveResult> {
  const clone = pagesEl.cloneNode(true) as HTMLElement
  clone.style.zoom = ''
  clone.querySelectorAll('.page-cap').forEach((el) => el.remove())
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${collectCss()}\n${PRINT_CSS}</style></head><body><div class="pages">${clone.innerHTML}</div></body></html>`
  return (await window.electron.ipcRenderer.invoke('export:pdf', html, name)) as SaveResult
}

/** Word : document structuré (styles, sections, numérotation de pages) généré par le cœur. */
export async function exportToDocx(
  zones: ExportZone[],
  meta: ExportMeta,
  name: string
): Promise<SaveResult> {
  const blob = await Packer.toBlob(buildDocx(zones, meta))
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return (await window.electron.ipcRenderer.invoke(
    'file:save',
    bytes,
    name,
    'Document Word',
    'docx'
  )) as SaveResult
}
