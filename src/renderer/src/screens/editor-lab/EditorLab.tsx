import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import type { Editor, JSONContent } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TextSelection } from '@tiptap/pm/state'
import { demoContent } from '../../editor/demoContent'
import { captionClass, geometryFor, numberingClass, typographyVars } from '../../editor/geometry'
import { Figure, TocEntry, insertImageFile, isImageFile } from '../../editor/figure'
import { regenerateLists } from '../../editor/lists'
import {
  Equation,
  insertEquation,
  preloadMathFonts,
  renderMathIn,
  type EquationAttrs
} from '../../editor/math'
import { TableCaption, insertTableWithCaption, tableExtensions } from '../../editor/table'
import EquationDialog, { type EquationDraft } from './EquationDialog'
import { computeSpecs, type LayoutResult } from '../../editor/layoutSpecs'
import type { BlockCache } from '../../editor/measure'
import { PageBreaks, pageBreaksKey } from '../../editor/pageBreaksExtension'
import {
  DocLayout,
  EnsureFirstZone,
  HeadingNumbered,
  PageBreak,
  PageFlags,
  ZoneBreak
} from '../../editor/structure'
import { normalizeSettings, type LayoutSettings } from '@core/styles'
import LayoutPanel from './LayoutPanel'
import ZonePanel from './ZonePanel'
import './EditorLab.css'

export interface EditorLabProps {
  /** Document de départ (JSON ou HTML). Sans valeur : texte d'essai. */
  content?: JSONContent | string
  /** Texte de l'en-tête (thème) et du pied de page (étudiants · établissement). */
  meta?: { title: string; footer: string }
  /** Appelé une fois l'éditeur prêt. */
  onEditor?: (editor: Editor) => void
  /** Appelé à chaque modification du document. */
  onDirty?: () => void
  /** Remplace le titre à gauche de la barre d'outils. */
  toolbarStart?: React.ReactNode
}

