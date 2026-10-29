import { useCallback, useEffect, useState } from 'react'
import type { ProjectSummary } from '@shared/ipc'
import { db } from '../../api/db'
import AccountBar from '../../components/AccountBar'
import './HomeScreen.css'

const fmt = (iso: string): string =>
  new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

export default function HomeScreen({
  onOpen,
  onPrototypes
}: {
  onOpen: (editionId: string) => void
  onPrototypes: () => void
}): React.JSX.Element {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [title, setTitle] = useState('')
  const [students, setStudents] = useState('')
  const [institution, setInstitution] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const refresh = useCallback(async (): Promise<void> => {
    setProjects(await db.listProjects())
  }, [])
  useEffect(() => {
    let alive = true
    void db.listProjects().then((list) => {
      if (alive) setProjects(list)
    })
    return () => {
      alive = false
    }
  }, [])

  const create = async (): Promise<void> => {
    setError('')
    const p = await db.createProject({
      title,
      students: students
        .split(/[,\n;]/)
        .map((s) => s.trim())
        .filter(Boolean),
      institution
    })
    setTitle('')
    setStudents('')
    setInstitution('')
    onOpen(p.activeEditionId)
  }

  const exportBackup = async (p: ProjectSummary): Promise<void> => {
    setError('')
    setNote('')
    const r = await db.exportProject(p.id, p.title || 'memoire')
    if (r.error) setError(r.error)
    else if (!r.canceled) setNote(`Copie de secours enregistrée : ${r.path}`)
  }

  const importBackup = async (): Promise<void> => {
    setError('')
    setNote('')
    const r = await db.importProject()
    if (r.error) setError(r.error)
    else if (!r.canceled) {
      setNote('Copie de secours importée : le mémoire a été ajouté à la liste.')
      await refresh()
    }
  }

  const remove = async (p: ProjectSummary): Promise<void> => {
    if (
      !window.confirm(
        `Retirer « ${p.title || 'Sans titre'} » de la liste ? Il reste conservé sur cet ordinateur.`
      )
    )
      return
    await db.deleteProject(p.id)
    await refresh()
  }

  return (
    <div className="home">
      <div className="home-top">
        <AccountBar />
      </div>
      <div className="home-inner">
        <section className="home-list">
          <div>
            <h1>Mes mémoires</h1>
            <p className="sub">Tout est enregistré automatiquement sur cet ordinateur.</p>
          </div>
          {projects === null && <p>Chargement…</p>}
          {projects?.length === 0 && (
            <div className="home-empty">
              Aucun mémoire pour l’instant. Crée le premier avec le formulaire.
            </div>
          )}
          {projects?.map((p) => (
            <article key={p.id} className="home-card">
              <div className="title">{p.title || 'Sans titre'}</div>
              <p className="meta">
                {[p.students.join(', '), p.institution].filter(Boolean).join(' · ') ||
                  'Étudiants et établissement à renseigner'}
                {' — modifié le '}
                {fmt(p.updatedAt)}
              </p>
              <div className="home-actions">
                <button className="primary" onClick={() => onOpen(p.activeEditionId)}>
                  Continuer à écrire
                </button>
                <button onClick={() => void exportBackup(p)}>Copie de secours…</button>
                <button className="link" onClick={() => void remove(p)}>
                  Retirer de la liste
                </button>
              </div>
            </article>
          ))}
          {note && (
            <div className="home-note" role="status">
              {note}
            </div>
          )}
          {error && (
            <div className="home-error" role="alert">
              {error}
            </div>
          )}
          <div className="home-actions">
            <button onClick={() => void importBackup()}>Importer une copie de secours…</button>
            <button className="link" onClick={onPrototypes}>
              Prototypes de l’étape 1
            </button>
          </div>
        </section>

        <section className="home-form">
          <h2>Nouveau mémoire</h2>
          <label htmlFor="h-title">Thème du mémoire (facultatif)</label>
          <input id="h-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <label htmlFor="h-stu">Étudiant(s), séparés par une virgule</label>
          <input
            id="h-stu"
            value={students}
            onChange={(e) => setStudents(e.target.value)}
            placeholder="Nom Prénom"
          />
          <label htmlFor="h-inst">Établissement</label>
          <input id="h-inst" value={institution} onChange={(e) => setInstitution(e.target.value)} />
          <div style={{ marginTop: 16 }}>
            <button className="primary" onClick={() => void create()}>
              Créer le mémoire
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
