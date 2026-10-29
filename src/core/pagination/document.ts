import { formatPageNumber, type NumberStyle } from '../numbering/pageNumber'
import { paginate } from './paginate'
import type { Page, PaginationBlock } from './types'

export interface ZoneInput {
  id: string
  style: NumberStyle
  /** Numéro de la première page, ou 'continue' pour poursuivre la zone précédente. */
  start: number | 'continue'
  blocks: PaginationBlock[]
  /** Pages (0 = première de la zone) comptées mais dont le numéro n'est pas affiché. */
  hiddenPages?: number[]
  /** Règle supplémentaire : renvoie vrai si le numéro de cette page doit être masqué. */
  hideWhen?: (page: Page, indexInZone: number) => boolean
}

export interface LaidOutPage extends Page {
  zoneId: string
  indexInZone: number
  /** Numéro compté (même si masqué). */
  number: number
  /** Texte du numéro affiché, ou null si masqué. */
  label: string | null
  /** Vrai si le numéro est masqué à la demande (la page est comptée). */
  hidden: boolean
}

/** Chaque zone commence sur une nouvelle page. */
export function layoutDocument(zones: ZoneInput[], contentHeight: number): LaidOutPage[] {
  const out: LaidOutPage[] = []
  let lastNumber = 0
  for (const zone of zones) {
    const first = zone.start === 'continue' ? lastNumber + 1 : zone.start
    const hidden = new Set(zone.hiddenPages ?? [])
    paginate(zone.blocks, contentHeight).forEach((page, index) => {
      const number = first + index
      const hiddenHere = hidden.has(index) || (zone.hideWhen?.(page, index) ?? false)
      const visible = zone.style !== 'none' && !hiddenHere
      out.push({
        ...page,
        zoneId: zone.id,
        indexInZone: index,
        number,
        label: visible ? formatPageNumber(number, zone.style) : null,
        hidden: hiddenHere
      })
      lastNumber = number
    })
  }
  return out
}
