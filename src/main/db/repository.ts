import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { createHash, randomUUID } from 'crypto'
import { CLASSIC_SETTINGS } from '../../core/styles'
import type {
  MediaData,
  MediaInfo,
  NewProjectInput,
  OpenEdition,
  ProjectSummary,
  SaveResult
} from '../../shared/ipc'

export const EMPTY_DOC = '{"type":"doc","content":[{"type":"paragraph"}]}'

const zone = (name: string, numbering: string, start: number | null): object => ({
  type: 'zoneBreak',
  attrs: { name, numbering, start, hideFirstPage: false }
})
const title = (text: string, inToc = true): object => ({
  type: 'heading',
  attrs: { level: 1, numbered: false, inToc },
  content: [{ type: 'text', text }]
})
const list = (kind: 'toc' | 'lof' | 'lot'): object => ({
  type: 'tocEntry',
  attrs: { kind, level: 1, label: '', text: 'Mise à jour…', page: '' }
})

/** Document d'un nouveau mémoire : pages liminaires (romain), corps (arabe), bibliographie et annexes (suite). */
export const TEMPLATE_DOC = JSON.stringify({
  type: 'doc',
  attrs: { layout: CLASSIC_SETTINGS },
  content: [
    zone('Pages liminaires', 'roman', 1),
    title('Résumé'),
    { type: 'paragraph' },
    title('Table des matières', false),
    list('toc'),
    title('Liste des figures', false),
    list('lof'),
    title('Liste des tableaux', false),
    list('lot'),
    zone('Corps du mémoire', 'arabic', 1),
    title('Introduction générale'),
    { type: 'paragraph' },
    zone('Bibliographie et annexes', 'arabic', null),
    title('Bibliographie'),
    { type: 'paragraph' }
  ]
})
const SNAPSHOT_EVERY_MS = 10 * 60 * 1000
const SNAPSHOT_KEEP = 50

type Row = Record<string, unknown>

export const MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
export const MEDIA_MAX_BYTES = 20 * 1024 * 1024

/** Identifiants des images utilisées par un document (figures). */
export function collectMediaIds(node: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(node)) {
    node.forEach((n) => collectMediaIds(n, into))
  } else if (typeof node === 'object' && node !== null) {
    const o = node as { type?: unknown; attrs?: { mediaId?: unknown }; content?: unknown }
    if (o.type === 'figure' && typeof o.attrs?.mediaId === 'string' && o.attrs.mediaId) {
      into.add(o.attrs.mediaId)
    }
    if (o.content) collectMediaIds(o.content, into)
  }
  return into
}

/** Format du fichier de copie de secours (.memoire). */
export interface BackupFile {
  format: 'memoireos-backup'
  version: 1
  exportedAt: string
  project: { students: string[]; institution: string; supervisor: string; deadline: string | null }
  /** Images utilisées par les documents (données en base 64). */
  media?: Array<{ id: string; mime: string; width: number; height: number; data: string }>
  editions: Array<{
    title: string
    status: string
    createdAt: string
    document: { content: unknown; revision: number }
    snapshots: Array<{ kind: string; label: string | null; createdAt: string; content: unknown }>
  }>
}

const isDoc = (v: unknown): boolean =>
  typeof v === 'object' && v !== null && (v as { type?: unknown }).type === 'doc'

function parseStudents(raw: unknown): string[] {
  try {
    const v = JSON.parse(String(raw)) as unknown
    return Array.isArray(v) ? v.map(String) : []
  } catch {
    return []
  }
}

export class Repository {
  constructor(private readonly db: DatabaseSync) {}

