import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  Header,
  LineRuleType,
  NumberFormat,
  PageNumber,
  Paragraph,
  SectionType,
  VerticalAlignSection,
  TabStopType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type ISectionOptions
} from 'docx'
import type { ExportBlock, ExportMeta, ExportZone } from './types'

// --- Géométrie : même modèle que l'éditeur (1 px CSS = 15 twips) ---
const TW = 15
const PAGE_W = 11906 // A4, en twips
const PAGE_H = 16838
const MARGIN = 1417 // 25 mm
const HEADER_FOOTER = 680 // 12 mm
const CONTENT_W = PAGE_W - 2 * MARGIN
const FONT = 'Times New Roman'
const LINE = 24 * TW // interligne exact 24 px = 18 pt
const GRAY = '9CA3AF'

/** Marges verticales des blocs (px), identiques à celles du moteur de pagination. */
const SPACING = {
  paragraph: { top: 0, bottom: 8 },
  h1: { top: 0, bottom: 16 },
  h2: { top: 20, bottom: 10 },
  figure: { top: 12, bottom: 12 },
  caption: { top: 12, bottom: 6 },
  table: { top: 0, bottom: 14 }
}

function spacingOf(b: ExportBlock): { top: number; bottom: number } {
  switch (b.kind) {
    case 'heading':
      return b.level === 1 ? SPACING.h1 : SPACING.h2
    case 'paragraph':
    case 'cover':
      return SPACING.paragraph
    case 'figure':
      return SPACING.figure
    case 'caption':
      return SPACING.caption
    case 'table':
      return SPACING.table
  }
}

/** Le premier / dernier élément du bloc est-il un paragraphe (qui peut porter un espacement) ? */
const startsWithParagraph = (b: ExportBlock): boolean => b.kind !== 'table' && b.kind !== 'figure'
const endsWithParagraph = (b: ExportBlock): boolean => b.kind !== 'table'

type Child = Paragraph | Table

const dashed = { style: BorderStyle.DASHED, size: 4, color: '6B7280' }
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }

function textPara(
  text: string,
  o: {
    size?: number
    bold?: boolean
    align?: (typeof AlignmentType)[keyof typeof AlignmentType]
    before: number
    after: number
    line?: number
    keepNext?: boolean
    pageBreakBefore?: boolean
    justify?: boolean
  }
): Paragraph {
  return new Paragraph({
    alignment: o.align ?? (o.justify ? AlignmentType.JUSTIFIED : AlignmentType.LEFT),
    keepNext: o.keepNext,
    keepLines: false,
    widowControl: true,
    pageBreakBefore: o.pageBreakBefore,
    spacing: {
      before: o.before * TW,
      after: o.after * TW,
      line: o.line ?? LINE,
      lineRule: LineRuleType.EXACT
    },
    children: [new TextRun({ text, font: FONT, size: o.size ?? 24, bold: o.bold, color: '000000' })]
  })
}

function blockToChildren(b: ExportBlock, before: number, after: number): Child[] {
  switch (b.kind) {
    case 'heading': {
      const h1 = b.level === 1
      return [
        textPara(b.text, {
          size: h1 ? 36 : 28,
          bold: true,
          line: (h1 ? 32 : 28) * TW,
          keepNext: true,
          pageBreakBefore: h1,
          before,
          after
        })
      ]
    }
    case 'paragraph':
      return [textPara(b.text, { justify: true, before, after })]
    case 'caption':
      return [textPara(b.text, { size: 21, bold: true, keepNext: true, before, after })]
    case 'figure': {
      const box = new Table({
        width: { size: CONTENT_W, type: WidthType.DXA },
        columnWidths: [CONTENT_W],
        layout: TableLayoutType.FIXED,
        borders: {
          top: dashed,
          bottom: dashed,
          left: dashed,
          right: dashed,
          insideHorizontal: none,
          insideVertical: none
        },
        rows: [
          new TableRow({
            cantSplit: true,
            height: { value: 180 * TW, rule: HeightRule.EXACT },
            children: [
              new TableCell({
                width: { size: CONTENT_W, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    keepNext: true,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({ text: 'Figure', font: FONT, size: 21, color: '4B5563' })
                    ]
                  })
                ]
              })
            ]
          })
        ]
      })
      const caption = textPara(b.caption, {
        size: 21,
        align: AlignmentType.CENTER,
        before: 6,
        after
      })
      return [box, caption]
    }
    case 'table': {
      const cols = b.header.length
      const colW = Math.floor(CONTENT_W / cols)
      const cell = (text: string, header: boolean): TableCell =>
        new TableCell({
          width: { size: colW, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          shading: header ? { fill: 'F3F4F6' } : undefined,
          borders: {
            top: header ? { style: BorderStyle.SINGLE, size: 6, color: GRAY } : none,
            bottom: { style: BorderStyle.SINGLE, size: 6, color: GRAY },
            left: none,
            right: none
          },
          children: [
            new Paragraph({
              spacing: { before: 0, after: 0 },
              children: [new TextRun({ text, font: FONT, size: 21, bold: header, color: '000000' })]
            })
          ]
        })
      return [
        new Table({
          width: { size: CONTENT_W, type: WidthType.DXA },
          columnWidths: new Array<number>(cols).fill(colW),
          layout: TableLayoutType.FIXED,
          margins: { top: 0, bottom: 0, left: 8 * TW, right: 8 * TW },
          rows: [
            new TableRow({
              tableHeader: true,
              cantSplit: true,
              height: { value: 32 * TW, rule: HeightRule.EXACT },
              children: b.header.map((h) => cell(h, true))
            }),
            ...b.rows.map(
              (r) =>
                new TableRow({
                  cantSplit: true,
                  height: { value: 28 * TW, rule: HeightRule.EXACT },
                  children: r.map((c) => cell(c, false))
                })
            )
          ]
        })
      ]
    }
    case 'cover':
      return []
  }
}

