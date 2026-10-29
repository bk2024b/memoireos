/** Styles de numérotation des pages. */
export type NumberStyle = 'roman' | 'arabic' | 'none'

const ROMAN: Array<[number, string]> = [
  [1000, 'm'],
  [900, 'cm'],
  [500, 'd'],
  [400, 'cd'],
  [100, 'c'],
  [90, 'xc'],
  [50, 'l'],
  [40, 'xl'],
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i']
]

/** 1 → i, 4 → iv, 12 → xii (minuscules, usage des pages liminaires). */
export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return String(n)
  let rest = n
  let out = ''
  for (const [value, symbol] of ROMAN) {
    while (rest >= value) {
      out += symbol
      rest -= value
    }
  }
  return out
}

export function formatPageNumber(n: number, style: NumberStyle): string {
  if (style === 'roman') return toRoman(n)
  if (style === 'arabic') return String(n)
  return ''
}
