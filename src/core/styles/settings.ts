import { FONTS, type FontId } from './fonts'

export interface HeadingStyle {
  sizePt: number
  bold: boolean
  italic: boolean
  spaceBeforePt: number
  spaceAfterPt: number
}

/** none : pas de numéro · decimal : 1., 1.1, 1.1.1 · chapter : « Chapitre 1 : » puis 1.1, 1.1.1 */
export type HeadingNumbering = 'none' | 'decimal' | 'chapter'

/** chapter : « Figure 2.1 » (repart de 1 à chaque chapitre) · continuous : « Figure 7 ». */
export type CaptionNumbering = 'chapter' | 'continuous'

export interface LayoutSettings {
  marginsMm: { top: number; bottom: number; left: number; right: number }
  /** Distance de l'en-tête et du pied de page au bord de la feuille. */
  headerFooterMm: number
  fontId: FontId
  fontSizePt: number
  /** multiple : comme « Interligne multiple » de Word (× hauteur naturelle de la police) · exact : en points. */
  lineSpacing: { mode: 'multiple' | 'exact'; value: number }
  paragraphAfterPt: number
  firstLineIndentMm: number
  justify: boolean
  /** Chaque titre de niveau 1 commence sur une nouvelle page. */
  h1NewPage: boolean
  headingNumbering: HeadingNumbering
  captionNumbering: CaptionNumbering
  headings: { h1: HeadingStyle; h2: HeadingStyle; h3: HeadingStyle }
}

const heading = (sizePt: number, before: number, after: number, italic = false): HeadingStyle => ({
  sizePt,
  bold: true,
  italic,
  spaceBeforePt: before,
  spaceAfterPt: after
})

/** Réglages des mémoires créés avant l'ajout de la mise en page (interligne exact de 18 pt, titres non numérotés). */
export const LEGACY_SETTINGS: LayoutSettings = {
  marginsMm: { top: 25, bottom: 25, left: 25, right: 25 },
  headerFooterMm: 12,
  fontId: 'times',
  fontSizePt: 12,
  lineSpacing: { mode: 'exact', value: 18 },
  paragraphAfterPt: 6,
  firstLineIndentMm: 0,
  justify: true,
  h1NewPage: true,
  headingNumbering: 'none',
  captionNumbering: 'continuous',
  headings: { h1: heading(18, 0, 12), h2: heading(14.25, 15, 7.5), h3: heading(12, 12, 6, true) }
}

export const CLASSIC_SETTINGS: LayoutSettings = {
  ...LEGACY_SETTINGS,
  lineSpacing: { mode: 'multiple', value: 1.5 },
  headingNumbering: 'decimal',
  captionNumbering: 'chapter',
  headings: { h1: heading(18, 0, 12), h2: heading(14, 15, 7.5), h3: heading(12, 12, 6, true) }
}

export interface LayoutPreset {
  id: string
  label: string
  settings: LayoutSettings
}

export const PRESETS: LayoutPreset[] = [
  {
    id: 'classic',
    label: 'Classique : Times New Roman 12, interligne 1,5',
    settings: CLASSIC_SETTINGS
  },
  {
    id: 'sober',
    label: 'Sobre : Arial 11, interligne 1,15',
    settings: {
      ...CLASSIC_SETTINGS,
      fontId: 'arial',
      fontSizePt: 11,
      lineSpacing: { mode: 'multiple', value: 1.15 },
      justify: false,
      headings: { h1: heading(16, 0, 12), h2: heading(13, 14, 6), h3: heading(11, 10, 4, true) }
    }
  },
  {
    id: 'compact',
    label: 'Compact : Calibri 11, interligne simple',
    settings: {
      ...CLASSIC_SETTINGS,
      fontId: 'calibri',
      fontSizePt: 11,
      lineSpacing: { mode: 'multiple', value: 1 },
      paragraphAfterPt: 4,
      marginsMm: { top: 20, bottom: 20, left: 22, right: 22 },
      headings: { h1: heading(16, 0, 10), h2: heading(13, 12, 5), h3: heading(11, 8, 4, true) }
    }
  }
]

// --- Lecture tolérante : un réglage inconnu ou hors limites est ramené à une valeur valide ---

const num = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number.NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}

function normalizeHeading(raw: unknown, base: HeadingStyle): HeadingStyle {
  const o = obj(raw)
  return {
    sizePt: num(o.sizePt, 8, 40, base.sizePt),
    bold: bool(o.bold, base.bold),
    italic: bool(o.italic, base.italic),
    spaceBeforePt: num(o.spaceBeforePt, 0, 72, base.spaceBeforePt),
    spaceAfterPt: num(o.spaceAfterPt, 0, 72, base.spaceAfterPt)
  }
}

/** Réglages valides à partir de données quelconques (document enregistré, copie de secours…). Sans données : réglages anciens. */
export function normalizeSettings(
  raw: unknown,
  base: LayoutSettings = LEGACY_SETTINGS
): LayoutSettings {
  if (typeof raw !== 'object' || raw === null) return base
  const o = obj(raw)
  const m = obj(o.marginsMm)
  let left = num(m.left, 10, 60, base.marginsMm.left)
  let right = num(m.right, 10, 60, base.marginsMm.right)
  let top = num(m.top, 10, 60, base.marginsMm.top)
  let bottom = num(m.bottom, 10, 60, base.marginsMm.bottom)
  // La zone de texte doit rester utilisable : au moins 90 mm de large et 150 mm de haut
  if (210 - left - right < 90) {
    left = Math.min(left, 60)
    right = 210 - 90 - left
  }
  if (297 - top - bottom < 150) {
    top = Math.min(top, 60)
    bottom = 297 - 150 - top
  }
  const fontId = FONTS.some((f) => f.id === o.fontId) ? (o.fontId as FontId) : base.fontId
  const ls = obj(o.lineSpacing)
  const mode = ls.mode === 'exact' || ls.mode === 'multiple' ? ls.mode : base.lineSpacing.mode
  const h = obj(o.headings)
  return {
    marginsMm: { top, bottom, left, right },
    headerFooterMm: num(o.headerFooterMm, 3, Math.min(top, bottom), base.headerFooterMm),
    fontId,
    fontSizePt: num(o.fontSizePt, 8, 18, base.fontSizePt),
    lineSpacing: {
      mode,
      value:
        mode === 'multiple'
          ? num(ls.value, 0.8, 3, base.lineSpacing.value)
          : num(ls.value, 8, 48, base.lineSpacing.value)
    },
    paragraphAfterPt: num(o.paragraphAfterPt, 0, 36, base.paragraphAfterPt),
    firstLineIndentMm: num(o.firstLineIndentMm, 0, 30, base.firstLineIndentMm),
    justify: bool(o.justify, base.justify),
    h1NewPage: bool(o.h1NewPage, base.h1NewPage),
    headingNumbering:
      o.headingNumbering === 'none' ||
      o.headingNumbering === 'decimal' ||
      o.headingNumbering === 'chapter'
        ? o.headingNumbering
        : base.headingNumbering,
    captionNumbering:
      o.captionNumbering === 'chapter' || o.captionNumbering === 'continuous'
        ? o.captionNumbering
        : base.captionNumbering,
    headings: {
      h1: normalizeHeading(h.h1, base.headings.h1),
      h2: normalizeHeading(h.h2, base.headings.h2),
      h3: normalizeHeading(h.h3, base.headings.h3)
    }
  }
}
