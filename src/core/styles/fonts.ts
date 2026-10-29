export type FontId =
  | 'times'
  | 'arial'
  | 'calibri'
  | 'cambria'
  | 'georgia'
  | 'courier'
  | 'verdana'
  | 'palatino'
  | 'consolas'
  | 'tahoma'

export interface FontDef {
  id: FontId
  label: string
  /** Liste de polices CSS : la police Windows d'abord, puis son équivalent libre de mêmes dimensions s'il existe. */
  family: string
  /** Nom de la police dans Word. */
  word: string
  kind: 'serif' | 'sans' | 'mono'
  /** Vrai si un équivalent libre aux dimensions identiques existe (fidélité vérifiable aussi hors de Windows). */
  metricSafe: boolean
}

/** Polices proposées : toutes installées avec Windows, donc présentes chez tous les étudiants. */
export const FONTS: FontDef[] = [
  {
    id: 'times',
    label: 'Times New Roman',
    family: '"Times New Roman", Tinos, "Liberation Serif", Times, serif',
    word: 'Times New Roman',
    kind: 'serif',
    metricSafe: true
  },
  {
    id: 'arial',
    label: 'Arial',
    family: 'Arial, Arimo, "Liberation Sans", Helvetica, sans-serif',
    word: 'Arial',
    kind: 'sans',
    metricSafe: true
  },
  {
    id: 'calibri',
    label: 'Calibri',
    family: 'Calibri, Carlito, sans-serif',
    word: 'Calibri',
    kind: 'sans',
    metricSafe: true
  },
  {
    id: 'cambria',
    label: 'Cambria',
    family: 'Cambria, Caladea, serif',
    word: 'Cambria',
    kind: 'serif',
    metricSafe: true
  },
  {
    id: 'georgia',
    label: 'Georgia',
    family: 'Georgia, Gelasio, serif',
    word: 'Georgia',
    kind: 'serif',
    metricSafe: true
  },
  {
    id: 'palatino',
    label: 'Palatino Linotype',
    family: '"Palatino Linotype", Palatino, "Book Antiqua", serif',
    word: 'Palatino Linotype',
    kind: 'serif',
    metricSafe: false
  },
  {
    id: 'verdana',
    label: 'Verdana',
    family: 'Verdana, "DejaVu Sans", sans-serif',
    word: 'Verdana',
    kind: 'sans',
    metricSafe: false
  },
  {
    id: 'tahoma',
    label: 'Tahoma',
    family: 'Tahoma, Verdana, sans-serif',
    word: 'Tahoma',
    kind: 'sans',
    metricSafe: false
  },
  {
    id: 'courier',
    label: 'Courier New',
    family: '"Courier New", Cousine, "Liberation Mono", monospace',
    word: 'Courier New',
    kind: 'mono',
    metricSafe: true
  },
  {
    id: 'consolas',
    label: 'Consolas',
    family: 'Consolas, "DejaVu Sans Mono", monospace',
    word: 'Consolas',
    kind: 'mono',
    metricSafe: false
  }
]

export const fontById = (id: FontId): FontDef => FONTS.find((f) => f.id === id) ?? FONTS[0]
