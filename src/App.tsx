import { useEffect, useState, type KeyboardEvent } from 'react'
import { getModels } from './api'
import Chat from './Chat'
import { load, save } from './storage'
import Summarize from './Summarize'

const tabs = [
  { id: 'chat', label: 'Chat' },
  { id: 'summarize', label: 'Summarize Page' },
] as const

type Tab = (typeof tabs)[number]['id']

function App() {
  const [models, setModels] = useState<string[]>([])
  const [model, setModel] = useState('')
  const [modelsReady, setModelsReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('chat')

  function loadModels() {
    getModels()
      .then((ids) => {
        const chatModels = ids.filter((id) => !id.includes('embed'))
        setModels(chatModels)
        const saved = load('model', '')
        setModel(chatModels.includes(saved) ? saved : (chatModels[0] ?? ''))
      })
      .catch((err) => setError(err.message))
      .finally(() => setModelsReady(true))
  }
  
  useEffect(() => {
    loadModels()
  }, [])

  // Arrow keys, Home and End move between tabs (the ARIA tabs pattern) and Tab moves on to the panel
  function handleTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const current = tabs.findIndex((t) => t.id === tab)
    let next: number
    if (e.key === 'ArrowRight') next = (current + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    else return

    e.preventDefault()
    setTab(tabs[next].id)
    document.getElementById(`tab-${tabs[next].id}`)?.focus()
  }

  return (
    <div className="mx-auto flex h-screen max-w-2xl flex-col p-4">
      <header className="pb-2 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">Chatbot</h1>
        <label htmlFor="model" className="text-sm">
          Model
        </label>
        <select
          id="model"
          value={model}
          onChange={(e) => {
            setModel(e.target.value)
            save('model', e.target.value)
          }}
          className="max-w-full rounded-lg border border-slate-500 bg-transparent p-1 text-sm dark:bg-slate-900"
        >
          {models.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        <div
          role="tablist"
          aria-label="Mode"
          onKeyDown={handleTabKeyDown}
          className="flex gap-4 border-b border-slate-300 pb-2 dark:border-slate-600"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={tab === t.id ? 'font-semibold' : 'text-slate-500 dark:text-slate-400'}
            >
              {t.label}
            </button>
          ))}
        </div>

        {modelsReady && models.length === 0 && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
            <p role="alert">{error ?? 'No models found. Load one in LM studio, then try again.'}</p>
            <button
              type="button"
              onClick={() => {
                // The banner (and this button) disappears while reloading, so move focus somewhere that stays
                document.getElementById('model')?.focus()
                setError(null)
                setModelsReady(false)
                loadModels()
              }}
              className="rounded-lg border border-amber-700 px-3 py-1"
            >
              Try again
          </button>
        </div>
        )}
      
        <div
          id="panel-chat"
          role="tabpanel"
          aria-labelledby="tab-chat"
          hidden={tab !== 'chat'}
          className="flex min-h-0 flex-1 flex-col pt-2"
        >
          <Chat model={model} />
        </div>
        <div
          id="panel-summarize"
          role="tabpanel"
          aria-labelledby="tab-summarize"
          hidden={tab !== 'summarize'}
          className="flex min-h-0 flex-1 flex-col pt-2"
        >
          <Summarize model={model} />
        </div>
      </main>
    </div>
  )
}

export default App