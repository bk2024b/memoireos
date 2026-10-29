/** Contrats entre l'interface et le processus principal (base locale). */

export interface ProjectSummary {
  id: string
  /** Thème de l'édition active (peut être vide au début). */
  title: string
  students: string[]
  institution: string
  updatedAt: string
  activeEditionId: string
}

export interface NewProjectInput {
  title: string
  students: string[]
  institution: string
  supervisor?: string
  deadline?: string
}

export interface OpenEdition {
  editionId: string
  projectId: string
  title: string
  students: string[]
  institution: string
  /** Document de l'éditeur, en JSON. */
  content: string
  revision: number
}

export interface SaveResult {
  revision: number
  savedAt: string
}

export interface FileResult {
  canceled: boolean
  path?: string
  error?: string
  projectId?: string
}

/** Compte utilisateur (Supabase). */
export interface AuthStatus {
  /** Faux si l'adresse et la clé du serveur ne sont pas renseignées : l'application reste utilisable en local. */
  configured: boolean
  user: { id: string; email: string } | null
}

export interface AuthResult {
  ok: boolean
  /** Message clair en français, à afficher tel quel. */
  message?: string
  /** Inscription réussie mais adresse e-mail à confirmer avant de se connecter. */
  needsConfirmation?: boolean
}

/** Image enregistrée dans la base locale (identifiée par l'empreinte SHA-256 de son contenu). */
export interface MediaInfo {
  id: string
  mime: string
  width: number
  height: number
}

export interface MediaData {
  mime: string
  bytes: Uint8Array
}
