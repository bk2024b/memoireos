import { Extension, Node as TiptapNode } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'
import { formatPageNumber, type NumberStyle } from '@core/numbering'

/** Réglages d'une zone de pagination (pages liminaires, corps, annexes…). */
export interface ZoneAttrs {
  name: string
  numbering: NumberStyle
  /** Numéro de la première page, ou null pour poursuivre la zone précédente. */
  start: number | null
  /** La première page de la zone est comptée mais son numéro n'est pas affiché (page de garde). */
  hideFirstPage: boolean
}

export const DEFAULT_ZONE: ZoneAttrs = {
  name: 'Corps du mémoire',
  numbering: 'arabic',
  start: 1,
  hideFirstPage: false
}

export function zoneLabel(a: ZoneAttrs): string {
  if (a.numbering === 'none') return 'sans numéro'
  const style = a.numbering === 'roman' ? 'chiffres romains' : 'chiffres arabes'
  const start = a.start === null ? 'suite' : `à partir de ${formatPageNumber(a.start, a.numbering)}`
  return `${style}, ${start}`
}

/**
 * Début d'une zone de pagination : repère sans hauteur placé dans le texte. La zone commence sur une nouvelle page
 * et porte son propre style de numérotation (romain, arabe, aucun) et son point de départ.
 */
export const ZoneBreak = TiptapNode.create({
  name: 'zoneBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      name: { default: DEFAULT_ZONE.name },
      numbering: { default: DEFAULT_ZONE.numbering },
      start: { default: DEFAULT_ZONE.start },
      hideFirstPage: { default: DEFAULT_ZONE.hideFirstPage }
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-zone-break]' }]
  },
  renderHTML({ node }) {
    const a = node.attrs as ZoneAttrs
    return [
      'div',
      { class: 'zone-break', 'data-zone-break': '', 'data-label': `${a.name} · ${zoneLabel(a)}` }
    ]
  }
})

/** Saut de page : le texte qui suit commence sur une nouvelle page. Deux sauts de suite donnent une page blanche. */
export const PageBreak = TiptapNode.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }]
  },
  renderHTML() {
    return ['div', { class: 'page-break', 'data-page-break': '' }]
  }
})

/** Option « ne pas afficher le numéro de la page où commence ce bloc » (la page reste comptée). */
export const PageFlags = Extension.create({
  name: 'pageFlags',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          hideNumber: {
            default: false,
            parseHTML: (el) => el.hasAttribute('data-hide-number'),
            renderHTML: (attrs) => (attrs.hideNumber ? { 'data-hide-number': '' } : {})
          }
        }
      }
    ]
  }
})

const missingFirstZone = (doc: PMNode): boolean => doc.firstChild?.type.name !== 'zoneBreak'

/** Tout document commence par une zone : on l'ajoute aux documents plus anciens, et on empêche de la supprimer. */
export const EnsureFirstZone = Extension.create({
  name: 'ensureFirstZone',
  onCreate() {
    const { editor } = this
    if (missingFirstZone(editor.state.doc)) {
      const node = editor.schema.nodes.zoneBreak.create(DEFAULT_ZONE)
      editor.view.dispatch(editor.state.tr.insert(0, node).setMeta('addToHistory', false))
    }
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(_transactions, _old, state) {
          if (!missingFirstZone(state.doc)) return null
          return state.tr.insert(0, state.schema.nodes.zoneBreak.create(DEFAULT_ZONE))
        }
      })
    ]
  }
})

/** Réglages de mise en page du mémoire (marges, police, interligne, titres) : enregistrés dans le document lui-même. */
export const DocLayout = Extension.create({
  name: 'docLayout',
  addGlobalAttributes() {
    return [{ types: ['doc'], attributes: { layout: { default: null, rendered: false } } }]
  }
})

/** Option « sans numéro » d'un titre (Introduction, Conclusion, Bibliographie…). Par défaut, un titre est numéroté. */
export const HeadingNumbered = Extension.create({
  name: 'headingNumbered',
  addGlobalAttributes() {
    return [
      {
        types: ['heading'],
        attributes: {
          numbered: {
            default: true,
            parseHTML: (el) => !el.hasAttribute('data-unnumbered'),
            renderHTML: (attrs) => (attrs.numbered ? {} : { 'data-unnumbered': '' })
          },
          inToc: {
            default: true,
            parseHTML: (el) => !el.hasAttribute('data-no-toc'),
            renderHTML: (attrs) => (attrs.inToc ? {} : { 'data-no-toc': '' })
          }
        }
      }
    ]
  }
})
