import type { Editor } from '@tiptap/core'
import { formatPageNumber, type NumberStyle } from '@core/numbering'
import type { ZoneSummary } from '../../editor/layoutSpecs'
import type { ZoneAttrs } from '../../editor/structure'

/** Change les réglages d'une zone (sans reprendre le focus de l'éditeur, pour ne pas interrompre la saisie). */
function patchZone(editor: Editor, pos: number, patch: Partial<ZoneAttrs>): void {
  editor
    .chain()
    .command(({ tr }) => {
      const node = tr.doc.nodeAt(pos)
      if (!node || node.type.name !== 'zoneBreak') return false
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch })
      return true
    })
    .run()
}

function removeZone(editor: Editor, pos: number): void {
  editor
    .chain()
    .command(({ tr }) => {
      const node = tr.doc.nodeAt(pos)
      if (!node || node.type.name !== 'zoneBreak') return false
      tr.delete(pos, pos + node.nodeSize)
      return true
    })
    .run()
}

const range = (z: ZoneSummary): string => {
  if (z.pageCount === 0) return 'aucune page'
  if (z.attrs.numbering === 'none')
    return `${z.pageCount} page${z.pageCount > 1 ? 's' : ''}, sans numéro`
  const a = formatPageNumber(z.firstNumber, z.attrs.numbering)
  const b = formatPageNumber(z.lastNumber, z.attrs.numbering)
  return `${z.pageCount} page${z.pageCount > 1 ? 's' : ''} : ${a === b ? a : `${a} à ${b}`}`
}

export default function ZonePanel({
  editor,
  zones,
  onClose
}: {
  editor: Editor
  zones: ZoneSummary[]
  onClose: () => void
}): React.JSX.Element {
  return (
    <aside className="zpanel" aria-label="Pages et numérotation">
      <div className="zpanel-head">
        <strong>Pages et numérotation</strong>
        <button onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <p className="zpanel-hint">
        Chaque zone commence sur une nouvelle page et a sa propre numérotation. Place le curseur au
        début du texte concerné, puis utilise « Nouvelle zone » dans la barre d’outils.
      </p>
      {zones.map((z) => {
        const editable = z.pos !== null
        const pos = z.pos ?? 0
        return (
          <section key={z.index} className="zcard">
            <div className="zcard-title">
              <span>Zone {z.index + 1}</span>
              <span className="zcard-range">{range(z)}</span>
            </div>
            <label htmlFor={`zn-${z.index}`}>Nom</label>
            <input
              id={`zn-${z.index}`}
              value={z.attrs.name}
              disabled={!editable}
              onChange={(e) => patchZone(editor, pos, { name: e.target.value })}
            />
            <label htmlFor={`zs-${z.index}`}>Numérotation des pages</label>
            <select
              id={`zs-${z.index}`}
              value={z.attrs.numbering}
              disabled={!editable}
              onChange={(e) => patchZone(editor, pos, { numbering: e.target.value as NumberStyle })}
            >
              <option value="roman">Chiffres romains (i, ii, iii…)</option>
              <option value="arabic">Chiffres arabes (1, 2, 3…)</option>
              <option value="none">Pas de numéro</option>
            </select>
            {z.attrs.numbering !== 'none' && (
              <>
                <label htmlFor={`zst-${z.index}`}>Première page de la zone</label>
                <select
                  id={`zst-${z.index}`}
                  value={z.attrs.start === null ? 'continue' : 'start'}
                  disabled={!editable || z.index === 0}
                  onChange={(e) =>
                    patchZone(editor, pos, { start: e.target.value === 'continue' ? null : 1 })
                  }
                >
                  <option value="start">Recommencer à un numéro</option>
                  {z.index > 0 && <option value="continue">Poursuivre la zone précédente</option>}
                </select>
                {z.attrs.start !== null && (
                  <input
                    type="number"
                    min={1}
                    aria-label="Numéro de départ"
                    value={z.attrs.start}
                    disabled={!editable}
                    onChange={(e) =>
                      patchZone(editor, pos, {
                        start: Math.max(1, Math.floor(Number(e.target.value)) || 1)
                      })
                    }
                  />
                )}
                <label className="zcheck">
                  <input
                    type="checkbox"
                    checked={z.attrs.hideFirstPage}
                    disabled={!editable}
                    onChange={(e) => patchZone(editor, pos, { hideFirstPage: e.target.checked })}
                  />{' '}
                  Ne pas afficher le numéro de la première page (comptée quand même)
                </label>
              </>
            )}
            {editable && z.index > 0 && (
              <button className="zdel" onClick={() => removeZone(editor, pos)}>
                Supprimer cette zone
              </button>
            )}
          </section>
        )
      })}
    </aside>
  )
}
