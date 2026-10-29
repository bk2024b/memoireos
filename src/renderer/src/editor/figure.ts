import { Node as TiptapNode } from '@tiptap/core'
import type { Editor } from '@tiptap/core'
import { DOMSerializer, type DOMOutputSpec } from '@tiptap/pm/model'
import { TextSelection } from '@tiptap/pm/state'
import type { MediaData } from '@shared/ipc'
import { db } from '../api/db'

export interface FigureAttrs {
  mediaId: string
  /** Largeur ÷ hauteur de l'image. */
  ratio: number
  /** Part de la largeur du texte occupée par la figure (0,1 à 1). */
  scale: number
  alt: string
}

const clampScale = (v: unknown): number => Math.min(1, Math.max(0.1, Number(v) || 0.8))
const clampRatio = (v: unknown): number => Math.max(0.05, Number(v) || 1.5)

const figureStyle = (a: FigureAttrs): string =>
  `--s:${clampScale(a.scale)};--r:${clampRatio(a.ratio)}`

/** Structure d'une figure, identique dans l'éditeur et dans la copie utilisée pour mesurer les pages. */
export function figureSpec(a: FigureAttrs): DOMOutputSpec {
  return [
    'figure',
    { class: 'fig', 'data-media': a.mediaId, style: figureStyle(a) },
    [
      'div',
      { class: 'fig-img', contenteditable: 'false' },
      ['img', { alt: a.alt || '', draggable: 'false' }]
    ],
    ['figcaption', { class: 'fig-cap' }, 0]
  ]
}

// --- Chargement des images depuis la base locale ---
const urls = new Map<string, Promise<string | null>>()

function toDataUrl(m: MediaData): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([m.bytes as BlobPart], { type: m.mime }))
  })
}

export function mediaUrl(id: string): Promise<string | null> {
  let p = urls.get(id)
  if (!p) {
    p = db
      .getMedia(id)
      .then((m) => (m ? toDataUrl(m) : null))
      .catch(() => null)
    urls.set(id, p)
  }
  return p
}

/**
 * Figure : une image et sa légende (modifiable). Le numéro « Figure 2.1 : » est calculé automatiquement.
 * L'image n'est pas stockée dans le document, seulement son identifiant : le texte reste léger et sauvegardé vite.
 */