export default function EditorLab({
  content,
  meta,
  onEditor,
  onDirty,
  toolbarStart
}: EditorLabProps): React.JSX.Element {
  const onDirtyRef = useRef(onDirty)
  const onEditorRef = useRef(onEditor)
  useEffect(() => {
    onDirtyRef.current = onDirty
    onEditorRef.current = onEditor
  })
  const measureRef = useRef<HTMLDivElement>(null)
  const cache = useRef<BlockCache>(new Map())
  const timer = useRef<number | undefined>(undefined)
  const [layout, setLayout] = useState<LayoutResult | null>(null)
  const [panel, setPanel] = useState<'layout' | 'zones' | null>(null)
  const lastSettings = useRef('')
  const editorRef = useRef<Editor | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  const [eqDialog, setEqDialog] = useState<{ pos: number | null; draft: EquationDraft } | null>(
    null
  )
  const [guides, setGuides] = useState(true)
  const [zoom, setZoom] = useState(0.8)
  const [, rerender] = useReducer((n: number) => n + 1, 0)

  const addImages = useCallback((files: File[]): void => {
    const target = editorRef.current
    if (!target) return
    void (async () => {
      setNotice('')
      for (const file of files) {
        try {
          await insertImageFile(target, file)
        } catch (e) {
          setNotice(e instanceof Error ? e.message : 'Image non insérée.')
        }
      }
    })()
  }, [])

  const openEquation = useCallback((pos: number, attrs: EquationAttrs): void => {
    setEqDialog({
      pos,
      draft: { latex: String(attrs.latex ?? ''), numbered: attrs.numbered !== false }
    })
  }, [])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        blockquote: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        hardBreak: false,
        strike: false
      }),
      PageBreaks,
      ZoneBreak,
      PageBreak,
      PageFlags,
      HeadingNumbered,
      Figure,
      TocEntry,
      ...tableExtensions,
      TableCaption,
      Equation.configure({ onEdit: openEquation }),
      DocLayout,
      EnsureFirstZone
    ],
    content: content ?? demoContent(),
    editorProps: {
      attributes: { class: 'flow', lang: 'fr', spellcheck: 'true' },
      // Coller ou glisser une image dans le texte crée une figure
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter(isImageFile)
        if (files.length === 0) return false
        addImages(files)
        return true
      },
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []).filter(isImageFile)
        if (files.length === 0) return false
        event.preventDefault()
        addImages(files)
        return true
      }
    }
  })

  const relayout = useCallback((): void => {
    const root = measureRef.current
    if (!editor || editor.isDestroyed || !root) return
    const settings = normalizeSettings(editor.state.doc.attrs.layout)
    const key = JSON.stringify(settings)
    if (key !== lastSettings.current) {
      cache.current.clear()
      lastSettings.current = key
    }
    root.innerHTML = editor.getHTML()
    renderMathIn(root)
    const result = computeSpecs(
      editor.state.doc,
      root,
      cache.current,
      geometryFor(settings),
      settings
    )
    if (!result) return
    // Tables des matières et listes des figures : mises à jour avec les nouveaux numéros de page.
    // Si elles changent, une nouvelle passe de mise en page suit automatiquement.
    const refresh = regenerateLists(
      editor.state,
      result.outline,
      (id) => result.pageLabels.get(id) ?? ''
    )
    if (refresh) {
      editor.view.dispatch(refresh.setMeta('addToHistory', false))
      return
    }
    editor.view.dispatch(
      editor.state.tr.setMeta(pageBreaksKey, result.specs).setMeta('addToHistory', false)
    )
    setLayout(result)
  }, [editor])

  useEffect(() => {
    editorRef.current = editor
  }, [editor])

  useEffect(() => {
    if (!editor) return
    const schedule = (): void => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(relayout, 120)
    }
    editor.on('update', schedule)
    const notify = (): void => onDirtyRef.current?.()
    editor.on('update', notify)
    onEditorRef.current?.(editor)
    editor.on('transaction', rerender)
    void preloadMathFonts()
      .then(() => document.fonts.ready)
      .then(relayout)
    document.fonts.addEventListener('loadingdone', schedule)
    return () => {
      document.fonts.removeEventListener('loadingdone', schedule)
      editor.off('update', schedule)
      editor.off('update', notify)
      editor.off('transaction', rerender)
      window.clearTimeout(timer.current)
    }
  }, [editor, relayout])

  const settings = normalizeSettings(editor?.state.doc.attrs.layout)
  const geom = geometryFor(settings)
  const vars = typographyVars(settings, geom)
  const applySettings = (next: LayoutSettings): void => {
    if (editor) editor.view.dispatch(editor.state.tr.setDocAttribute('layout', next))
  }
  const pageCount = Math.max(1, layout?.pages.length ?? 1)
  const sheetH = pageCount * geom.pageH + (pageCount - 1) * geom.gap

  /** Insère des repères après le bloc où se trouve le curseur, suivis d'un paragraphe vide pour continuer à écrire. */
  const insertAfterBlock = (nodes: string[]): void => {
    editor
      ?.chain()
      .focus()
      .command(({ tr, state }) => {
        const $from = state.selection.$from
        const pos = $from.depth >= 1 ? $from.after(1) : state.selection.to
        const created = [
          ...nodes.map((n) => state.schema.nodes[n].create()),
          state.schema.nodes.paragraph.create()
        ]
        tr.insert(pos, created)
        const end = pos + created.reduce((sum, n) => sum + n.nodeSize, 0)
        tr.setSelection(TextSelection.create(tr.doc, end - 1))
        return true
      })
      .run()
  }

  /** Nouvelle zone : commence au début du bloc où se trouve le curseur. */
  const insertZone = (): void => {
    editor
      ?.chain()
      .focus()
      .command(({ tr, state }) => {
        const $from = state.selection.$from
        const pos = $from.depth >= 1 ? $from.before(1) : state.selection.from
        tr.insert(
          pos,
          state.schema.nodes.zoneBreak.create({
            name: 'Nouvelle zone',
            numbering: 'arabic',
            start: null
          })
        )
        return true
      })
      .run()
    setPanel('zones')
  }

  const blockAtCursor = (): {
    pos: number
    hidden: boolean
    heading: boolean
    numbered: boolean
    inToc: boolean
  } | null => {
    if (!editor) return null
    const $from = editor.state.selection.$from
    if ($from.depth < 1) return null
    const pos = $from.before(1)
    const node = editor.state.doc.nodeAt(pos)
    if (!node || (node.type.name !== 'paragraph' && node.type.name !== 'heading')) return null
    return {
      pos,
      hidden: Boolean(node.attrs.hideNumber),
      heading: node.type.name === 'heading',
      numbered: node.attrs.numbered !== false,
      inToc: node.attrs.inToc !== false
    }
  }
  const cursorBlock = blockAtCursor()
  const toggleHideNumber = (): void => {
    editor
      ?.chain()
      .focus()
      .command(({ tr, state }) => {
        const info = blockAtCursor()
        if (!info) return false
        const node = state.doc.nodeAt(info.pos)
        if (!node) return false
        tr.setNodeMarkup(info.pos, undefined, { ...node.attrs, hideNumber: !info.hidden })
        return true
      })
      .run()
  }
  const insertList = (kind: 'toc' | 'lof' | 'lot'): void => {
    editor
      ?.chain()
      .focus()
      .command(({ tr, state }) => {
        const $from = state.selection.$from
        const pos = $from.depth >= 1 ? $from.after(1) : state.selection.to
        tr.insert(pos, [
          state.schema.nodes.tocEntry.create({
            kind,
            text: 'Mise à jour…'
          }),
          state.schema.nodes.paragraph.create()
        ])
        return true
      })
      .run()
  }
  const figureAtCursor = (): { pos: number; scale: number } | null => {
    if (!editor) return null
    const sel = editor.state.selection
    for (let d = sel.$from.depth; d > 0; d--) {
      const n = sel.$from.node(d)
      if (n.type.name === 'figure')
        return { pos: sel.$from.before(d), scale: Number(n.attrs.scale) }
    }
    const direct = (sel as { node?: { type: { name: string }; attrs: { scale: number } } }).node
    if (direct?.type.name === 'figure') return { pos: sel.from, scale: Number(direct.attrs.scale) }
    return null
  }
  const figureNow = figureAtCursor()
  const selectedEquation = ((): { pos: number; attrs: EquationAttrs } | null => {
    if (!editor) return null
    const sel = editor.state.selection as {
      node?: { type: { name: string }; attrs: EquationAttrs }
      from: number
    }
    return sel.node?.type.name === 'equation' ? { pos: sel.from, attrs: sel.node.attrs } : null
  })()
  const saveEquation = (draft: EquationDraft): void => {
    if (!editor || !eqDialog) return
    if (eqDialog.pos === null) {
      insertEquation(editor, draft)
    } else {
      const pos = eqDialog.pos
      editor
        .chain()
        .command(({ tr, state }) => {
          const node = state.doc.nodeAt(pos)
          if (!node) return false
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...draft })
          return true
        })
        .run()
    }
    setEqDialog(null)
    editor.commands.focus()
  }
  const setFigureScale = (scale: number): void => {
    editor
      ?.chain()
      .command(({ tr, state }) => {
        const info = figureAtCursor()
        const node = info ? state.doc.nodeAt(info.pos) : null
        if (!info || !node) return false
        tr.setNodeMarkup(info.pos, undefined, { ...node.attrs, scale })
        return true
      })
      .run()
  }
  const toggleInToc = (): void => {
    editor
      ?.chain()
      .focus()
      .command(({ tr, state }) => {
        const info = blockAtCursor()
        if (!info || !info.heading) return false
        const node = state.doc.nodeAt(info.pos)
        if (!node) return false
        tr.setNodeMarkup(info.pos, undefined, { ...node.attrs, inToc: node.attrs.inToc === false })
        return true
      })
      .run()
  }
  const toggleNumbered = (): void => {
    editor
      ?.chain()
      .focus()
      .command(({ tr, state }) => {
        const info = blockAtCursor()
        if (!info || !info.heading) return false
        const node = state.doc.nodeAt(info.pos)
        if (!node) return false
        tr.setNodeMarkup(info.pos, undefined, { ...node.attrs, numbered: !info.numbered })
        return true
      })
      .run()
  }
  const active = (name: string, attrs?: Record<string, unknown>): string =>
    editor?.isActive(name, attrs) ? 'on' : ''

  return (
    <div className={`elab${panel ? ' with-panel' : ''}`}>
      <div className="elab-bar">
        {toolbarStart ?? <strong>Éditeur paginé</strong>}
        <span>
          {pageCount} page{pageCount > 1 ? 's' : ''}
        </span>
        <button
          className={active('bold')}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          Gras
        </button>
        <button
          className={active('italic')}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          Italique
        </button>
        <button
          className={active('heading', { level: 1 })}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          Titre 1
        </button>
        <button
          className={active('heading', { level: 2 })}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          Titre 2
        </button>
        <button
          className={active('heading', { level: 3 })}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          Titre 3
        </button>
        <button onClick={() => editor?.chain().focus().setParagraph().run()}>Paragraphe</button>
        {cursorBlock?.heading && (
          <button
            className={cursorBlock.numbered ? 'on' : ''}
            onClick={toggleNumbered}
            title="Les titres numérotés reçoivent un numéro automatique (réglé dans « Mise en page »)"
          >
            {cursorBlock.numbered ? 'Titre numéroté ✓' : 'Titre sans numéro'}
          </button>
        )}
        {cursorBlock?.heading && (
          <button
            className={cursorBlock.inToc ? 'on' : ''}
            onClick={toggleInToc}
            title="Ce titre apparaît-il dans la table des matières ?"
          >
            {cursorBlock.inToc ? 'Dans la table des matières ✓' : 'Hors table des matières'}
          </button>
        )}
        <span style={{ width: 1, height: 22, background: '#d9d4c8' }} />
        <button onClick={() => fileInput.current?.click()}>Figure…</button>
        {figureNow && (
          <label>
            Taille{' '}
            <select
              value={String(Math.round(figureNow.scale * 100))}
              onChange={(e) => setFigureScale(Number(e.target.value) / 100)}
            >
              {[100, 90, 80, 70, 60, 50, 40, 30, 20].map((n) => (
                <option key={n} value={n}>
                  {n} %
                </option>
              ))}
            </select>
          </label>
        )}
        <button onClick={() => insertList('toc')}>Table des matières</button>
        <button onClick={() => insertList('lof')}>Liste des figures</button>
        <button onClick={() => insertList('lot')}>Liste des tableaux</button>
        <button onClick={() => setEqDialog({ pos: null, draft: { latex: '', numbered: true } })}>
          Équation
        </button>
        {selectedEquation !== null && (
          <button onClick={() => openEquation(selectedEquation.pos, selectedEquation.attrs)}>
            Modifier l’équation
          </button>
        )}
        <span style={{ width: 1, height: 22, background: '#d9d4c8' }} />
        <button onClick={() => insertTableWithCaption(editor as Editor)} disabled={!editor}>
          Tableau
        </button>
        {editor?.isActive('table') && (
          <>
            <button onClick={() => editor.chain().focus().addRowAfter().run()}>+ Ligne</button>
            <button onClick={() => editor.chain().focus().deleteRow().run()}>− Ligne</button>
            <button onClick={() => editor.chain().focus().addColumnAfter().run()}>+ Colonne</button>
            <button onClick={() => editor.chain().focus().deleteColumn().run()}>− Colonne</button>
            <button onClick={() => editor.chain().focus().toggleHeaderRow().run()}>
              Ligne d’en-tête
            </button>
            <button onClick={() => editor.chain().focus().deleteTable().run()}>
              Supprimer le tableau
            </button>
          </>
        )}
        {notice && (
          <span role="alert" style={{ color: '#b91c1c' }}>
            {notice}
          </span>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          multiple
          hidden
          onChange={(e) => {
            addImages(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <span style={{ width: 1, height: 22, background: '#d9d4c8' }} />
        <button onClick={() => insertAfterBlock(['pageBreak'])}>Saut de page</button>
        <button onClick={() => insertAfterBlock(['pageBreak', 'pageBreak'])}>Page blanche</button>
        <button onClick={insertZone}>Nouvelle zone</button>
        <button
          className={cursorBlock?.hidden ? 'on' : ''}
          disabled={!cursorBlock}
          onClick={toggleHideNumber}
          title="La page où commence ce paragraphe est comptée, mais son numéro n'est pas affiché"
        >
          {cursorBlock?.hidden ? 'Numéro masqué ✓' : 'Masquer le n° de cette page'}
        </button>
        <button
          className={panel === 'layout' ? 'on' : ''}
          onClick={() => setPanel((v) => (v === 'layout' ? null : 'layout'))}
        >
          Mise en page
        </button>
        <button
          className={panel === 'zones' ? 'on' : ''}
          onClick={() => setPanel((v) => (v === 'zones' ? null : 'zones'))}
        >
          Pages et numérotation
        </button>
        <label>
          <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />{' '}
          Repères
        </label>
        <label>
          Zoom{' '}
          <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
            <option value={0.5}>50 %</option>
            <option value={0.8}>80 %</option>
            <option value={1}>100 %</option>
          </select>
        </label>
        <button onClick={relayout}>Recalculer</button>
      </div>

      <div className="sheet-wrap" style={{ width: geom.pageW * zoom, height: sheetH * zoom }}>
        <div
          className="sheet"
          style={{ width: geom.pageW, height: sheetH, transform: `scale(${zoom})` }}
        >
          {Array.from({ length: pageCount }, (_, i) => {
            const top = i * (geom.pageH + geom.gap)
            return (
              <div key={i} className="bgpage" style={{ top, height: geom.pageH }}>
                <div
                  className="bg-hf bg-head"
                  style={{ left: geom.marginLeft, width: geom.contentW, top: geom.headerFooter }}
                >
                  {meta?.title || 'Thème du mémoire'}
                </div>
                {guides && (
                  <div
                    className="guide"
                    style={{
                      left: geom.marginLeft,
                      top: geom.marginTop,
                      width: geom.contentW,
                      height: geom.contentH
                    }}
                  />
                )}
                <div
                  className="bg-hf bg-foot"
                  style={{ left: geom.marginLeft, width: geom.contentW, bottom: geom.headerFooter }}
                >
                  <span>{meta?.footer || 'Nom Prénom · Établissement'}</span>
                  {layout?.pages[i]?.hidden ? (
                    <span className="bg-hidden">numéro masqué</span>
                  ) : (
                    <span>{layout?.pages[i]?.label ?? ''}</span>
                  )}
                </div>
              </div>
            )
          })}
          <div
            className={`editor-layer ${numberingClass(settings)} ${captionClass(settings)}`}
            style={
              {
                ...vars,
                width: geom.pageW,
                padding: `${geom.marginTop}px ${geom.marginRight}px ${geom.marginBottom}px ${geom.marginLeft}px`,
                '--flow-min': `${sheetH - geom.marginTop - geom.marginBottom}px`
              } as React.CSSProperties
            }
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {panel === 'zones' && editor && layout && (
        <ZonePanel editor={editor} zones={layout.zones} onClose={() => setPanel(null)} />
      )}
      {eqDialog && (
        <EquationDialog
          initial={eqDialog.draft}
          isNew={eqDialog.pos === null}
          onSave={saveEquation}
          onCancel={() => setEqDialog(null)}
        />
      )}
      {panel === 'layout' && editor && (
        <LayoutPanel settings={settings} onChange={applySettings} onClose={() => setPanel(null)} />
      )}

      <div
        className={`elab-measure ${numberingClass(settings)} ${captionClass(settings)}`}
        style={{ ...vars, width: geom.contentW }}
        aria-hidden="true"
      >
        <div ref={measureRef} className="flow" />
      </div>
    </div>
  )
}
