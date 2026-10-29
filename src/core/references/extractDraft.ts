import type { FieldOrigin, RawMeta, RawPage, ReferenceDraft, ReferenceKind } from './types'

const DOI_RE = /10\.\d{4,9}\/[^\s"<>?#]+/i
const YEAR_RE = /\b(1[5-9]\d{2}|20\d{2})\b/

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

function firstMeta(metas: RawMeta[], names: string[]): string {
  for (const n of names) {
    const hit = metas.find((m) => m.name === n && clean(m.content) !== '')
    if (hit) return clean(hit.content)
  }
  return ''
}

function allMeta(metas: RawMeta[], names: string[]): string[] {
  return metas
    .filter((m) => names.includes(m.name))
    .map((m) => clean(m.content))
    .filter(Boolean)
}

const unique = (values: string[]): string[] => Array.from(new Set(values))

function asString(v: unknown): string {
  return typeof v === 'string' ? clean(v) : ''
}

/** Noms contenus dans une valeur JSON-LD (texte, objet {name} ou liste). */
function namesOf(v: unknown): string[] {
  if (typeof v === 'string') return [clean(v)].filter(Boolean)
  if (Array.isArray(v)) return v.flatMap(namesOf)
  if (v && typeof v === 'object') return namesOf((v as Record<string, unknown>).name)
  return []
}

interface LdInfo {
  headline: string
  authors: string[]
  datePublished: string
  publisher: string
}

function readJsonLd(blocks: string[]): LdInfo {
  const info: LdInfo = { headline: '', authors: [], datePublished: '', publisher: '' }
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    if (!node || typeof node !== 'object') return
    const o = node as Record<string, unknown>
    if (o['@graph']) visit(o['@graph'])
    const type = ([] as unknown[]).concat(o['@type'] ?? []).join(' ')
    if (/Article|Report|Thesis|WebPage|CreativeWork|Book|Dataset/i.test(type)) {
      info.headline ||= asString(o.headline) || asString(o.name)
      info.datePublished ||= asString(o.datePublished)
      info.authors.push(...namesOf(o.author))
      info.publisher ||= namesOf(o.publisher)[0] ?? ''
    }
  }
  for (const block of blocks) {
    try {
      visit(JSON.parse(block))
    } catch {
      // bloc illisible : ignoré
    }
  }
  info.authors = unique(info.authors)
  return info
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function cleanDoi(raw: string): string {
  const m = DOI_RE.exec(raw)
  return m ? m[0].replace(/[.,;)\]]+$/, '') : ''
}

/**
 * Prépare une fiche de référence à partir des informations d'une page web.
 * Chaque champ important indique d'où il vient (lu / déduit / à saisir) pour la fiche de confirmation.
 */
export function extractReferenceDraft(raw: RawPage, accessedAt: string): ReferenceDraft {
  const metas = raw.metas.map((m) => ({ name: m.name.toLowerCase(), content: m.content }))
  const ld = readJsonLd(raw.ld)

  // Titre
  let title =
    firstMeta(metas, ['citation_title', 'dc.title', 'og:title', 'twitter:title']) || ld.headline
  let titleOrigin: FieldOrigin = title ? 'detected' : 'missing'
  if (!title && clean(raw.title)) {
    title = clean(raw.title)
    titleOrigin = 'inferred'
  }

  // Auteurs
  const split = allMeta(metas, ['citation_authors']).flatMap((s) => s.split(';').map(clean))
  const authors = unique(
    [
      ...allMeta(metas, ['citation_author']),
      ...split,
      ...allMeta(metas, ['dc.creator', 'dc.contributor', 'author', 'article:author']),
      ...ld.authors
    ].filter((a) => a !== '' && !/^https?:/i.test(a))
  )

  // Année
  const dateText =
    firstMeta(metas, [
      'citation_publication_date',
      'citation_date',
      'citation_online_date',
      'dc.date',
      'dc.date.issued',
      'prism.publicationdate',
      'article:published_time'
    ]) || ld.datePublished
  const year = YEAR_RE.exec(dateText)?.[1] ?? ''

  // Revue, conférence ou site
  const journal = firstMeta(metas, ['citation_journal_title', 'prism.publicationname'])
  const conference = firstMeta(metas, ['citation_conference_title'])
  const siteName = firstMeta(metas, ['og:site_name'])
  const thesisInstitution = firstMeta(metas, ['citation_dissertation_institution'])
  let container = journal || conference || siteName
  let containerOrigin: FieldOrigin = container ? 'detected' : 'missing'
  if (!container && hostOf(raw.url)) {
    container = hostOf(raw.url)
    containerOrigin = 'inferred'
  }

  // DOI
  const doiMeta = firstMeta(metas, [
    'citation_doi',
    'prism.doi',
    'bepress_citation_doi',
    'dc.identifier',
    'doi'
  ])
  let doi = cleanDoi(doiMeta)
  let doiOrigin: FieldOrigin = doi ? 'detected' : 'missing'
  if (!doi) {
    doi = cleanDoi(raw.url)
    if (doi) doiOrigin = 'inferred'
  }

  let kind: ReferenceKind = 'web'
  if (firstMeta(metas, ['citation_dissertation_name']) || thesisInstitution) kind = 'thesis'
  else if (conference) kind = 'conference'
  else if (journal) kind = 'article'

  const first = firstMeta(metas, ['citation_firstpage'])
  const last = firstMeta(metas, ['citation_lastpage'])

  return {
    kind,
    title,
    authors,
    year,
    container,
    publisher:
      firstMeta(metas, ['citation_publisher', 'dc.publisher']) || thesisInstitution || ld.publisher,
    volume: firstMeta(metas, ['citation_volume']),
    issue: firstMeta(metas, ['citation_issue']),
    pages: first && last ? `${first}-${last}` : first,
    doi,
    url: raw.canonical || raw.url,
    pdfUrl: firstMeta(metas, ['citation_pdf_url']),
    language: firstMeta(metas, ['citation_language', 'dc.language']) || raw.lang,
    accessedAt,
    origins: {
      title: titleOrigin,
      authors: authors.length > 0 ? 'detected' : 'missing',
      year: year ? 'detected' : 'missing',
      container: containerOrigin,
      doi: doiOrigin
    }
  }
}
