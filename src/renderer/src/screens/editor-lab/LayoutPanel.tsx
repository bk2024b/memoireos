import { useState } from 'react'
import {
  FONTS,
  PRESETS,
  normalizeSettings,
  type CaptionNumbering,
  type FontId,
  type HeadingNumbering,
  type HeadingStyle,
  type LayoutSettings
} from '@core/styles'

/** Champ numérique validé à la sortie du champ (ou sur Entrée) : on peut taper « 2 » puis « 25 » sans être bloqué. */
function Num({
  id,
  label,
  value,
  min,
  max,
  step,
  onCommit
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  step: number
  onCommit: (n: number) => void
}): React.JSX.Element {
  const [tick, setTick] = useState(0)
  const commit = (raw: string): void => {
    const n = Number(raw.replace(',', '.'))
    if (Number.isFinite(n) && n !== value) onCommit(n)
    setTick((t) => t + 1)
  }
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        key={`${value}-${tick}`}
        type="number"
        min={min}
        max={max}
        step={step}
        defaultValue={value}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  )
}

export default function LayoutPanel({
  settings,
  onChange,
  onClose
}: {
  settings: LayoutSettings
  onChange: (next: LayoutSettings) => void
  onClose: () => void
}): React.JSX.Element {
  const set = (patch: Partial<LayoutSettings>): void =>
    onChange(normalizeSettings({ ...settings, ...patch }, settings))
  const setMargin = (side: keyof LayoutSettings['marginsMm'], v: number): void =>
    set({ marginsMm: { ...settings.marginsMm, [side]: v } })
  const setHeading = (k: 'h1' | 'h2' | 'h3', patch: Partial<HeadingStyle>): void =>
    set({ headings: { ...settings.headings, [k]: { ...settings.headings[k], ...patch } } })
  const multiple = settings.lineSpacing.mode === 'multiple'

  return (
    <aside className="zpanel elab-panel" aria-label="Mise en page">
      <div className="zpanel-head">
        <strong>Mise en page</strong>
        <button onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <p className="zpanel-hint">Les réglages s’appliquent à tout le mémoire, quand tu veux.</p>

      <section className="zcard">
        <label htmlFor="lp-preset">Préréglage</label>
        <select
          id="lp-preset"
          value=""
          onChange={(e) => {
            const preset = PRESETS.find((p) => p.id === e.target.value)
            if (preset) onChange(preset.settings)
          }}
        >
          <option value="">Appliquer un préréglage…</option>
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </section>

      <section className="zcard">
        <div className="zcard-title">Marges (mm)</div>
        <div className="lp-row">
          <Num
            id="lp-mt"
            label="Haut"
            value={settings.marginsMm.top}
            min={10}
            max={60}
            step={1}
            onCommit={(n) => setMargin('top', n)}
          />
          <Num
            id="lp-mb"
            label="Bas"
            value={settings.marginsMm.bottom}
            min={10}
            max={60}
            step={1}
            onCommit={(n) => setMargin('bottom', n)}
          />
        </div>
        <div className="lp-row">
          <Num
            id="lp-ml"
            label="Gauche"
            value={settings.marginsMm.left}
            min={10}
            max={60}
            step={1}
            onCommit={(n) => setMargin('left', n)}
          />
          <Num
            id="lp-mr"
            label="Droite"
            value={settings.marginsMm.right}
            min={10}
            max={60}
            step={1}
            onCommit={(n) => setMargin('right', n)}
          />
        </div>
      </section>

      <section className="zcard">
        <div className="zcard-title">Texte</div>
        <label htmlFor="lp-font">Police</label>
        <select
          id="lp-font"
          value={settings.fontId}
          onChange={(e) => set({ fontId: e.target.value as FontId })}
        >
          {FONTS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <div className="lp-row">
          <Num
            id="lp-size"
            label="Taille (pt)"
            value={settings.fontSizePt}
            min={8}
            max={18}
            step={0.5}
            onCommit={(n) => set({ fontSizePt: n })}
          />
          <Num
            id="lp-after"
            label="Espace après (pt)"
            value={settings.paragraphAfterPt}
            min={0}
            max={36}
            step={1}
            onCommit={(n) => set({ paragraphAfterPt: n })}
          />
        </div>
        <label htmlFor="lp-mode">Interligne</label>
        <div className="lp-row">
          <select
            id="lp-mode"
            value={settings.lineSpacing.mode}
            onChange={(e) =>
              set({
                lineSpacing:
                  e.target.value === 'exact'
                    ? { mode: 'exact', value: 18 }
                    : { mode: 'multiple', value: 1.5 }
              })
            }
          >
            <option value="multiple">Multiple (comme Word)</option>
            <option value="exact">Exact (en points)</option>
          </select>
          <Num
            id="lp-ls"
            label={multiple ? 'Valeur (×)' : 'Valeur (pt)'}
            value={settings.lineSpacing.value}
            min={multiple ? 0.8 : 8}
            max={multiple ? 3 : 48}
            step={multiple ? 0.05 : 0.5}
            onCommit={(n) => set({ lineSpacing: { ...settings.lineSpacing, value: n } })}
          />
        </div>
        <div className="lp-row">
          <Num
            id="lp-ind"
            label="Retrait 1re ligne (mm)"
            value={settings.firstLineIndentMm}
            min={0}
            max={30}
            step={1}
            onCommit={(n) => set({ firstLineIndentMm: n })}
          />
        </div>
        <label className="zcheck">
          <input
            type="checkbox"
            checked={settings.justify}
            onChange={(e) => set({ justify: e.target.checked })}
          />{' '}
          Texte justifié
        </label>
      </section>

      <section className="zcard">
        <div className="zcard-title">Titres</div>
        <label htmlFor="lp-num">Numérotation automatique</label>
        <select
          id="lp-num"
          value={settings.headingNumbering}
          onChange={(e) => set({ headingNumbering: e.target.value as HeadingNumbering })}
        >
          <option value="none">Aucune</option>
          <option value="decimal">1. 1.1 1.1.1</option>
          <option value="chapter">Chapitre 1 : 1.1 1.1.1</option>
        </select>
        <label htmlFor="lp-cap">Numérotation des figures, tableaux et équations</label>
        <select
          id="lp-cap"
          value={settings.captionNumbering}
          onChange={(e) => set({ captionNumbering: e.target.value as CaptionNumbering })}
        >
          <option value="chapter">Par chapitre (2.1)</option>
          <option value="continuous">Continue (7)</option>
        </select>
        <label className="zcheck">
          <input
            type="checkbox"
            checked={settings.h1NewPage}
            onChange={(e) => set({ h1NewPage: e.target.checked })}
          />{' '}
          Chaque titre 1 commence une nouvelle page
        </label>
        {(['h1', 'h2', 'h3'] as const).map((k, i) => (
          <div key={k} style={{ marginTop: 10 }}>
            <div className="zcard-title" style={{ fontSize: 13 }}>
              Titre {i + 1}
            </div>
            <div className="lp-row">
              <Num
                id={`lp-${k}-s`}
                label="Taille (pt)"
                value={settings.headings[k].sizePt}
                min={8}
                max={40}
                step={0.5}
                onCommit={(n) => setHeading(k, { sizePt: n })}
              />
              <Num
                id={`lp-${k}-b`}
                label="Avant (pt)"
                value={settings.headings[k].spaceBeforePt}
                min={0}
                max={72}
                step={1}
                onCommit={(n) => setHeading(k, { spaceBeforePt: n })}
              />
              <Num
                id={`lp-${k}-a`}
                label="Après (pt)"
                value={settings.headings[k].spaceAfterPt}
                min={0}
                max={72}
                step={1}
                onCommit={(n) => setHeading(k, { spaceAfterPt: n })}
              />
            </div>
            <label className="zcheck">
              <input
                type="checkbox"
                checked={settings.headings[k].bold}
                onChange={(e) => setHeading(k, { bold: e.target.checked })}
              />{' '}
              Gras
              {'  '}
              <input
                type="checkbox"
                checked={settings.headings[k].italic}
                onChange={(e) => setHeading(k, { italic: e.target.checked })}
              />{' '}
              Italique
            </label>
          </div>
        ))}
      </section>
    </aside>
  )
}