export const Figure = TiptapNode.create({
  name: 'figure',
  group: 'block',
  content: 'inline*',
  isolating: true,
  defining: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      mediaId: { default: '' },
      ratio: { default: 1.5 },
      scale: { default: 0.8 },
      alt: { default: '' }
    }
  },
  parseHTML() {
    return [
      {
        tag: 'figure[data-media]',
        getAttrs: (el) => ({ mediaId: (el as HTMLElement).getAttribute('data-media') ?? '' })
      }
    ]
  },
  renderHTML({ node }) {
    return figureSpec(node.attrs as FigureAttrs)
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      let current = node
      const { dom, contentDOM } = DOMSerializer.renderSpec(
        document,
        figureSpec(node.attrs as FigureAttrs)
      )
      const root = dom as HTMLElement
      const img = root.querySelector('img') as HTMLImageElement
      let loaded = ''
      const load = (): void => {
        const id = String(current.attrs.mediaId)
        if (!id || id === loaded) return
        loaded = id
        void mediaUrl(id).then((url) => {
          if (url && loaded === id) img.src = url
        })
      }
      load()

      // Clic sur l'image : la figure est sélectionnée (le menu « Taille » de la barre d'outils apparaît)
      const frame = root.querySelector('.fig-img') as HTMLElement
      const grip = document.createElement('div')
      grip.className = 'fig-grip'
      grip.title = 'Glisser pour redimensionner la figure'
      frame.appendChild(grip)
      frame.addEventListener('mousedown', (e) => {
        if (e.target === grip) return
        e.preventDefault()
        const pos = getPos()
        if (typeof pos === 'number') editor.commands.setNodeSelection(pos)
      })

      // Poignée en bas à droite : on tire pour agrandir ou réduire, comme dans Word
      grip.addEventListener('mousedown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        const style = getComputedStyle(root)
        const contentW = parseFloat(style.getPropertyValue('--content-w')) || frame.offsetWidth
        const contentH = parseFloat(style.getPropertyValue('--content-h')) || 900
        const maxW = Math.min(contentW, contentH * 0.8 * clampRatio(current.attrs.ratio))
        const zoom = frame.getBoundingClientRect().width / (frame.offsetWidth || 1) || 1
        const startX = e.clientX
        const startW = frame.offsetWidth
        let scale = clampScale(current.attrs.scale)
        const move = (ev: MouseEvent): void => {
          const w = Math.min(maxW, Math.max(contentW * 0.1, startW + (ev.clientX - startX) / zoom))
          scale = Math.round((w / contentW) * 100) / 100
          root.style.setProperty('--s', String(scale))
        }
        const up = (): void => {
          window.removeEventListener('mousemove', move)
          const pos = getPos()
          if (typeof pos === 'number') {
            editor.view.dispatch(
              editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, scale })
            )
          }
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', up, { once: true })
      })

      return {
        dom: root,
        contentDOM: contentDOM as HTMLElement,
        update(updated) {
          if (updated.type !== current.type) return false
          current = updated
          root.setAttribute('style', figureStyle(updated.attrs as FigureAttrs))
          img.alt = String(updated.attrs.alt ?? '')
          load()
          return true
        },
        // Les clics sur l'image et sur la poignée sont gérés ici, pas par l'éditeur de texte
        stopEvent: (event) => frame.contains(event.target as Node),
        // Seule la légende est modifiable : les changements de l'image ne concernent pas l'éditeur
        ignoreMutation: (mutation) => !(contentDOM as HTMLElement).contains(mutation.target)
      }
    }
  },
  addKeyboardShortcuts() {
    return {
      // Entrée dans une légende : on continue à écrire dans un nouveau paragraphe après la figure
      Enter: ({ editor }) => {
        const { state } = editor
        const $from = state.selection.$from
        let depth = $from.depth
        while (depth > 0 && $from.node(depth).type.name !== 'figure') depth--
        if (depth === 0) return false
        const pos = $from.after(depth)
        return editor
          .chain()
          .command(({ tr }) => {
            tr.insert(pos, state.schema.nodes.paragraph.create())
            tr.setSelection(TextSelection.create(tr.doc, pos + 1))
            return true
          })
          .run()
      }
    }
  }
})

/** Ligne d'une table des matières ou d'une liste des figures (régénérée automatiquement, non modifiable à la main). */
export const TocEntry = TiptapNode.create({
  name: 'tocEntry',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      kind: { default: 'toc' },
      level: { default: 1 },
      label: { default: '' },
      text: { default: '' },
      page: { default: '' }
    }
  },
  parseHTML() {
    return [{ tag: 'p[data-toc-entry]' }]
  },
  renderHTML({ node }) {
    const a = node.attrs as {
      kind: string
      level: number
      label: string
      text: string
      page: string
    }
    return [
      'p',
      { class: `toc-entry toc-l${a.level}`, 'data-toc-entry': a.kind },
      ['span', { class: 'te-title' }, a.label ? `${a.label}\u00a0${a.text}` : a.text],
      ['span', { class: 'te-dots' }],
      ['span', { class: 'te-page' }, a.page]
    ]
  }
})

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
export const isImageFile = (f: File): boolean => IMAGE_TYPES.includes(f.type)

/** Enregistre une image dans la base locale puis insère une figure (avec sa légende à compléter) après le bloc courant. */
export async function insertImageFile(editor: Editor, file: File): Promise<void> {
  if (!isImageFile(file))
    throw new Error('Format d’image non pris en charge (PNG, JPEG, GIF ou WebP).')
  const bitmap = await createImageBitmap(file)
  const { width, height } = bitmap
  bitmap.close()
  const info = await db.addMedia(new Uint8Array(await file.arrayBuffer()), file.type, width, height)
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const $from = state.selection.$from
      const pos = $from.depth >= 1 ? $from.after(1) : state.selection.to
      const figure = state.schema.nodes.figure.create({
        mediaId: info.id,
        ratio: width / height,
        scale: width >= height ? 0.8 : 0.5
      })
      tr.insert(pos, [figure, state.schema.nodes.paragraph.create()])
      tr.setSelection(TextSelection.create(tr.doc, pos + 1))
      return true
    })
    .run()
}
