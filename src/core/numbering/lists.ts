import type { Outline } from './outline'

/** toc : table des matières · lof : liste des figures · lot : liste des tableaux. */
export type ListKind = 'toc' | 'lof' | 'lot'

export interface ListEntry {
  kind: ListKind
  level: number
  label: string
  text: string
  /** Numéro de page tel qu'il s'affiche (« iii », « 12 »), vide si la zone n'est pas numérotée. */
  page: string
}

/** Lignes d'une table des matières ou d'une liste des figures. `pageOf` donne la page d'un élément. */
export function generateEntries(
  kind: ListKind,
  outline: Outline,
  pageOf: (id: string) => string,
  maxLevel = 3
): ListEntry[] {
  const captioned = (items: Outline['figures'], word: string): ListEntry[] =>
    items.map((f) => ({
      kind,
      level: 1,
      label: `${word} ${f.label} :`,
      text: f.text.trim() || '(sans légende)',
      page: pageOf(f.id)
    }))
  const entries: ListEntry[] =
    kind === 'toc'
      ? outline.headings
          .filter((h) => h.inToc && h.level <= maxLevel)
          .map((h) => ({
            kind,
            level: h.level,
            label: h.label,
            text: h.text.trim() || '(sans titre)',
            page: pageOf(h.id)
          }))
      : kind === 'lof'
        ? captioned(outline.figures, 'Figure')
        : captioned(outline.tables, 'Tableau')
  if (entries.length > 0) return entries
  return [
    {
      kind,
      level: 1,
      label: '',
      text:
        kind === 'toc'
          ? 'Aucun titre pour l’instant'
          : kind === 'lof'
            ? 'Aucune figure pour l’instant'
            : 'Aucun tableau pour l’instant',
      page: ''
    }
  ]
}
