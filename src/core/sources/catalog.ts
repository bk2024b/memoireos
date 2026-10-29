export interface SourceSite {
  id: string
  name: string
  kind: 'articles' | 'theses' | 'general'
  /** Page d'accueil du site. */
  home: string
  /** Adresse de recherche : {q} est remplacé par la requête. À vérifier : les sites changent parfois leurs adresses. */
  searchUrl: string
}

/** Catalogue de départ. Sera géré côté serveur ; l'étudiant pourra y ajouter ses propres sites. */
export const CATALOG: SourceSite[] = [
  {
    id: 'scholar',
    name: 'Google Scholar',
    kind: 'articles',
    home: 'https://scholar.google.com',
    searchUrl: 'https://scholar.google.com/scholar?q={q}'
  },
  {
    id: 'hal',
    name: 'HAL',
    kind: 'articles',
    home: 'https://hal.science',
    searchUrl: 'https://hal.science/search/index?q={q}'
  },
  {
    id: 'arxiv',
    name: 'arXiv',
    kind: 'articles',
    home: 'https://arxiv.org',
    searchUrl: 'https://arxiv.org/search/?query={q}&searchtype=all'
  },
  {
    id: 'persee',
    name: 'Persée',
    kind: 'articles',
    home: 'https://www.persee.fr',
    searchUrl: 'https://www.persee.fr/search?ta=article&q={q}'
  },
  {
    id: 'theses',
    name: 'theses.fr',
    kind: 'theses',
    home: 'https://theses.fr',
    searchUrl: 'https://theses.fr/resultats?q={q}'
  },
  {
    id: 'doaj',
    name: 'DOAJ',
    kind: 'articles',
    home: 'https://doaj.org',
    searchUrl:
      'https://doaj.org/search/articles?source=%7B%22query%22%3A%7B%22query_string%22%3A%7B%22query%22%3A%22{q}%22%7D%7D%7D'
  }
]

export function buildSearchUrl(site: SourceSite, query: string): string {
  return site.searchUrl.replace('{q}', encodeURIComponent(query))
}

/** Transforme ce que tape l'étudiant en adresse : adresse web, nom de domaine, ou recherche sur le site choisi. */
export function resolveInput(input: string, site: SourceSite): string {
  const text = input.trim()
  if (/^https?:\/\//i.test(text)) return text
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text)) return `https://${text}`
  return buildSearchUrl(site, text)
}
