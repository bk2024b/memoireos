import type React from 'react'
import { computeGeometry, fontById, type Geometry, type LayoutSettings } from '@core/styles'

export { PX_PER_MM } from '@core/styles'

const ratios = new Map<string, number>()

/**
 * Hauteur naturelle d'une ligne de la police divisée par sa taille. Mesurée sur un très grand corps
 * pour éviter les arrondis du navigateur ; c'est la base de l'« interligne multiple » de Word.
 */
export function naturalLineRatio(family: string): number {
  const hit = ratios.get(family)
  if (hit !== undefined) return hit
  const probe = document.createElement('div')
  probe.style.cssText = `position:absolute;left:-99999px;top:0;visibility:hidden;white-space:nowrap;font-size:1000px;line-height:normal;font-family:${family}`
  probe.textContent = 'Hxgjpé'
  document.body.appendChild(probe)
  const height = probe.getBoundingClientRect().height
  probe.remove()
  const ratio = height > 0 ? height / 1000 : 1.15
  ratios.set(family, ratio)
  return ratio
}

export function geometryFor(settings: LayoutSettings): Geometry {
  return computeGeometry(settings, naturalLineRatio(fontById(settings.fontId).family))
}

/** Variables CSS de mise en forme, identiques pour l'éditeur et pour le conteneur de mesure. */
export function typographyVars(s: LayoutSettings, g: Geometry): React.CSSProperties {
  const v: Record<string, string> = {
    '--f-family': fontById(s.fontId).family,
    '--f-size': `${g.fontSizePx}px`,
    '--f-lh': `${g.lineHeight}px`,
    '--p-after': `${g.paragraphAfter}px`,
    '--p-align': s.justify ? 'justify' : 'left',
    '--p-indent': `${g.indent}px`,
    '--content-w': `${g.contentW}px`,
    '--content-h': `${g.contentH}px`,
    '--t-lh': `${g.tableLineHeight}px`
  }
  for (const level of [1, 2, 3] as const) {
    const h = g.headings[level]
    const st = s.headings[`h${level}` as 'h1' | 'h2' | 'h3']
    v[`--h${level}-size`] = `${h.sizePx}px`
    v[`--h${level}-lh`] = `${h.lineHeight}px`
    v[`--h${level}-before`] = `${h.spaceBefore}px`
    v[`--h${level}-after`] = `${h.spaceAfter}px`
    v[`--h${level}-weight`] = st.bold ? '700' : '400'
    v[`--h${level}-style`] = st.italic ? 'italic' : 'normal'
  }
  return v as React.CSSProperties
}

export const numberingClass = (s: LayoutSettings): string =>
  s.headingNumbering === 'decimal'
    ? 'num-decimal'
    : s.headingNumbering === 'chapter'
      ? 'num-chapter'
      : ''

export const captionClass = (s: LayoutSettings): string =>
  s.captionNumbering === 'chapter' ? 'cap-chapter' : ''
