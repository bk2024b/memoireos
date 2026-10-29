import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { AuthResult, AuthStatus } from '../../shared/ipc'

export interface AsyncStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

interface AuthErrorLike {
  message?: string
  code?: string
  name?: string
  status?: number
}

/** Messages d'erreur en français, sans jargon. */
export function translateAuthError(error: AuthErrorLike): string {
  const code = error.code ?? ''
  const message = (error.message ?? '').toLowerCase()
  if (
    error.name === 'AuthRetryableFetchError' ||
    error.status === 0 ||
    message.includes('fetch failed') ||
    message.includes('network')
  ) {
    return 'Impossible de joindre le serveur. Vérifie ta connexion Internet : tu peux continuer à écrire sans compte.'
  }
  switch (code) {
    case 'invalid_credentials':
      return 'Adresse e-mail ou mot de passe incorrect.'
    case 'email_not_confirmed':
      return 'Confirme d’abord ton adresse e-mail avec le lien reçu par courrier, puis reconnecte-toi.'
    case 'user_already_exists':
    case 'email_exists':
      return 'Un compte existe déjà avec cette adresse e-mail. Connecte-toi plutôt.'
    case 'weak_password':
      return 'Ce mot de passe est trop faible. Choisis-en un plus long et moins courant.'
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Cette adresse e-mail n’est pas valide.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Trop de tentatives. Patiente quelques minutes avant de réessayer.'
    case 'signup_disabled':
      return 'Les inscriptions sont désactivées sur le serveur.'
  }
  if (message.includes('invalid login credentials'))
    return 'Adresse e-mail ou mot de passe incorrect.'
  if (message.includes('email not confirmed'))
    return 'Confirme d’abord ton adresse e-mail avec le lien reçu par courrier, puis reconnecte-toi.'
  if (message.includes('already registered'))
    return 'Un compte existe déjà avec cette adresse e-mail. Connecte-toi plutôt.'
  return 'La connexion a échoué. Réessaie dans un instant.'
}

const toStatus = (configured: boolean, session: Session | null): AuthStatus => ({
  configured,
  user: session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null
})

/**
 * Compte utilisateur. Sans adresse ni clé de serveur, le service est « non configuré » et l'application
 * fonctionne en local. Une session enregistrée reste valable hors ligne : se déconnecter est une action explicite.
 */
export class AuthService {
  private readonly client: SupabaseClient | null = null

  constructor(options: {
    url?: string
    key?: string
    storage: AsyncStorage
    onChange: (status: AuthStatus) => void
  }) {
    if (options.url && options.key) {
      this.client = createClient(options.url, options.key, {
        auth: {
          storage: options.storage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      })
      this.client.auth.onAuthStateChange((_event, session) =>
        options.onChange(toStatus(true, session))
      )
    }
  }

  async status(): Promise<AuthStatus> {
    if (!this.client) return { configured: false, user: null }
    const { data } = await this.client.auth.getSession()
    return toStatus(true, data.session)
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    if (!this.client)
      return { ok: false, message: 'Le compte n’est pas configuré sur cette installation.' }
    const { error } = await this.client.auth.signInWithPassword({ email: email.trim(), password })
    return error ? { ok: false, message: translateAuthError(error) } : { ok: true }
  }

  async signUp(email: string, password: string): Promise<AuthResult> {
    if (!this.client)
      return { ok: false, message: 'Le compte n’est pas configuré sur cette installation.' }
    const { data, error } = await this.client.auth.signUp({ email: email.trim(), password })
    if (error) return { ok: false, message: translateAuthError(error) }
    // Adresse déjà inscrite : le serveur répond sans erreur mais sans identité (protection contre l'énumération)
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        ok: false,
        message: 'Un compte existe déjà avec cette adresse e-mail. Connecte-toi plutôt.'
      }
    }
    return data.session ? { ok: true } : { ok: true, needsConfirmation: true }
  }

  /** Déconnexion locale : fonctionne aussi sans connexion Internet. */
  async signOut(): Promise<void> {
    await this.client?.auth.signOut({ scope: 'local' })
  }
}
