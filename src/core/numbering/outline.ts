import type { CaptionNumbering, HeadingNumbering } from '../styles/settings'

/** Éléments numérotés d'un document, dans l'ordre de lecture. `id` identifie le bloc dans le document. */
export type OutlineEvent =
  | {
      type: 'heading'
      id: string
      level: 1 | 2 | 3
      numbered: boolean
      inToc: boolean
      text: string
    }
  | { type: 'figure'; id: string; text: string }
  | { type: 'table'; id: string; text: string }

export interface OutlineHeading {
  id: string
  level: 1 | 2 | 3
  /** Numéro affiché devant le titre (« 1. », « 1.2 », « Chapitre 1 : »), vide si le titre n'est pas numéroté. */
  label: string
  text: string
  inToc: boolean
}

export interface OutlineFigure {
  id: string
  /** Numéro de la figure (« 2.1 » ou « 7 »). */
  label: string
  text: string
}

export interface Outline {
  headings: OutlineHeading[]
  figures: OutlineFigure[]
  tables: OutlineFigure[]
}

/**
 * Calcule les numéros des titres et des figures. Même règle que les compteurs CSS de l'éditeur :
 * un titre sans numéro ne change aucun compteur ; avec la numérotation « par chapitre », les figures
 * repartent de 1 à chaque titre de niveau 1 numéroté.
 */
export function buildOutline(
  events: OutlineEvent[],
  headingNumbering: HeadingNumbering,
  captionNumbering: CaptionNumbering
): Outline {
  let c1 = 0
  let c2 = 0
  let c3 = 0
  let fig = 0
  let tab = 0
  const out: Outline = { headings: [], figures: [], tables: [] }
  for (const e of events) {
    if (e.type === 'heading') {
      if (e.numbered) {
        if (e.level === 1) {
          c1++
          c2 = 0
          c3 = 0
          if (captionNumbering === 'chapter') {
            fig = 0
            tab = 0
          }
        } else if (e.level === 2) {
          c2++
          c3 = 0
        } else {
          c3++
        }
      }
      let label = ''
      if (e.numbered && headingNumbering !== 'none') {
        if (e.level === 1) label = headingNumbering === 'chapter' ? `Chapitre ${c1} :` : `${c1}.`
        else if (e.level === 2) label = `${c1}.${c2}`
        else label = `${c1}.${c2}.${c3}`
      }
      out.headings.push({ id: e.id, level: e.level, label, text: e.text, inToc: e.inToc })
    } else if (e.type === 'table') {
      tab++
      out.tables.push({
        id: e.id,
        label: captionNumbering === 'chapter' ? `${c1}.${tab}` : `${tab}`,
        text: e.text
      })
    } else {
      fig++
      out.figures.push({
        id: e.id,
        label: captionNumbering === 'chapter' ? `${c1}.${fig}` : `${fig}`,
        text: e.text
      })
    }
  }
  return out
}
