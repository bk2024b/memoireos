/**
 * Moteur de pagination : types.
 * Toutes les hauteurs sont en pixels CSS. Ce module ne dépend ni du DOM ni d'Electron :
 * la mesure des blocs est faite par l'interface, le calcul des pages est ici.
 */

export interface PaginationBlock {
  id: string
  /** Hauteurs des unités qu'on peut séparer : lignes d'un paragraphe, lignes d'un tableau. Bloc insécable = une seule unité. */
  units: number[]
  /** Hauteur répétée en tête de chaque fragment (ligne d'en-tête d'un tableau). */
  headerHeight?: number
  marginTop?: number
  marginBottom?: number
  /** Le bloc reste sur la même page que le début du suivant (titres, légendes de tableau). */
  keepWithNext?: boolean
  /** Unités minimales avant / après une coupure (orphelines et veuves). Défaut : 1. */
  minFirst?: number
  minLast?: number
  /** Nouvelle page obligatoire avant ce bloc. */
  breakBefore?: boolean
  /** Nouvelle page obligatoire après ce bloc (saut de page). */
  breakAfter?: boolean
  /** Ce qui est coupé quand le bloc change de page : des lignes de texte (défaut) ou des lignes de tableau. */
  splitUnit?: 'line' | 'row'
  /** Repère sans hauteur (saut de page, début de zone) : n'occupe pas de place mais est rattaché à une page. */
  ghost?: boolean
}

export interface PageSlice {
  blockId: string
  /** Première unité du fragment (incluse) et dernière (exclue). */
  from: number
  to: number
  /** Position verticale dans la zone de contenu de la page. */
  top: number
  /** Hauteur du fragment, en-tête répété compris. */
  height: number
}

export interface Page {
  slices: PageSlice[]
  /** Repères sans hauteur placés sur cette page, dans l'ordre du document. */
  markers: string[]
  usedHeight: number
  /** Vrai si un élément est plus haut que la page et déborde malgré tout. */
  overflow: boolean
}
