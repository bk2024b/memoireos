import type { NumberStyle } from '../numbering/pageNumber'

/** Contenu exportable, indépendant de l'éditeur. */
export type ExportBlock =
  | { kind: 'cover' }
  | { kind: 'heading'; level: 1 | 2; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'figure'; caption: string }
  | { kind: 'caption'; text: string }
  | { kind: 'table'; header: string[]; rows: string[][] }

export interface ExportZone {
  id: string
  style: NumberStyle
  /** Numéro de la première page, ou 'continue' pour poursuivre la zone précédente. */
  start: number | 'continue'
  blocks: ExportBlock[]
}

export interface ExportMeta {
  title: string
  author: string
  institution: string
  diploma: string
}
