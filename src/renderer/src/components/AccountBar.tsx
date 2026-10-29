import { useEffect, useState } from 'react'
import type { AuthStatus } from '@shared/ipc'
import { auth } from '../api/auth'
import './AccountBar.css'

type Mode = 'signin' | 'signup'

export default function AccountBar(): React.JSX.Element {
  const [status, setStatus] = useState<AuthStatus | null>(null)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null)

  useEffect(() => {
    let alive = true
    void auth.status().then((s) => {
      if (alive) setStatus(s)
    })
    const off = auth.onChange((s) => setStatus(s))
    return () => {
      alive = false
      off()
    }
  }, [])

  const close = (): void => {
    setOpen(false)
    setMessage(null)
    setPassword('')
  }

  const submit = async (): Promise<void> => {
    setMessage(null)
    if (!email.trim() || !password) {
      setMessage({ kind: 'err', text: 'Renseigne ton adresse e-mail et ton mot de passe.' })
      return
    }
    if (mode === 'signup' && password.length < 8) {
      setMessage({ kind: 'err', text: 'Le mot de passe doit contenir au moins 8 caractères.' })
      return
    }
    setBusy(true)
    const result =
      mode === 'signin' ? await auth.signIn(email, password) : await auth.signUp(email, password)
    setBusy(false)
    if (!result.ok) {
      setMessage({ kind: 'err', text: result.message ?? 'La connexion a échoué.' })
    } else if (result.needsConfirmation) {
      setMessage({
        kind: 'ok',
        text: 'Compte créé. Un e-mail de confirmation vient de t’être envoyé : clique sur le lien, puis reviens te connecter ici.'
      })
      setMode('signin')
      setPassword('')
    } else {
      close()
    }
  }

  if (!status) return <div className="acct" />

  return (
    <div className="acct">
      {!status.configured && <span>Mode local · compte non configuré</span>}
      {status.configured && status.user && (
        <>
          <span>
            <span className="acct-dot" style={{ background: '#16a34a' }} />
            {status.user.email}
          </span>
          <button onClick={() => void auth.signOut()}>Se déconnecter</button>
        </>
      )}
      {status.configured && !status.user && (
        <>
          <span>
            <span className="acct-dot" style={{ background: '#9ca3af' }} />
            Sans compte (tout reste sur cet ordinateur)
          </span>
          <button onClick={() => setOpen(true)}>Se connecter ou créer un compte</button>
        </>
      )}

      {open && (
        <div className="acct-overlay" role="presentation">
          <div className="acct-dialog" role="dialog" aria-modal="true" aria-labelledby="acct-title">
            <h2 id="acct-title">{mode === 'signin' ? 'Connexion' : 'Créer un compte'}</h2>
            <p>
              Le compte sert à sauvegarder en ligne et à partager avec ton binôme. Tu peux écrire
              sans compte.
            </p>
            <div className="acct-tabs">
              <button className={mode === 'signin' ? 'on' : ''} onClick={() => setMode('signin')}>
                Se connecter
              </button>
              <button className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>
                Créer un compte
              </button>
            </div>
            <label htmlFor="acct-email">Adresse e-mail</label>
            <input
              id="acct-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label htmlFor="acct-pass">Mot de passe</label>
            <input
              id="acct-pass"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void submit()}
            />
            {message && (
              <div
                className={`acct-msg ${message.kind}`}
                role={message.kind === 'err' ? 'alert' : 'status'}
              >
                {message.text}
              </div>
            )}
            <div className="acct-actions">
              <button onClick={close}>Fermer</button>
              <button className="primary" disabled={busy} onClick={() => void submit()}>
                {busy ? 'Un instant…' : mode === 'signin' ? 'Se connecter' : 'Créer le compte'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
