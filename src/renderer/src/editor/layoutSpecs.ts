import type { Node as PMNode } from '@tiptap/pm/model'
import {
  computeBreaks,
  layoutDocument,
  type LaidOutPage,
  type PaginationBlock,
  type ZoneInput
} from '@core/pagination'
import type { Geometry, LayoutSettings } from '@core/styles'
import { measureBlock, type BlockCache } from './measure'
import type { BreakSpec } from './pageBreaksExtension'
import { buildOutline, formatPageNumber, type Outline, type OutlineEvent } from '@core/numbering'
import { DEFAULT_ZONE, type ZoneAttrs } from './structure'

export interface ZoneSummary {
  index: number
  /** Position du repère de zone dans le document (null : zone implicite, sans repère). */
  pos: number | null
  attrs: ZoneAttrs
  pageCount: number
  /** Numéros comptés de la première et de la dernière page de la zone. */
  firstNumber: number
  lastNumber: number
}

export interface LayoutResult {
  specs: BreakSpec[]
  pages: LaidOutPage[]
  zones: ZoneSummary[]
  /** Titres et figures numérotés du document. */
  outline: Outline
  /** Numéro de page affiché pour chaque titre / figure (clé : identifiant du bloc). */
  pageLabels: Map<string, string>
}

interface ZoneDraft {
  attrs: ZoneAttrs
  pos: number | null
  blocks: PaginationBlock[]
  hidden: Set<string>
}

/**
 * Calcule la pagination du document (zones, sauts de page, numéros) et les espaces à insérer dans l'éditeur.
 * `root` contient une copie du document (même mise en forme, hors de l'écran) pour mesurer les blocs.
 */
