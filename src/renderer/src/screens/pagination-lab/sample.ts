import type { NumberStyle } from '@core/numbering'

export type Sample =
  | { id: string; kind: 'cover' }
  | { id: string; kind: 'heading'; level: 1 | 2; text: string }
  | { id: string; kind: 'paragraph'; text: string }
  | { id: string; kind: 'figure'; caption: string }
  | { id: string; kind: 'caption'; text: string }
  | { id: string; kind: 'table'; header: string[]; rows: string[][] }

export interface SampleZone {
  id: string
  style: NumberStyle
  start: number | 'continue'
  hiddenPages: number[]
  items: Sample[]
}

const SENTENCES = [
  'Le système étudié se compose de plusieurs sous-ensembles qui échangent des informations en continu.',
  "Chaque mesure a été répétée plusieurs fois afin de limiter l'influence des perturbations extérieures.",
  'Les résultats obtenus sont cohérents avec les valeurs théoriques calculées au chapitre précédent.',
  'Cette approche permet de comparer objectivement les différentes solutions envisagées.',
  "Le choix des composants a été guidé par la disponibilité locale et par le coût d'acquisition.",
  "Les limites de l'étude tiennent principalement à la durée réduite des essais en conditions réelles.",
  "Un protocole d'essai précis a été défini avant toute campagne de mesure.",
  'Les écarts observés restent inférieurs aux tolérances fixées dans le cahier des charges.',
  "La méthode proposée s'appuie sur des outils simples, accessibles à un étudiant en fin de cycle.",
  'Ces observations ouvrent la voie à des améliorations qui feront l’objet des travaux futurs.'
]
const COUNTS = [3, 5, 2, 6, 4, 7, 3, 5, 4, 6]

/** Document d'essai déterministe : couverture, résumé, 4 chapitres (figure, tableau), bibliographie. */
export function buildSample(): SampleZone[] {
  let uid = 0
  let cursor = 0
  const id = (): string => `s${uid++}`
  const text = (count: number): string =>
    Array.from({ length: count }, () => SENTENCES[cursor++ % SENTENCES.length]).join(' ')
  const paragraphs = (n: number): Sample[] =>
    Array.from({ length: n }, () => ({
      id: id(),
      kind: 'paragraph' as const,
      text: text(COUNTS[cursor % COUNTS.length])
    }))
  const h1 = (t: string): Sample => ({ id: id(), kind: 'heading', level: 1, text: t })
  const h2 = (t: string): Sample => ({ id: id(), kind: 'heading', level: 2, text: t })
  const figure = (c: string): Sample => ({ id: id(), kind: 'figure', caption: c })

  const rows = Array.from({ length: 14 }, (_, i) => [
    `[Solution ${i + 1}]`,
    `[Critère ${i + 1}]`,
    `[Résultat ${i + 1}]`
  ])

  const liminaires: Sample[] = [{ id: id(), kind: 'cover' }, h1('Résumé'), ...paragraphs(2)]

  const corps: Sample[] = [
    h1('1. Introduction générale'),
    h2('1.1 Contexte'),
    ...paragraphs(3),
    h2('1.2 Problématique'),
    ...paragraphs(3),
    figure('Figure 1.1 : Schéma de principe du système'),
    ...paragraphs(2),
    h1('2. Revue de la littérature'),
    h2('2.1 Travaux existants'),
    ...paragraphs(5),
    h2('2.2 Comparaison des solutions'),
    ...paragraphs(4),
    { id: id(), kind: 'caption', text: 'Tableau 2.1 : Comparaison des solutions' },
    { id: id(), kind: 'table', header: ['Solution', 'Critère', 'Résultat'], rows },
    ...paragraphs(3),
    h1('3. Résultats et discussion'),
    h2('3.1 Résultats des essais'),
    ...paragraphs(6),
    h2('3.2 Discussion'),
    ...paragraphs(6),
    figure('Figure 3.1 : Évolution de la grandeur mesurée'),
    ...paragraphs(3),
    h1('Conclusion générale'),
    ...paragraphs(3)
  ]

  const finales: Sample[] = [
    h1('Bibliographie'),
    ...Array.from({ length: 10 }, (_, i) => ({
      id: id(),
      kind: 'paragraph' as const,
      text: `[Référence ${i + 1}]`
    }))
  ]

  return [
    { id: 'liminaires', style: 'roman', start: 1, hiddenPages: [0], items: liminaires },
    { id: 'corps', style: 'arabic', start: 1, hiddenPages: [], items: corps },
    { id: 'finales', style: 'arabic', start: 'continue', hiddenPages: [], items: finales }
  ]
}
