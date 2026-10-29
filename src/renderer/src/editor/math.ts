import katex from 'katex'
import 'katex/dist/katex.min.css'
import { Node as TiptapNode } from '@tiptap/core'
import type { Editor } from '@tiptap/core'
import { DOMSerializer, type DOMOutputSpec } from '@tiptap/pm/model'
import { NodeSelection } from '@tiptap/pm/state'

export interface EquationAttrs {
  latex: string
  /** Équation numérotée « (2.1) » ; décocher pour une formule sans numéro. */
  numbered: boolean
}

/** Écrit une formule (LaTeX) dans un élément. Même fonction pour l'éditeur et pour la copie qui sert à mesurer les pages. */
export function renderMath(el: HTMLElement, latex: string): void {
  el.textContent = ''
  el.classList.toggle('eq-empty', !latex.trim())
  if (!latex.trim()) {
    el.textContent = 'Double-clique pour saisir une équation'
    return
  }
  katex.render(latex, el, {
    displayMode: true,
    throwOnError: false,
    output: 'html',
    strict: 'ignore',
    errorColor: '#b91c1c',
    trust: false
  })
}

/** Réécrit toutes les formules d'un conteneur (la copie utilisée pour mesurer les pages n'a que le texte LaTeX). */
export function renderMathIn(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.eq').forEach((eq) => {
    const target = eq.querySelector<HTMLElement>('.eq-math')
    if (target) renderMath(target, eq.getAttribute('data-latex') ?? '')
  })
}

/** Les polices mathématiques se chargent à la demande : on les demande à l'avance pour que les hauteurs mesurées soient justes. */
export function preloadMathFonts(): Promise<unknown> {
  const faces = [
    'KaTeX_Main',
    'KaTeX_Math',
    'KaTeX_Size1',
    'KaTeX_Size2',
    'KaTeX_AMS',
    'KaTeX_Caligraphic'
  ]
  return Promise.all(faces.map((f) => document.fonts.load(`16px ${f}`).catch(() => [])))
}

export function equationSpec(a: EquationAttrs): DOMOutputSpec {
  return [
    'div',
    { class: 'eq', 'data-latex': a.latex, ...(a.numbered ? {} : { 'data-unnumbered-eq': '' }) },
    ['div', { class: 'eq-side' }],
    ['div', { class: 'eq-math' }],
    ['div', { class: 'eq-num' }]
  ]
}

/**
 * Équation : une formule en LaTeX affichée au centre, avec son numéro à droite (calculé automatiquement).
 * L'étudiant la compose avec une palette de boutons ; le texte LaTeX reste modifiable pour les cas particuliers.
 */
export const Equation = TiptapNode.create<{ onEdit: (pos: number, attrs: EquationAttrs) => void }>({
  name: 'equation',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,
  addOptions() {
    return { onEdit: () => undefined }
  },
  addAttributes() {
    return {
      latex: { default: '' },
      numbered: { default: true }
    }
  },
  parseHTML() {
    return [
      {
        tag: 'div.eq[data-latex]',
        getAttrs: (el) => ({
          latex: (el as HTMLElement).getAttribute('data-latex') ?? '',
          numbered: !(el as HTMLElement).hasAttribute('data-unnumbered-eq')
        })
      }
    ]
  },
  renderHTML({ node }) {
    return equationSpec(node.attrs as EquationAttrs)
  },
  addNodeView() {
    const { onEdit } = this.options
    return ({ node, getPos }) => {
      let current = node
      const { dom } = DOMSerializer.renderSpec(document, equationSpec(node.attrs as EquationAttrs))
      const root = dom as HTMLElement
      const math = root.querySelector('.eq-math') as HTMLElement
      renderMath(math, String(node.attrs.latex))
      root.addEventListener('dblclick', () => {
        const pos = getPos()
        if (typeof pos === 'number') onEdit(pos, current.attrs as EquationAttrs)
      })
      return {
        dom: root,
        update(updated) {
          if (updated.type !== current.type) return false
          const changed = updated.attrs.latex !== current.attrs.latex
          current = updated
          root.setAttribute('data-latex', String(updated.attrs.latex))
          if (updated.attrs.numbered) root.removeAttribute('data-unnumbered-eq')
          else root.setAttribute('data-unnumbered-eq', '')
          if (changed) renderMath(math, String(updated.attrs.latex))
          return true
        },
        ignoreMutation: () => true
      }
    }
  }
})

/** Insère une équation après le bloc courant (suivie d'un paragraphe pour continuer à écrire). */
export function insertEquation(editor: Editor, attrs: EquationAttrs): void {
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const $from = state.selection.$from
      const pos = $from.depth >= 1 ? $from.after(1) : state.selection.to
      tr.insert(pos, [
        state.schema.nodes.equation.create(attrs),
        state.schema.nodes.paragraph.create()
      ])
      tr.setSelection(NodeSelection.create(tr.doc, pos))
      return true
    })
    .run()
}
