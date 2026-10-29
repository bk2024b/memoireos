import type { Page, PaginationBlock } from './types'

export interface BreakGeometry {
  /** Hauteur utile d'une page (zone de contenu). */
  contentHeight: number
  /** Marges haute et basse d'une page. */
  marginTop: number
  marginBottom: number
  /** Espace visuel entre deux pages dans l'éditeur. */
  gap: number
  /** Hauteur d'une ligne de texte. */
  lineHeight: number
}

/**
 * Espace à insérer dans le flux continu de l'éditeur à chaque changement de page.
 * - 'block' : espace inséré juste avant l'élément `blockId` (premier élément de la nouvelle page,
 *             repère sans hauteur compris).
 * - 'line'  : un paragraphe est coupé ; l'espace est ajouté au-dessus de la ligne `lineIndex`
 *             (la hauteur donnée est celle de la ligne complète : espace + une ligne de texte).
 */
export type PageBreak =
  | { kind: 'block'; blockId: string; height: number }
  | { kind: 'line'; blockId: string; lineIndex: number; height: number }
  /**
   * Tableau coupé : espace avant la ligne `rowIndex` (hauteur = distance jusqu'à la page suivante), suivi de la
   * répétition de la ligne d'en-tête (`headerHeight`, déjà comptée dans la hauteur du fragment).
   */
  | { kind: 'row'; blockId: string; rowIndex: number; height: number; headerHeight: number }

export function computeBreaks(
  pages: Page[],
  blocks: PaginationBlock[],
  g: BreakGeometry
): PageBreak[] {
  const byId = new Map(blocks.map((b) => [b.id, b]))
  const order = new Map(blocks.map((b, i) => [b.id, i]))
  const out: PageBreak[] = []
  for (let i = 0; i + 1 < pages.length; i++) {
    const page = pages[i]
    const next = pages[i + 1]
    const last = page.slices[page.slices.length - 1]
    const first = next.slices[0]
    // Distance entre le bas du contenu de la page i et le haut du contenu de la page i+1
    const away =
      Math.max(0, g.contentHeight - page.usedHeight) + g.marginTop + g.marginBottom + g.gap

    if (first && first.from > 0) {
      const block = byId.get(first.blockId)
      if (block?.splitUnit === 'row') {
        out.push({
          kind: 'row',
          blockId: first.blockId,
          rowIndex: first.from,
          height: away,
          headerHeight: block.headerHeight ?? 0
        })
      } else {
        out.push({
          kind: 'line',
          blockId: first.blockId,
          lineIndex: first.from,
          height: away + g.lineHeight
        })
      }
      continue
    }

    // Premier élément de la nouvelle page : un repère sans hauteur ou le premier bloc, selon l'ordre du document
    const candidates = [next.markers[0], first?.blockId].filter(
      (id): id is string => id !== undefined
    )
    if (candidates.length === 0) continue
    const anchor = candidates.reduce((a, b) => ((order.get(a) ?? 0) <= (order.get(b) ?? 0) ? a : b))
    const marginBefore = last ? (byId.get(last.blockId)?.marginBottom ?? 0) : 0
    const marginAfter = first ? (byId.get(first.blockId)?.marginTop ?? 0) : 0
    out.push({
      kind: 'block',
      blockId: anchor,
      height: Math.max(0, away - marginBefore - marginAfter)
    })
  }
  return out
}
