import { DatabaseSync } from 'node:sqlite'

/**
 * Migrations de la base locale : la position dans la liste = numéro de version (PRAGMA user_version).
 * Ne jamais modifier une migration déjà livrée : en ajouter une nouvelle.
 */
const MIGRATIONS: string[] = [
  // v1 : projets, éditions, document, instantanés de sécurité
  `
  CREATE TABLE project (
    id          TEXT PRIMARY KEY,
    students    TEXT NOT NULL DEFAULT '[]',
    institution TEXT NOT NULL DEFAULT '',
    supervisor  TEXT NOT NULL DEFAULT '',
    deadline    TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
  );
  CREATE TABLE edition (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES project(id),
    title       TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'active',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
  );
  CREATE INDEX edition_project ON edition(project_id);
  CREATE TABLE document (
    edition_id  TEXT PRIMARY KEY REFERENCES edition(id),
    content     TEXT NOT NULL,
    revision    INTEGER NOT NULL DEFAULT 0,
    updated_at  TEXT NOT NULL
  );
  CREATE TABLE snapshot (
    id          TEXT PRIMARY KEY,
    edition_id  TEXT NOT NULL REFERENCES edition(id),
    kind        TEXT NOT NULL,
    label       TEXT,
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX snapshot_edition ON snapshot(edition_id, created_at);
  `,
  // v2 : images des mémoires (identifiant = empreinte SHA-256 du contenu : deux fois la même image = un seul exemplaire)
  `
  CREATE TABLE media (
    id          TEXT PRIMARY KEY,
    mime        TEXT NOT NULL,
    width       INTEGER NOT NULL,
    height      INTEGER NOT NULL,
    bytes       BLOB NOT NULL,
    created_at  TEXT NOT NULL
  );
  `
]

function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (let v = row.user_version; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}

/**
 * Ouvre la base locale. Mode journal (WAL) + synchronisation complète : une écriture validée
 * survit à une coupure brutale de l'application ou de l'ordinateur.
 */
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = FULL')
  db.exec('PRAGMA foreign_keys = ON')
  migrate(db)
  return db
}