export function computeSpecs(
  doc: PMNode,
  root: HTMLElement,
  cache: BlockCache,
  geom: Geometry,
  settings: LayoutSettings
): LayoutResult | null {
  const children = Array.from(root.children) as HTMLElement[]
  if (children.length !== doc.childCount) return null

  const all: PaginationBlock[] = []
  const offsets: number[] = []
  const starts: number[][] = []
  const sizes: number[] = []
  const drafts: ZoneDraft[] = []
  const events: OutlineEvent[] = []
  /** Tableaux : position de chaque ligne dans le document, présence d'un en-tête. */
  const tables = new Map<
    number,
    { rowPos: number[]; hasHeader: boolean; cols: number; headerHtml: string }
  >()

  doc.forEach((node, offset, index) => {
    const type = node.type.name
    const id = String(index)
    offsets.push(offset)
    sizes.push(node.content.size)

    if (type === 'zoneBreak') {
      const block: PaginationBlock = { id, units: [], ghost: true }
      drafts.push({
        attrs: node.attrs as ZoneAttrs,
        pos: offset,
        blocks: [block],
        hidden: new Set()
      })
      all.push(block)
      starts.push([0])
      return
    }
    if (drafts.length === 0) {
      drafts.push({ attrs: DEFAULT_ZONE, pos: null, blocks: [], hidden: new Set() })
    }
    const zone = drafts[drafts.length - 1]

    let block: PaginationBlock
    if (type === 'pageBreak') {
      block = { id, units: [], ghost: true, breakAfter: true }
      starts.push([0])
    } else {
      const mode = type === 'paragraph' ? 'paragraph' : type === 'table' ? 'table' : 'block'
      const info = measureBlock(children[index], cache, mode, geom.lineHeight)
      starts.push(info.starts)
      if (type === 'paragraph') {
        block = {
          id,
          units: new Array<number>(info.lines).fill(geom.lineHeight),
          marginBottom: geom.paragraphAfter,
          minFirst: 2,
          minLast: 2
        }
      } else if (type === 'heading') {
        const level = Math.min(3, Math.max(1, Number(node.attrs.level) || 1)) as 1 | 2 | 3
        const h = geom.headings[level]
        events.push({
          type: 'heading',
          id,
          level,
          numbered: node.attrs.numbered !== false,
          inToc: node.attrs.inToc !== false,
          text: node.textContent
        })
        block = {
          id,
          units: [info.height],
          keepWithNext: true,
          breakBefore: level === 1 && settings.h1NewPage,
          marginTop: h.spaceBefore,
          marginBottom: h.spaceAfter
        }
      } else if (type === 'figure') {
        events.push({ type: 'figure', id, text: node.textContent })
        block = {
          id,
          units: [info.height],
          marginTop: geom.paragraphAfter,
          marginBottom: geom.paragraphAfter * 2
        }
      } else if (type === 'tableCaption') {
        events.push({ type: 'table', id, text: node.textContent })
        block = {
          id,
          units: [info.height],
          keepWithNext: true,
          marginTop: geom.paragraphAfter,
          marginBottom: 6
        }
      } else if (type === 'table') {
        // Les lignes du tableau sont les unités qu'on peut répartir sur plusieurs pages ; l'en-tête est répété
        const rows = info.rows ?? [info.height]
        const first = node.firstChild
        let hasHeader = false
        if (first && node.childCount > 1) {
          hasHeader = true
          first.forEach((cell) => {
            if (cell.type.name !== 'tableHeader') hasHeader = false
          })
        }
        const rowPos: number[] = []
        node.forEach((_row, rowOffset) => rowPos.push(offset + 1 + rowOffset))
        tables.set(index, {
          rowPos,
          hasHeader,
          cols: info.cols ?? 1,
          headerHtml: info.headerHtml ?? ''
        })
        block = {
          id,
          units: hasHeader ? rows.slice(1) : rows,
          headerHeight: hasHeader ? rows[0] : 0,
          splitUnit: 'row',
          marginBottom: geom.paragraphAfter * 2,
          minFirst: 1,
          minLast: 1
        }
      } else if (type === 'equation') {
        block = {
          id,
          units: [info.height],
          marginTop: geom.paragraphAfter,
          marginBottom: geom.paragraphAfter
        }
      } else if (type === 'tocEntry') {
        block = { id, units: [info.height], marginBottom: 0 }
      } else {
        block = { id, units: [info.height], marginBottom: geom.paragraphAfter }
      }
      if (node.attrs.hideNumber) zone.hidden.add(id)
    }
    zone.blocks.push(block)
    all.push(block)
  })

  const inputs: ZoneInput[] = drafts.map((z, k) => ({
    id: `z${k}`,
    style: z.attrs.numbering,
    start: z.attrs.start ?? (k === 0 ? 1 : 'continue'),
    blocks: z.blocks,
    hideWhen: (page, indexInZone) =>
      (z.attrs.hideFirstPage && indexInZone === 0) ||
      page.slices.some((s) => s.from === 0 && z.hidden.has(s.blockId))
  }))

  const pages = layoutDocument(inputs, geom.contentH)
  const breaks = computeBreaks(pages, all, {
    contentHeight: geom.contentH,
    marginTop: geom.marginTop,
    marginBottom: geom.marginBottom,
    gap: geom.gap,
    lineHeight: geom.lineHeight
  })

  const specs: BreakSpec[] = []
  for (const b of breaks) {
    const index = Number(b.blockId)
    if (b.kind === 'block') {
      specs.push({ kind: 'block', pos: offsets[index], height: b.height })
    } else if (b.kind === 'row') {
      const t = tables.get(index)
      const pos = t?.rowPos[b.rowIndex + (t.hasHeader ? 1 : 0)]
      if (!t || pos === undefined) continue
      specs.push({ kind: 'row-gap', pos, height: b.height, cols: t.cols })
      if (t.hasHeader) specs.push({ kind: 'row-header', pos, html: t.headerHtml })
    } else {
      // Dans le paragraphe : juste après le premier caractère de la ligne, pour rester sur cette ligne
      const lineStart = starts[index][b.lineIndex] ?? sizes[index]
      const inner = Math.min(lineStart + 1, sizes[index])
      specs.push({ kind: 'line', pos: offsets[index] + 1 + inner, height: b.height })
    }
  }

  const zones: ZoneSummary[] = drafts.map((z, k) => {
    const own = pages.filter((p) => p.zoneId === `z${k}`)
    return {
      index: k,
      pos: z.pos,
      attrs: z.attrs,
      pageCount: own.length,
      firstNumber: own[0]?.number ?? 0,
      lastNumber: own[own.length - 1]?.number ?? 0
    }
  })

  // Numéro de page de chaque titre et figure (même sans numéro affiché, la page est comptée)
  const styleOf = (zoneId: string): ZoneAttrs['numbering'] =>
    drafts[Number(zoneId.slice(1))]?.attrs.numbering ?? 'arabic'
  const pageLabels = new Map<string, string>()
  for (const page of pages) {
    const style = styleOf(page.zoneId)
    for (const slice of page.slices) {
      if (slice.from === 0) pageLabels.set(slice.blockId, formatPageNumber(page.number, style))
    }
  }
  const outline = buildOutline(events, settings.headingNumbering, settings.captionNumbering)

  return { specs, pages, zones, outline, pageLabels }
}
