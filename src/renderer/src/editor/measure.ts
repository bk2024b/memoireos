export interface BlockInfo {
  height: number
  /** Nombre de lignes (1 minimum). */
  lines: number
  /** Décalage (en caractères) du début de chaque ligne dans le texte du paragraphe. */
  starts: number[]
  /** Tableau : hauteur de chaque ligne, code de la ligne d'en-tête et nombre de colonnes. */
  rows?: number[]
  headerHtml?: string
  cols?: number
}

export type BlockMode = 'paragraph' | 'table' | 'block'

export type BlockCache = Map<string, BlockInfo>

/** Détecte le début de chaque ligne en comparant la position verticale de chaque caractère. */
function scanLineStarts(el: HTMLElement, lineHeight: number): number[] {
  const starts = [0]
  let offset = 0
  let lineTop = Number.NaN
  const range = document.createRange()
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    for (let i = 0; i < text.data.length; i++) {
      range.setStart(text, i)
      range.setEnd(text, i + 1)
      const rects = range.getClientRects()
      if (rects.length === 0) continue
      const top = rects[0].top
      if (Number.isNaN(lineTop)) lineTop = top
      else if (top > lineTop + lineHeight / 2) {
        starts.push(offset + i)
        lineTop = top
      }
    }
    offset += text.data.length
  }
  return starts
}

/** Mesure un bloc du conteneur de mesure (résultat mis en cache d'après son HTML). */
export function measureBlock(
  el: HTMLElement,
  cache: BlockCache,
  mode: BlockMode,
  lineHeight: number
): BlockInfo {
  const key = el.outerHTML
  const hit = cache.get(key)
  if (hit) return hit
  const height = el.getBoundingClientRect().height
  const info: BlockInfo = {
    height,
    lines: Math.max(1, Math.round(height / lineHeight)),
    starts: mode === 'paragraph' ? scanLineStarts(el, lineHeight) : [0]
  }
  if (mode === 'table') {
    const rows = Array.from((el as HTMLTableElement).rows)
    info.rows = rows.map((r) => r.getBoundingClientRect().height)
    info.headerHtml = rows[0]?.outerHTML ?? ''
    info.cols = Array.from(rows[0]?.cells ?? []).reduce((n, c) => n + (c.colSpan || 1), 0)
  }
  if (cache.size > 3000) cache.clear()
  cache.set(key, info)
  return info
}
