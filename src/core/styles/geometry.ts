import type { LayoutSettings } from './settings'

export const PX_PER_MM = 96 / 25.4
export const PX_PER_PT = 96 / 72
/** Espace visuel entre deux pages dans l'éditeur. */
export const PAGE_GAP = 24

/**
 * Toutes les longueurs sont arrondies au 1/64 de pixel, la précision interne des navigateurs :
 * le modèle de pagination et l'affichage restent ainsi rigoureusement identiques, sans dérive de page en page.
 */
export const snap = (v: number): number => Math.round(v * 64) / 64

export interface HeadingGeometry {
  sizePx: number
  lineHeight: number
  spaceBefore: number
  spaceAfter: number
}

export interface Geometry {
  pageW: number
  pageH: number
  marginTop: number
  marginBottom: number
  marginLeft: number
  marginRight: number
  contentW: number
  contentH: number
  headerFooter: number
  gap: number
  fontSizePx: number
  lineHeight: number
  /** Interligne dans les tableaux : simple (hauteur naturelle de la police). */
  tableLineHeight: number
  paragraphAfter: number
  indent: number
  headings: { 1: HeadingGeometry; 2: HeadingGeometry; 3: HeadingGeometry }
}

/**
 * Dimensions en pixels (96 par pouce) pour des réglages donnés.
 * `naturalRatio` : hauteur naturelle d'une ligne de la police divisée par sa taille (mesurée par l'interface).
 */
export function computeGeometry(s: LayoutSettings, naturalRatio: number): Geometry {
  const pageW = snap(210 * PX_PER_MM)
  const pageH = snap(297 * PX_PER_MM)
  const marginTop = snap(s.marginsMm.top * PX_PER_MM)
  const marginBottom = snap(s.marginsMm.bottom * PX_PER_MM)
  const marginLeft = snap(s.marginsMm.left * PX_PER_MM)
  const marginRight = snap(s.marginsMm.right * PX_PER_MM)
  const fontSizePx = snap(s.fontSizePt * PX_PER_PT)
  const lineHeight =
    s.lineSpacing.mode === 'exact'
      ? snap(s.lineSpacing.value * PX_PER_PT)
      : snap(naturalRatio * fontSizePx * s.lineSpacing.value)
  const level = (h: LayoutSettings['headings']['h1']): HeadingGeometry => {
    const sizePx = snap(h.sizePt * PX_PER_PT)
    return {
      sizePx,
      lineHeight: snap(naturalRatio * sizePx),
      spaceBefore: snap(h.spaceBeforePt * PX_PER_PT),
      spaceAfter: snap(h.spaceAfterPt * PX_PER_PT)
    }
  }
  return {
    pageW,
    pageH,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    contentW: pageW - marginLeft - marginRight,
    contentH: pageH - marginTop - marginBottom,
    headerFooter: snap(s.headerFooterMm * PX_PER_MM),
    gap: PAGE_GAP,
    fontSizePx,
    lineHeight,
    tableLineHeight: snap(naturalRatio * fontSizePx),
    paragraphAfter: snap(s.paragraphAfterPt * PX_PER_PT),
    indent: snap(s.firstLineIndentMm * PX_PER_MM),
    headings: { 1: level(s.headings.h1), 2: level(s.headings.h2), 3: level(s.headings.h3) }
  }
}
