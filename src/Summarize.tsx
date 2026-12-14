import { useEffect, useRef, useState, type FormEvent } from 'react'
import { fetchPage, streamChat } from './api'

const SUMMARY_PROMPT = 
    'Summarize the web page below in three to five short sentences. Give only the gist, with no preamble.'

function Summarize({ model }: { model: string }) {
    const [url, setUrl] = useState('')
    const [status, setStatus] = useState<'idle' | 'fetching' | 'summarizing'>('idle')
    const [title, setTitle] = useState('')
    const [truncated, setTruncated] = useState(false)
    const [summary, setSummary] = useState('')
    const [error, setError] = useState<string | null>(null)
    // read out by screen readers: progress, then the finished summary
    const [announcement, setAnnouncement] = useState('')
    const controllerRef = useRef<AbortController | null>(null)
    const urlRef = useRef<HTMLInputElement>(null)

    // When Summarize and Stop swap, the focused button disappears and focus falls back to the page.
    // Put it back on the URL field so keyboard users keep their place.
    const busy = status !== 'idle'
    const wasBusy = useRef(busy)
    useEffect (() => {
      if (wasBusy.current !== busy && document.activeElement === document.body) {
        urlRef.current?.focus()
      }
      wasBusy.current = busy
    }, [busy])

    async function handleSubmit(e: FormEvent) {
        e.preventDefault()
        if (!url.trim() || !model || status !== 'idle') return
        
        setTitle('')
        setTruncated(false)
        setSummary('')
        setError(null)
        setStatus('fetching')
        setAnnouncement('')

        const controller = new AbortController()
        controllerRef.current = controller
        // Only announce fetching if it takes a moment. A fast failure would otherwise be read out first,
        // then followed by a stale "fetching the page" announcement
        const fetchingTimer = setTimeout(() => setAnnouncement('Fetching the page...'), 1000)

        try {
            const page = await fetchPage(url.trim(), controller.signal)
            clearTimeout(fetchingTimer)
            setTitle(page.title)
            setTruncated(page.truncated)
            setStatus('summarizing')
            setAnnouncement(`Summarizing ${page.title}...`)

            let text = ''
            await streamChat(
                model,
                [
                    { role: 'system', content: SUMMARY_PROMPT },
                    { role: 'user', content: `${page.title}\n\n${page.text}` },
                ],
                (token) => {
                  text += token
                  setSummary((prev) => prev + token)
                },
                controller.signal,
            ) 

            const note = page.truncated ? ' Only the first part of the page was used.' : ''
            setAnnouncement(`Summary of ${page.title}: ${text}${note}`)
        } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
              setAnnouncement('Stopped.')
              return
            }
            setAnnouncement('')
            setError(err instanceof Error ? err.message : 'Request failed')
        } finally {
            clearTimeout(fetchingTimer)
            setStatus('idle')
            controllerRef.current = null
        }
    }

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <form onSubmit={handleSubmit} className="flex gap-2 pb-2">
                <label htmlFor="page-url" className="sr-only">
                  Page URL
                </label>
                <input
                  id="page-url"
                  ref={urlRef}
                  type="url"
                  required
                  value={url}
                  placeholder="https://example.com/article"
                  onChange={(e) => setUrl(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-500 bg-transparent p-2"
                />
                {status === 'idle' ? (
                    <button
                      key="summarize"
                      type="submit"
                      disabled={!url.trim() || !model}
                      className="rounded-lg bg-blue-600 px-4 text-white disabled:opacity-50"
                    >
                      Summarize
                    </button>
                ) : (
                  <button
                    key="stop"
                    type="button"
                    onClick={() => controllerRef.current?.abort()}
                    className="rounded-lg bg-slate-700 px-4 text-white"
                  >
                    Stop
                  </button>
                )}
            </form>
         <div className="flex-1 overflow-y-auto py-2">
              {status === 'fetching' && <p className="text-slate-500 dark:text-slate-400">Fetching the page...</p>}
              {title && <h2 className="pb-2 text-lg font-semibold">{title}</h2>}
              {truncated && (
                <p className="pb-2 text-sm text-slate-500 dark:text-slate-400">
                  The page was long, so only the first part was summarized.
                </p>
              )}
              <p className="whitespace-pre-wrap break-words">{summary}</p>
              {error && (
                <p role="alert" className="py-2 text-red-600 dark:text-red-400">
                  {error}
              </p>)}
            </div>
            <p role="status" className="sr-only">
              {announcement}
            </p>
        </div>
    )
}

export default Summarize