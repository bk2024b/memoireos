/** Insertion rapide dans l'éditeur d'équations. Le signe § marque la position du curseur après insertion. */
export interface PaletteItem {
  label: string
  latex: string
  title: string
}

export interface PaletteGroup {
  name: string
  items: PaletteItem[]
}

const item = (label: string, latex: string, title = label): PaletteItem => ({ label, latex, title })

export const PALETTE: PaletteGroup[] = [
  {
    name: 'Structures',
    items: [
      item('a/b', '\\frac{§}{}', 'Fraction'),
      item('√', '\\sqrt{§}', 'Racine carrée'),
      item('ⁿ√', '\\sqrt[§]{}', 'Racine n-ième'),
      item('xⁿ', '^{§}', 'Exposant'),
      item('xₙ', '_{§}', 'Indice'),
      item('Σ', '\\sum_{i=1}^{n} §', 'Somme'),
      item('Π', '\\prod_{i=1}^{n} §', 'Produit'),
      item('∫', '\\int_{a}^{b} § \\, dx', 'Intégrale'),
      item('lim', '\\lim_{x \\to §}', 'Limite'),
      item('d/dx', '\\frac{d §}{dx}', 'Dérivée'),
      item('∂/∂x', '\\frac{\\partial §}{\\partial x}', 'Dérivée partielle'),
      item('( )', '\\left( § \\right)', 'Parenthèses adaptées'),
      item('| |', '\\left| § \\right|', 'Valeur absolue'),
      item('→v', '\\vec{§}', 'Vecteur'),
      item('x̄', '\\overline{§}', 'Moyenne'),
      item('Matrice', '\\begin{pmatrix} § & \\\\ & \\end{pmatrix}', 'Matrice 2 × 2'),
      item('Système', '\\begin{cases} § \\\\ \\end{cases}', 'Système d’équations'),
      item('Texte', '\\text{§}', 'Texte dans une formule')
    ]
  },
  {
    name: 'Lettres grecques',
    items: [
      'alpha',
      'beta',
      'gamma',
      'delta',
      'varepsilon',
      'theta',
      'lambda',
      'mu',
      'pi',
      'rho',
      'sigma',
      'tau',
      'varphi',
      'omega',
      'Delta',
      'Sigma',
      'Omega',
      'Phi',
      'Psi'
    ].map((n) => item(`\\${n}`, `\\${n} `, n))
  },
  {
    name: 'Symboles',
    items: [
      item('±', '\\pm ', 'Plus ou moins'),
      item('×', '\\times ', 'Multiplication'),
      item('÷', '\\div ', 'Division'),
      item('·', '\\cdot ', 'Point'),
      item('≤', '\\leq ', 'Inférieur ou égal'),
      item('≥', '\\geq ', 'Supérieur ou égal'),
      item('≠', '\\neq ', 'Différent'),
      item('≈', '\\approx ', 'Environ égal'),
      item('∞', '\\infty ', 'Infini'),
      item('∂', '\\partial ', 'Dérivée partielle'),
      item('∇', '\\nabla ', 'Nabla'),
      item('→', '\\rightarrow ', 'Flèche'),
      item('⇒', '\\Rightarrow ', 'Implique'),
      item('⇔', '\\Leftrightarrow ', 'Équivalent'),
      item('°', '^{\\circ}', 'Degré'),
      item('∝', '\\propto ', 'Proportionnel'),
      item('∈', '\\in ', 'Appartient')
    ]
  },
  {
    name: 'Unités',
    items: [
      item('V', '\\,\\mathrm{V}', 'volt'),
      item('A', '\\,\\mathrm{A}', 'ampère'),
      item('Ω', '\\,\\Omega', 'ohm'),
      item('W', '\\,\\mathrm{W}', 'watt'),
      item('Hz', '\\,\\mathrm{Hz}', 'hertz'),
      item('m/s', '\\,\\mathrm{m/s}', 'mètre par seconde'),
      item('kg', '\\,\\mathrm{kg}', 'kilogramme'),
      item('°C', '\\,^{\\circ}\\mathrm{C}', 'degré Celsius')
    ]
  }
]
