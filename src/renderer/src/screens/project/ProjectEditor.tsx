import { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/core'
import type { OpenEdition } from '@shared/ipc'
import { db } from '../../api/db'
import { useAutosave, type SaveState } from '../../hooks/useAutosave'
import EditorLab from '../editor-lab/EditorLab'

function statusText(s: SaveState): { text: string; color: string } {
  switch (s.kind) {
    case 'saved':
      return {
        text: s.at
          ? `Enregistré sur cet ordinateur · ${s.at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
          : 'Enregistré sur cet ordinateur',
        color: '#15803d'
      }
    case 'dirty':
      return { text: 'Modifications en cours…', color: '#92400e' }
    case 'saving':
      return { text: 'Enregistrement…', color: '#92400e' }
    case 'error':
      return { text: 'Échec de l’enregistrement — nouvelle tentative…', color: '#b91c1c' }
  }
}

function Loaded({
  edition,
  onBack
}: {
  edition: OpenEdition
  onBack: () => void
}): React.JSX.Element {
  const editorRef = useRef<Editor | null>(null)
  const { state, markDirty, flush } = useAutosave(edition.editionId, () =>
    editorRef.current ? JSON.stringify(editorRef.current.getJSON()) : null
  )
  const status = statusText(state)

  const back = async (): Promise<void> => {
    const ok = await flush()
    if (
      ok ||
      window.confirm(
        'Le dernier enregistrement a échoué. Quitter quand même ? Les dernières modifications risquent d’être perdues.'
      )
    ) {
      onBack()
    }
  }

  const footer = [edition.students.join(', '), edition.institution].filter(Boolean).join(' · ')
  return (
    <EditorLab
      content={JSON.parse(edition.content)}
      meta={{ title: edition.title, footer }}
      onEditor={(e) => (editorRef.current = e)}
      onDirty={markDirty}
      toolbarStart={
        <>
          <button onClick={() => void back()}>← Mes mémoires</button>
          <strong>{edition.title || 'Sans titre'}</strong>
          <span style={{ color: status.color, fontSize: 13 }} role="status">
            {status.text}
          </span>
        </>
      }
    />
  )
}

export default function ProjectEditor({
  editionId,
  onBack
}: {
  editionId: string
  onBack: () => void
}): React.JSX.Element {
  const [edition, setEdition] = useState<OpenEdition | null | undefined>(undefined)
  useEffect(() => {
    void db.openEdition(editionId).then(setEdition)
  }, [editionId])

  if (edition === undefined) return <p style={{ padding: 24 }}>Chargement…</p>
  if (edition === null) {
    return (
      <div style={{ padding: 24 }}>
        <p>Ce mémoire est introuvable.</p>
        <button onClick={onBack}>← Mes mémoires</button>
      </div>
    )
  }
  return <Loaded edition={edition} onBack={onBack} />
}
