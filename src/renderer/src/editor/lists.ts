import type { EditorState, Transaction } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import { generateEntries, type ListKind, type Outline } from '@core/numbering'

interface Run {
  kind: ListKind
  from: number
  to: number
  nodes: PMNode[]
}

const sameEntry = (a: Record<string, unknown>, b: Record<string, unknown>): boolean =>
  ['kind', 'level', 'label', 'text', 'page'].every((k) => a[k] === b[k])

/**
 * Met à jour les tables des matières et listes des figures du document (suites de lignes consécutives).
 * Renvoie null si tout est déjà à jour.
 */
export function regenerateLists(
  state: EditorState,
  outline: Outline,
  pageOf: (id: string) => string
): Transaction | null {
  const runs: Run[] = []
  let current: Run | null = null
  state.doc.forEach((node, offset) => {
    if (node.type.name !== 'tocEntry') {
      current = null
      return
    }
    const kind = node.attrs.kind as ListKind
    if (current && current.kind === kind) {
      current.to = offset + node.nodeSize
      current.nodes.push(node)
    } else {
      current = { kind, from: offset, to: offset + node.nodeSize, nodes: [node] }
      runs.push(current)
    }
  })
  if (runs.length === 0) return null

  const tr = state.tr
  let changed = false
  // De la dernière à la première : les positions des listes précédentes restent valables
  for (const run of runs.reverse()) {
    const wanted = generateEntries(run.kind, outline, pageOf)
    const same =
      wanted.length === run.nodes.length &&
      wanted.every((e, i) => sameEntry(e as unknown as Record<string, unknown>, run.nodes[i].attrs))
    if (same) continue
    tr.replaceWith(
      run.from,
      run.to,
      wanted.map((e) => state.schema.nodes.tocEntry.create(e))
    )
    changed = true
  }
  return changed ? tr : null
}
