import { useState } from 'react'
import EditorLab from './screens/editor-lab/EditorLab'
import HomeScreen from './screens/home/HomeScreen'
import PaginationLab from './screens/pagination-lab/PaginationLab'
import ProjectEditor from './screens/project/ProjectEditor'
import SourcesLab from './screens/sources-lab/SourcesLab'

type Route =
  | { name: 'home' }
  | { name: 'editor'; editionId: string }
  | { name: 'prototypes'; tab: 'editor' | 'lab' | 'sources' }

function App(): React.JSX.Element {
  const [route, setRoute] = useState<Route>({ name: 'home' })

  if (route.name === 'home') {
    return (
      <HomeScreen
        onOpen={(editionId) => setRoute({ name: 'editor', editionId })}
        onPrototypes={() => setRoute({ name: 'prototypes', tab: 'editor' })}
      />
    )
  }

  if (route.name === 'editor') {
    return <ProjectEditor editionId={route.editionId} onBack={() => setRoute({ name: 'home' })} />
  }

  const tab = route.tab
  const button = (id: 'editor' | 'lab' | 'sources', label: string): React.JSX.Element => (
    <button
      onClick={() => setRoute({ name: 'prototypes', tab: id })}
      style={{
        minHeight: 32,
        padding: '0 12px',
        border: '1px solid #0f766e',
        borderRadius: 8,
        background: tab === id ? '#0f766e' : '#fff',
        color: tab === id ? '#fff' : '#0f766e'
      }}
    >
      {label}
    </button>
  )
  return (
    <>
      <div style={{ position: 'fixed', top: 6, right: 24, zIndex: 50, display: 'flex', gap: 8 }}>
        <button
          onClick={() => setRoute({ name: 'home' })}
          style={{
            minHeight: 32,
            padding: '0 12px',
            border: '1px solid #d9d4c8',
            borderRadius: 8,
            background: '#fff'
          }}
        >
          Accueil
        </button>
        {button('editor', 'Éditeur')}
        {button('lab', 'Lecture seule')}
        {button('sources', 'Sources')}
      </div>
      {tab === 'editor' && <EditorLab />}
      {tab === 'lab' && <PaginationLab />}
      {tab === 'sources' && <SourcesLab />}
    </>
  )
}

export default App
