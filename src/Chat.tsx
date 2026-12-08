import { useEffect, useRef, useState, type FormEvent } from 'react'
import { streamChat, type Message } from './api'
import { save, load } from './storage'

function Chat({ model }: { model: string }) {
  // Models is a list of all models, while Model is the currently selected model. 
  const [messages, setMessages] = useState<Message[]>(() => load('messages', []))
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [systemPrompt, setSystemPrompt] = useState(() => load('systemPrompt', ''))
  
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const controllerRef = useRef<AbortController | null>(null)

  // Read out by screen readers: the finished reply, or that it was stopped (never each token)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    // Wait until streaming is done so we don't write on every token
    if (!loading) save('messages', messages)
  }, [messages, loading])

  useEffect(() => {
    // Jump instead of gliding for people who've asked their system for less motion
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    bottomRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth'})
  }, [messages])
  
  // When Send and Stop swap, the focused button disappears and focus falls back to the page.
  // Put it back on the message box so keyboard users keep their place.
  const wasLoading = useRef(loading)
  useEffect(() => {
    if (wasLoading.current !== loading && document.activeElement === document.body) {
      inputRef.current?.focus()
    }
    wasLoading.current = loading
  }, [loading])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const text = input.trim()
    if (!text || !model || loading) return

    const history: Message[] = [...messages, { role: 'user', content: text}]
    setMessages([...history, { role: 'assistant', content: '' }])
    setInput('')
    setError(null)
    setAnnouncement('')
    setLoading(true)

    const controller = new AbortController()
    controllerRef.current = controller

    try{
      // The system prompt is sent with every request, but not stored in the visible history
      const prompt = systemPrompt.trim()
      const payload: Message[] = prompt ? [{role: 'system', content: prompt}, ...history] : history
      let reply = ''
      await streamChat(model, payload, (token) => {
        reply += token
        setMessages((prev) => {
          const last = prev[prev.length -1]
          return [...prev.slice(0, -1), { ...last, content: last.content + token }]
        })
      }, controller.signal,
    )
      setAnnouncement(`Assistant: ${reply}`)
    } catch (err) {
      // Stopping on purpose isn't an error, keep whatever text has arrived
      if (err instanceof DOMException && err.name === 'AbortError') {
        setAnnouncement('Stopped.')
        return
      }
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      // don't leave an empty bubble behind if request failed or was stopped early
      setMessages((prev) => (prev[prev.length-1]?.content === '' ? prev.slice(0, -1) : prev))
      setLoading(false)
      controllerRef.current = null
    }
  }

  function handleStop() {
    controllerRef.current?.abort()
  }

  return (
    <div>
      <div className="pb-2 flex items-center gap-2">
        <details className="flex-1">
          <summary id="system-prompt-label" className="cursor-pointer text-slate-500 dark:text-slate-400">System Prompt</summary>
          <textarea
            aria-labelledby="system-prompt-label"
            rows={3}
            value={systemPrompt}
            placeholder="e.g. You are a concise assistant. Keep answers short."
            onChange={(e) => {
              setSystemPrompt(e.target.value)
              save('systemPrompt', e.target.value)
            }}
            className="mt-2 w-full resize-none rounded-lg border border-slate-500 bg-transparent p-2"
          />
        </details>
        <button
          type="button"
          onClick={() => setMessages([])}
          disabled={loading}
          className="rounded-lg border border-slate-500 px-2 text-sm disabled:opacity-50"
        >
          New Chat
        </button>
      </div>
      
      <div className="flex-1 space-y-3 overflow-y-auto py-2">
        {messages.map((m, i) => (
          <div
             key={i}
             data-role={m.role}
             className={
              m.role === 'user'
                ? 'ml-auto max-w-[80%] whitespace-pre-wrap break-words rounded-lg bg-blue-600 px-3 py-2 text-white'
                : 'max-w-[80%] whitespace-pre-wrap break-words rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-800'
             }
          >
            <span className="sr-only">{m.role === 'user' ? 'You: ' : 'Assistant: '}</span>
            {m.content}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {error && (
        <p role="alert" className="py-2 text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>

      <form onSubmit={handleSubmit} className="flex gap-2 pt-2">
        <label htmlFor="chat-input" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-input"
          ref={inputRef}
          rows={2}
          value={input}
          placeholder="Ask something"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
          className="flex-1 resize-none rounded-lg border border-slate-500 bg-transparent p-2"
        />
        {loading? (
          <button
            key="stop"
            type="button"
            onClick={handleStop}
            className="rounded-lg bg-slate-700 px-4 text-white"
          >
            Stop
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            disabled={!input.trim() || !model}
            className="rounded-lg bg-blue-600 px-4 text-white disabled:opacity-50"
          >
            Send
          </button>
        )}
      </form>
    </div>
  )
}

export default Chat
