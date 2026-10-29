import { Node as TiptapNode } from '@tiptap/core'
import type { Editor } from '@tiptap/core'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Selection, TextSelection } from '@tiptap/pm/state'

/**
 * Tableaux : lignes, colonnes, cellules, en-tête. Pas de colonnes redimensionnables ni de cellules fusionnées pour
 * l'instant : les lignes d'un tableau doivent pouvoir changer de page une par une, avec l'en-tête répété.
 */
export const tableExtensions = [
  Table.configure({ resizable: false, View: null, renderWrapper: false }),
  TableRow,
  TableHeader,
  TableCell
]

/** Légende d'un tableau : placée au-dessus du tableau, numérotée automatiquement (« Tableau 2.1 : … »). */
export const TableCaption = TiptapNode.create({
  name: 'tableCaption',
  group: 'block',
  content: 'inline*',
  defining: true,
  parseHTML() {
    return [{ tag: 'p.tab-cap', priority: 100 }]
  },
  renderHTML() {
    return ['p', { class: 'tab-cap' }, 0]
  },
  addKeyboardShortcuts() {
    return {
      // Entrée dans la légende : on passe dans la première cellule du tableau qui suit
      Enter: ({ editor }) => {
        const { state } = editor
        const $from = state.selection.$from
        if ($from.parent.type.name !== 'tableCaption') return false
        return editor
          .chain()
          .command(({ tr }) => {
            tr.setSelection(Selection.near(tr.doc.resolve($from.after()), 1))
            return true
          })
          .run()
      }
    }
  }
})

/** Insère un tableau (4 lignes, 3 colonnes, première ligne en en-tête) précédé de sa légende, après le bloc courant. */
export function insertTableWithCaption(editor: Editor, rows = 4, cols = 3): void {
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const { nodes } = state.schema
      const $from = state.selection.$from
      const pos = $from.depth >= 1 ? $from.after(1) : state.selection.to
      const row = (head: boolean): ReturnType<typeof nodes.tableRow.create> =>
        nodes.tableRow.create(
          null,
          Array.from({ length: cols }, () =>
            (head ? nodes.tableHeader : nodes.tableCell).createAndFill()
          ) as never
        )
      const table = nodes.table.create(
        null,
        Array.from({ length: rows }, (_, i) => row(i === 0))
      )
      const caption = nodes.tableCaption.create()
      tr.insert(pos, [caption, table, nodes.paragraph.create()])
      tr.setSelection(TextSelection.create(tr.doc, pos + 1))
      return true
    })
    .run()
}