/** Convertit une suite de blocs en éléments Word, en reproduisant la règle « la plus grande marge l'emporte ». */
function blocksToChildren(blocks: ExportBlock[]): Child[] {
  const before = blocks.map(() => 0)
  const after = blocks.map(() => 0)
  const spacerAfter = blocks.map(() => 0)
  for (let i = 0; i + 1 < blocks.length; i++) {
    const gap = Math.max(spacingOf(blocks[i]).bottom, spacingOf(blocks[i + 1]).top)
    if (endsWithParagraph(blocks[i])) after[i] = gap
    else if (startsWithParagraph(blocks[i + 1])) before[i + 1] = gap
    else spacerAfter[i] = gap
  }
  const out: Child[] = []
  blocks.forEach((b, i) => {
    out.push(...blockToChildren(b, before[i], after[i]))
    if (spacerAfter[i] > 0) {
      out.push(
        new Paragraph({
          spacing: { before: 0, after: 0, line: spacerAfter[i] * TW, lineRule: LineRuleType.EXACT },
          children: [new TextRun({ text: '', size: 2 })]
        })
      )
    }
  })
  return out
}

function coverChildren(meta: ExportMeta): Child[] {
  const line = (
    text: string,
    o: { size?: number; bold?: boolean; before?: number; after?: number }
  ): Paragraph =>
    textPara(text, {
      size: o.size,
      bold: o.bold,
      align: AlignmentType.CENTER,
      before: o.before ?? 0,
      after: o.after ?? 24,
      line: o.size && o.size > 30 ? 40 * TW : LINE
    })
  return [
    line(meta.institution, { bold: true }),
    line(meta.diploma, {}),
    line(meta.title, { size: 42, bold: true, before: 48, after: 72 }),
    line(`Présenté par : ${meta.author}`, {})
  ]
}

function headerOf(meta: ExportMeta): Header {
  return new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: GRAY, space: 4 } },
        spacing: { before: 0, after: 0 },
        children: [new TextRun({ text: meta.title, font: FONT, size: 18, color: '374151' })]
      })
    ]
  })
}

function footerOf(meta: ExportMeta): Footer {
  return new Footer({
    children: [
      new Paragraph({
        tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
        border: { top: { style: BorderStyle.SINGLE, size: 6, color: GRAY, space: 4 } },
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: `${meta.author} · ${meta.institution}`,
            font: FONT,
            size: 18,
            color: '374151'
          }),
          new TextRun({
            children: ['\t', PageNumber.CURRENT],
            font: FONT,
            size: 18,
            color: '374151'
          })
        ]
      })
    ]
  })
}

/**
 * Construit le document Word. Une section par zone de pagination (et une section à part pour la page de garde,
 * comptée mais sans numéro). Les numéros sont gérés par Word : romain puis arabe, suite ou redémarrage.
 */
export function buildDocx(zones: ExportZone[], meta: ExportMeta): Document {
  const sections: ISectionOptions[] = []
  let first = true

  const page = (zone: ExportZone, continuing: boolean): ISectionOptions['properties'] => ({
    type: first ? undefined : SectionType.NEXT_PAGE,
    page: {
      size: { width: PAGE_W, height: PAGE_H },
      margin: {
        top: MARGIN,
        bottom: MARGIN,
        left: MARGIN,
        right: MARGIN,
        header: HEADER_FOOTER,
        footer: HEADER_FOOTER
      },
      pageNumbers: {
        formatType: zone.style === 'roman' ? NumberFormat.LOWER_ROMAN : NumberFormat.DECIMAL,
        ...(continuing || zone.start === 'continue' ? {} : { start: zone.start })
      }
    }
  })

  for (const zone of zones) {
    let continuing = false
    let pending: ExportBlock[] = []
    const flush = (): void => {
      if (pending.length === 0) return
      sections.push({
        properties: page(zone, continuing),
        headers: { default: headerOf(meta) },
        footers: { default: footerOf(meta) },
        children: blocksToChildren(pending)
      })
      first = false
      continuing = true
      pending = []
    }
    for (const block of zone.blocks) {
      if (block.kind === 'cover') {
        flush()
        sections.push({
          properties: { ...page(zone, continuing), verticalAlign: VerticalAlignSection.CENTER },
          children: coverChildren(meta)
        })
        first = false
        continuing = true
      } else {
        pending.push(block)
      }
    }
    flush()
  }

  return new Document({
    // Mode de mise en page « Word 2010 » : Word 2013+ comprime les espaces du texte justifié, ce qui fait tenir
    // plus de texte par ligne que l'éditeur (le navigateur ne comprime pas). Ce mode garde les mêmes sauts de ligne.
    compatibility: { version: 14 },
    creator: meta.author,
    title: meta.title,
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections
  })
}