  private all(sql: string, ...p: SQLInputValue[]): Row[] {
    return this.db.prepare(sql).all(...p) as Row[]
  }
  private get(sql: string, ...p: SQLInputValue[]): Row | undefined {
    return this.db.prepare(sql).get(...p) as Row | undefined
  }
  private run(sql: string, ...p: SQLInputValue[]): void {
    this.db.prepare(sql).run(...p)
  }
  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  listProjects(): ProjectSummary[] {
    return this.all(
      `SELECT p.id, p.students, p.institution, p.updated_at, e.id AS edition_id, e.title
         FROM project p
         JOIN edition e ON e.project_id = p.id AND e.status = 'active' AND e.deleted_at IS NULL
        WHERE p.deleted_at IS NULL
        ORDER BY p.updated_at DESC`
    ).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      students: parseStudents(r.students),
      institution: String(r.institution),
      updatedAt: String(r.updated_at),
      activeEditionId: String(r.edition_id)
    }))
  }

  createProject(input: NewProjectInput, now = new Date().toISOString()): ProjectSummary {
    const projectId = randomUUID()
    const editionId = randomUUID()
    const students = input.students.map((s) => s.trim()).filter(Boolean)
    const title = input.title.trim()
    const institution = input.institution.trim()
    this.tx(() => {
      this.run(
        `INSERT INTO project (id, students, institution, supervisor, deadline, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        projectId,
        JSON.stringify(students),
        institution,
        (input.supervisor ?? '').trim(),
        input.deadline?.trim() || null,
        now,
        now
      )
      this.run(
        `INSERT INTO edition (id, project_id, title, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)`,
        editionId,
        projectId,
        title,
        now,
        now
      )
      this.run(
        `INSERT INTO document (edition_id, content, revision, updated_at) VALUES (?, ?, 0, ?)`,
        editionId,
        TEMPLATE_DOC,
        now
      )
    })
    return {
      id: projectId,
      title,
      students,
      institution,
      updatedAt: now,
      activeEditionId: editionId
    }
  }

  /** Retire le mémoire de la liste. Les données restent dans la base (future corbeille). */
  deleteProject(projectId: string, now = new Date().toISOString()): void {
    this.run('UPDATE project SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, projectId)
  }

  openEdition(editionId: string): OpenEdition | null {
    const r = this.get(
      `SELECT e.id AS edition_id, e.project_id, e.title, p.students, p.institution, d.content, d.revision
         FROM edition e
         JOIN project p ON p.id = e.project_id
         JOIN document d ON d.edition_id = e.id
        WHERE e.id = ? AND e.deleted_at IS NULL AND p.deleted_at IS NULL`,
      editionId
    )
    if (!r) return null
    return {
      editionId: String(r.edition_id),
      projectId: String(r.project_id),
      title: String(r.title),
      students: parseStudents(r.students),
      institution: String(r.institution),
      content: String(r.content),
      revision: Number(r.revision)
    }
  }

  /**
   * Enregistre le document d'une édition. Refuse tout contenu qui n'est pas un document valide
   * (pour qu'un bogue de l'éditeur ne puisse pas écraser un mémoire par du vide ou du texte corrompu).
   */
  saveDocument(editionId: string, content: string, now = new Date().toISOString()): SaveResult {
    let parsed: unknown
    try {
      parsed = JSON.parse(content)
    } catch {
      throw new Error('Contenu de document illisible')
    }
    if (!isDoc(parsed)) throw new Error('Contenu de document invalide')

    return this.tx(() => {
      const row = this.get('SELECT content, revision FROM document WHERE edition_id = ?', editionId)
      if (!row) throw new Error('Édition introuvable')
      const revision = Number(row.revision)
      if (row.content === content) return { revision, savedAt: now }
      this.maybeSnapshot(editionId, String(row.content), now)
      this.run(
        'UPDATE document SET content = ?, revision = revision + 1, updated_at = ? WHERE edition_id = ?',
        content,
        now,
        editionId
      )
      this.run('UPDATE edition SET updated_at = ? WHERE id = ?', now, editionId)
      this.run(
        'UPDATE project SET updated_at = ? WHERE id = (SELECT project_id FROM edition WHERE id = ?)',
        now,
        editionId
      )
      return { revision: revision + 1, savedAt: now }
    })
  }

  /** Filet de sécurité : conserve l'état précédent toutes les 10 minutes de travail (50 derniers). */
  private maybeSnapshot(editionId: string, previous: string, now: string): void {
    if (previous === EMPTY_DOC || previous === TEMPLATE_DOC) return
    const last = this.get(
      `SELECT created_at FROM snapshot WHERE edition_id = ? AND kind = 'auto' ORDER BY created_at DESC LIMIT 1`,
      editionId
    )
    if (last && Date.parse(now) - Date.parse(String(last.created_at)) < SNAPSHOT_EVERY_MS) return
    this.run(
      `INSERT INTO snapshot (id, edition_id, kind, label, content, created_at) VALUES (?, ?, 'auto', NULL, ?, ?)`,
      randomUUID(),
      editionId,
      previous,
      now
    )
    this.run(
      `DELETE FROM snapshot WHERE id IN (
         SELECT id FROM snapshot WHERE edition_id = ? AND kind = 'auto' ORDER BY created_at DESC LIMIT -1 OFFSET ?)`,
      editionId,
      SNAPSHOT_KEEP
    )
  }

  countSnapshots(editionId: string): number {
    return Number(
      this.get('SELECT COUNT(*) AS n FROM snapshot WHERE edition_id = ?', editionId)?.n ?? 0
    )
  }

  addMedia(
    bytes: Uint8Array,
    mime: string,
    width: number,
    height: number,
    now = new Date().toISOString()
  ): MediaInfo {
    if (!MEDIA_TYPES.includes(mime))
      throw new Error('Format d’image non pris en charge (PNG, JPEG, GIF ou WebP)')
    if (bytes.byteLength === 0 || bytes.byteLength > MEDIA_MAX_BYTES) {
      throw new Error('L’image est vide ou dépasse 20 Mo')
    }
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
      throw new Error('Dimensions d’image invalides')
    }
    const id = createHash('sha256').update(bytes).digest('hex')
    this.run(
      'INSERT OR IGNORE INTO media (id, mime, width, height, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      mime,
      width,
      height,
      bytes,
      now
    )
    return { id, mime, width, height }
  }

  getMedia(id: string): MediaData | null {
    const r = this.get('SELECT mime, bytes FROM media WHERE id = ?', id)
    return r ? { mime: String(r.mime), bytes: r.bytes as Uint8Array } : null
  }

  exportProject(projectId: string, now = new Date().toISOString()): BackupFile {
    const p = this.get(
      'SELECT students, institution, supervisor, deadline FROM project WHERE id = ?',
      projectId
    )
    if (!p) throw new Error('Mémoire introuvable')
    const editions = this.all(
      `SELECT e.id, e.title, e.status, e.created_at, d.content, d.revision
         FROM edition e JOIN document d ON d.edition_id = e.id
        WHERE e.project_id = ? AND e.deleted_at IS NULL ORDER BY e.created_at`,
      projectId
    ).map((e) => ({
      title: String(e.title),
      status: String(e.status),
      createdAt: String(e.created_at),
      document: { content: JSON.parse(String(e.content)) as unknown, revision: Number(e.revision) },
      snapshots: this.all(
        'SELECT kind, label, created_at, content FROM snapshot WHERE edition_id = ? ORDER BY created_at',
        String(e.id)
      ).map((s) => ({
        kind: String(s.kind),
        label: s.label === null ? null : String(s.label),
        createdAt: String(s.created_at),
        content: JSON.parse(String(s.content)) as unknown
      }))
    }))
    const ids = new Set<string>()
    for (const e of editions) {
      collectMediaIds(e.document.content, ids)
      for (const snap of e.snapshots) collectMediaIds(snap.content, ids)
    }
    const media: NonNullable<BackupFile['media']> = []
    for (const id of ids) {
      const r = this.get('SELECT mime, width, height, bytes FROM media WHERE id = ?', id)
      if (r) {
        media.push({
          id,
          mime: String(r.mime),
          width: Number(r.width),
          height: Number(r.height),
          data: Buffer.from(r.bytes as Uint8Array).toString('base64')
        })
      }
    }
    return {
      format: 'memoireos-backup',
      version: 1,
      exportedAt: now,
      media,
      project: {
        students: parseStudents(p.students),
        institution: String(p.institution),
        supervisor: String(p.supervisor),
        deadline: p.deadline === null ? null : String(p.deadline)
      },
      editions
    }
  }

  /** Recrée un mémoire à partir d'une copie de secours, avec de nouveaux identifiants (jamais d'écrasement). */
  importProject(file: unknown, now = new Date().toISOString()): string {
    const f = file as Partial<BackupFile> | null
    if (
      !f ||
      f.format !== 'memoireos-backup' ||
      f.version !== 1 ||
      !f.project ||
      !Array.isArray(f.editions) ||
      f.editions.length === 0
    ) {
      throw new Error('Ce fichier n’est pas une copie de secours MémoireOS valide')
    }
    for (const e of f.editions) {
      if (!e || !isDoc(e.document?.content))
        throw new Error('La copie de secours contient un document invalide')
    }
    const projectId = randomUUID()
    this.tx(() => {
      for (const m of f.media ?? []) {
        const bytes = Buffer.from(String(m?.data ?? ''), 'base64')
        // L'empreinte doit correspondre au contenu : une image altérée est ignorée
        if (bytes.byteLength === 0 || createHash('sha256').update(bytes).digest('hex') !== m.id)
          continue
        if (!MEDIA_TYPES.includes(String(m.mime))) continue
        this.run(
          'INSERT OR IGNORE INTO media (id, mime, width, height, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          m.id,
          String(m.mime),
          Number(m.width) || 1,
          Number(m.height) || 1,
          bytes,
          now
        )
      }
      this.run(
        `INSERT INTO project (id, students, institution, supervisor, deadline, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        projectId,
        JSON.stringify((f.project?.students ?? []).map(String)),
        String(f.project?.institution ?? ''),
        String(f.project?.supervisor ?? ''),
        f.project?.deadline ? String(f.project.deadline) : null,
        now,
        now
      )
      for (const e of f.editions ?? []) {
        const editionId = randomUUID()
        this.run(
          `INSERT INTO edition (id, project_id, title, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
          editionId,
          projectId,
          String(e.title ?? ''),
          e.status === 'archived' ? 'archived' : 'active',
          String(e.createdAt ?? now),
          now
        )
        this.run(
          `INSERT INTO document (edition_id, content, revision, updated_at) VALUES (?, ?, ?, ?)`,
          editionId,
          JSON.stringify(e.document.content),
          Number(e.document.revision) || 0,
          now
        )
        for (const s of e.snapshots ?? []) {
          if (!isDoc(s.content)) continue
          this.run(
            `INSERT INTO snapshot (id, edition_id, kind, label, content, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
            randomUUID(),
            editionId,
            String(s.kind ?? 'auto'),
            s.label ? String(s.label) : null,
            JSON.stringify(s.content),
            String(s.createdAt ?? now)
          )
        }
      }
    })
    return projectId
  }
}
