/** Données brutes lues dans une page web (par le navigateur intégré). */
export interface RawMeta {
  name: string
  content: string
}

export interface RawPage {
  url: string
  title: string
  lang: string
  canonical: string
  metas: RawMeta[]
  /** Contenu des blocs JSON-LD de la page. */
  ld: string[]
}

/** détecté : lu dans la page · inferred : déduit (à vérifier) · missing : à saisir. */
export type FieldOrigin = 'detected' | 'inferred' | 'missing'
export type ReferenceKind = 'article' | 'conference' | 'thesis' | 'web'
export type DraftField = 'title' | 'authors' | 'year' | 'container' | 'doi'

export interface ReferenceDraft {
  kind: ReferenceKind
  title: string
  authors: string[]
  year: string
  /** Revue, conférence ou site. */
  container: string
  publisher: string
  volume: string
  issue: string
  pages: string
  doi: string
  url: string
  pdfUrl: string
  language: string
  /** Date et heure de consultation (ISO 8601). */
  accessedAt: string
  origins: Record<DraftField, FieldOrigin>
}
