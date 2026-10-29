import { useEffect, useMemo, useRef, useState } from 'react'
import katex from 'katex'
import { PALETTE } from '../../editor/mathPalette'

export interface EquationDraft {
  latex: string
  numbered: boolean
}

/** Éditeur d'équation : palette de boutons, texte LaTeX et aperçu en direct. */
export default function EquationDialog({
  initial,
  isNew,
  onSave,
  onCancel
}: {
  initial: EquationDraft
  isNew: boolean
  onSave: (draft: EquationDraft) => void
  onCancel: () => void
}): React.JSX.Element {
  const [latex, setLatex] = useState(initial.latex)
  const [numbered, setNumbered] = useState(initial.numbered)
  const [group, setGroup] = useState(0)
  const area = useRef<HTMLTextAreaElement>(null)
  const preview = useRef<HTMLDivElement>(null)

  useEffect(() => {
    area.current?.focus()
  }, [])

  const error = useMemo(() => {
    if (!latex.trim()) return ''
    try {
      katex.renderToString(latex, {
        displayMode: true,
        throwOnError: true,
        output: 'html',
        strict: 'ignore',
        trust: false
      })
      return ''
    } catch (e) {
      return e instanceof Error ? e.message.replace(/^KaTeX parse error: /, '') : 'Formule invalide'
    }
  }, [latex])

  useEffect(() => {
    const el = preview.current
    if (!el) return
    el.textContent = ''
    if (latex.trim() && !error) {
      katex.render(latex, el, {
        displayMode: true,
        throwOnError: false,
        output: 'html',
        strict: 'ignore',
        trust: false
      })
    }
  }, [latex, error])

  const insert = (snippet: string): void => {
    const ta = area.current
    const caret = snippet.indexOf('§')
    const text = snippet.replace('§', '')
    const start = ta?.selectionStart ?? latex.length
    const end = ta?.selectionEnd ?? latex.length
    const next = latex.slice(0, start) + text + latex.slice(end)
    setLatex(next)
    const at = start + (caret >= 0 ? caret : text.length)
    requestAnimationFrame(() => {
      ta?.focus()
      ta?.setSelectionRange(at, at)
    })
  }

  return (
    <div className="eqd-overlay" role="presentation">
      <div
        className="eqd"
        role="dialog"
        aria-modal="true"
        aria-labelledby="eqd-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel()
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !error)
            onSave({ latex: latex.trim(), numbered })
        }}
      >
        <h2 id="eqd-title">{isNew ? 'Nouvelle équation' : 'Modifier l’équation'}</h2>

        <div className="eqd-tabs" role="tablist">
          {PALETTE.map((g, i) => (
            <button
              key={g.name}
              role="tab"
              aria-selected={i === group}
              className={i === group ? 'on' : ''}
              onClick={() => setGroup(i)}
            >
              {g.name}
            </button>
          ))}
        </div>
        <div className="eqd-palette">
          {PALETTE[group].items.map((it) => (
            <button key={it.latex + it.label} title={it.title} onClick={() => insert(it.latex)}>
              {it.label}
            </button>
          ))}
        </div>

        <label htmlFor="eqd-latex">Formule (écriture LaTeX, complétée par les boutons)</label>
        <textarea
          id="eqd-latex"
          ref={area}
          value={latex}
          rows={3}
          spellCheck={false}
          onChange={(e) => setLatex(e.target.value)}
          placeholder="Ex. : U = R \cdot I"
        />

        <div className="eqd-preview" aria-label="Aperçu">
          <div ref={preview} />
          {!latex.trim() && <span className="eqd-hint">L’aperçu apparaît ici.</span>}
        </div>
        {error && (
          <div className="eqd-error" role="alert">
            {error}
          </div>
        )}

        <label className="eqd-check">
          <input
            type="checkbox"
            checked={numbered}
            onChange={(e) => setNumbered(e.target.checked)}
          />{' '}
          Numéroter cette équation
        </label>
        <div className="eqd-actions">
          <button onClick={onCancel}>Annuler</button>
          <button
            className="primary"
            disabled={!!error || !latex.trim()}
            onClick={() => onSave({ latex: latex.trim(), numbered })}
          >
            {isNew ? 'Insérer' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  )
}
