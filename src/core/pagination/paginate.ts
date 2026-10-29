import type { Page, PaginationBlock } from './types'

const EPS = 0.01

function sum(values: number[], from: number, to: number): number {
  let total = 0
  for (let i = from; i < to; i++) total += values[i]
  return total
}

function newPage(): Page {
  return { slices: [], markers: [], usedHeight: 0, overflow: false }
}

/**
 * Répartit des blocs mesurés dans des pages de hauteur utile `contentHeight`.
 * Règles : orphelines et veuves, titres gardés avec ce qui suit, blocs insécables,
 * en-tête de tableau répété, saut de page forcé, marges fusionnées (la plus grande l'emporte).
 */
export function paginate(blocks: PaginationBlock[], contentHeight: number): Page[] {
  const pages: Page[] = []
  let page = newPage()
  let prevMargin = 0

  const isEmpty = (): boolean => page.slices.length === 0

  const startNewPage = (): void => {
    if (!isEmpty() || page.markers.length > 0) pages.push(page)
    page = newPage()
    prevMargin = 0
  }

  const gapFor = (b: PaginationBlock): number =>
    isEmpty() ? 0 : Math.max(prevMargin, b.marginTop ?? 0)

  const sliceHeight = (b: PaginationBlock, from: number, to: number): number =>
    (b.headerHeight ?? 0) + sum(b.units, from, to)

  const minFirst = (b: PaginationBlock): number => b.minFirst ?? 1
  const minLast = (b: PaginationBlock): number => b.minLast ?? 1

  /** Peut-on couper le reste du bloc (unités from..fin) sans violer orphelines et veuves ? */
  const canSplit = (b: PaginationBlock, from: number): boolean =>
    b.units.length - from >= minFirst(b) + minLast(b)

  /** Hauteur minimale pour poser le début d'un bloc. */
  const minHead = (b: PaginationBlock): number =>
    canSplit(b, 0)
      ? sliceHeight(b, 0, Math.min(minFirst(b), b.units.length))
      : sliceHeight(b, 0, b.units.length)

  /** Hauteur d'une chaîne « garder avec le suivant » à partir du bloc idx. */
  const chainHeight = (idx: number): number => {
    const b = blocks[idx]
    const whole = sliceHeight(b, 0, b.units.length)
    const next = blocks[idx + 1]
    if (!b.keepWithNext || !next || next.breakBefore) return whole
    const gap = Math.max(b.marginBottom ?? 0, next.marginTop ?? 0)
    return whole + gap + (next.keepWithNext ? chainHeight(idx + 1) : minHead(next))
  }

  const place = (b: PaginationBlock, from: number, to: number, gap: number): void => {
    const top = page.usedHeight + gap
    const height = sliceHeight(b, from, to)
    page.slices.push({ blockId: b.id, from, to, top, height })
    page.usedHeight = top + height
    prevMargin = b.marginBottom ?? 0
    if (page.usedHeight > contentHeight + EPS) page.overflow = true
  }

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]
    const n = b.units.length
    if (b.ghost) {
      page.markers.push(b.id)
      if (b.breakAfter) startNewPage()
      continue
    }
    if (b.breakBefore && !isEmpty()) startNewPage()

    if (b.keepWithNext && !isEmpty()) {
      if (gapFor(b) + chainHeight(i) > contentHeight - page.usedHeight + EPS) startNewPage()
    }

    let from = 0
    while (from < n) {
      const gap = gapFor(b)
      const remaining = contentHeight - page.usedHeight - gap
      const restHeight = sliceHeight(b, from, n)

      // 1. Tout le reste du bloc tient sur la page courante
      if (restHeight <= remaining + EPS) {
        place(b, from, n, gap)
        break
      }

      // 2. Combien d'unités tiennent ?
      let fit = 0
      let h = b.headerHeight ?? 0
      while (from + fit < n && h + b.units[from + fit] <= remaining + EPS) {
        h += b.units[from + fit]
        fit++
      }

      // 3. Coupure possible en respectant orphelines et veuves
      if (canSplit(b, from)) {
        const k = Math.min(fit, n - from - minLast(b))
        if (k >= minFirst(b)) {
          place(b, from, from + k, gap)
          from += k
          startNewPage()
          continue
        }
      }

      // 4. Pas de place ici : page suivante
      if (!isEmpty()) {
        startNewPage()
        continue
      }

      // 5. Page vierge et rien ne tient : on pose de force (débordement signalé)
      const forced = canSplit(b, from) ? Math.max(1, Math.min(fit, n - from - 1)) : n - from
      place(b, from, from + forced, 0)
      page.overflow = true
      from += forced
      if (from < n) startNewPage()
    }
  }

  if (!isEmpty() || page.markers.length > 0) pages.push(page)
  return pages
}
