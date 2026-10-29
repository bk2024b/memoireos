import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export type BreakSpec =
  /** 'block' : espace entre deux blocs ; 'line' : espace ajouté au-dessus d'une ligne d'un paragraphe coupé. */
  | { kind: 'block' | 'line'; pos: number; height: number }
  /** Tableau coupé : espace entre deux lignes, puis répétition de la ligne d'en-tête. */
  | { kind: 'row-gap'; pos: number; height: number; cols: number }
  | { kind: 'row-header'; pos: number; html: string }

export const pageBreaksKey = new PluginKey<BreakSpec[]>('pageBreaks')

const hash = (text: string): string => {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return String(h)
}

function toDOM(spec: BreakSpec): HTMLElement {
  if (spec.kind === 'block') {
    const el = document.createElement('div')
    el.className = 'pg-break pg-break-block'
    el.style.height = `${spec.height}px`
    el.contentEditable = 'false'
    el.setAttribute('aria-hidden', 'true')
    return el
  }
  if (spec.kind === 'row-gap') {
    // Ligne vide de la hauteur de l'espace entre deux pages, au milieu d'un tableau
    const tr = document.createElement('tr')
    tr.className = 'pg-break pg-break-row'
    tr.contentEditable = 'false'
    tr.setAttribute('aria-hidden', 'true')
    const td = document.createElement('td')
    td.colSpan = Math.max(1, spec.cols)
    td.style.height = `${spec.height}px`
    tr.appendChild(td)
    return tr
  }
  if (spec.kind === 'row-header') {
    // Copie, non modifiable, de la ligne d'en-tête du tableau
    const holder = document.createElement('table')
    holder.innerHTML = `<tbody>${spec.html}</tbody>`
    const tr = holder.querySelector('tr') as HTMLElement
    tr.classList.add('pg-header-clone')
    tr.contentEditable = 'false'
    tr.setAttribute('aria-hidden', 'true')
    return tr
  }
  // Espace dans un paragraphe : un <span> vide de caractère invisible dont l'interligne agrandit la ligne,
  // aligné en bas pour que l'espace s'ajoute AU-DESSUS du texte de la ligne.
  const el = document.createElement('span')
  el.className = 'pg-break pg-break-line'
  el.style.lineHeight = `${spec.height}px`
  el.contentEditable = 'false'
  el.setAttribute('aria-hidden', 'true')
  el.textContent = '\u200C'
  return el
}

const keyOf = (s: BreakSpec): string =>
  s.kind === 'row-header'
    ? `rh:${s.pos}:${hash(s.html)}`
    : s.kind === 'row-gap'
      ? `rg:${s.pos}:${Math.round(s.height)}:${s.cols}`
      : `${s.kind}:${s.pos}:${Math.round(s.height)}`

const sideOf = (s: BreakSpec): number =>
  s.kind === 'block' ? -1 : s.kind === 'row-gap' ? -2 : s.kind === 'row-header' ? -1 : 0

/**
 * Insère, sans modifier le document, les espaces qui font tomber le texte sur des pages réelles.
 * Les positions sont recalculées par le moteur (pagination) puis envoyées avec setMeta(pageBreaksKey, specs).
 */
export const PageBreaks = Extension.create({
  name: 'pageBreaks',
  addProseMirrorPlugins() {
    return [
      new Plugin<BreakSpec[]>({
        key: pageBreaksKey,
        state: {
          init: () => [],
          apply(tr, specs) {
            const meta = tr.getMeta(pageBreaksKey) as BreakSpec[] | undefined
            if (meta) return meta
            if (!tr.docChanged) return specs
            return specs.map((s) => ({ ...s, pos: tr.mapping.map(s.pos) }))
          }
        },
        props: {
          decorations(state) {
            const specs = pageBreaksKey.getState(state) ?? []
            return DecorationSet.create(
              state.doc,
              specs.map((s) =>
                Decoration.widget(s.pos, () => toDOM(s), {
                  side: sideOf(s),
                  key: keyOf(s),
                  ignoreSelection: true
                })
              )
            )
          }
        }
      })
    ]
  }
})
