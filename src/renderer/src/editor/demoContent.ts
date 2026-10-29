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

/** Contenu d'essai déterministe (HTML) : trois chapitres de plusieurs paragraphes. */
export function demoContent(): string {
  let cursor = 0
  const paragraph = (): string => {
    const count = COUNTS[cursor % COUNTS.length]
    const text = Array.from({ length: count }, () => SENTENCES[cursor++ % SENTENCES.length]).join(
      ' '
    )
    return `<p>${text}</p>`
  }
  const paragraphs = (n: number): string => Array.from({ length: n }, paragraph).join('')
  return [
    '<h1>1. Introduction générale</h1>',
    '<h2>1.1 Contexte</h2>',
    paragraphs(5),
    '<h2>1.2 Problématique</h2>',
    paragraphs(5),
    '<h1>2. Revue de la littérature</h1>',
    '<h2>2.1 Travaux existants</h2>',
    paragraphs(7),
    '<h2>2.2 Comparaison des solutions</h2>',
    paragraphs(6),
    '<h1>3. Résultats et discussion</h1>',
    paragraphs(6)
  ].join('')
}
