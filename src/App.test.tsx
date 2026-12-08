import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import App from './App'

const encoder = new TextEncoder()
const chunk = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`

type Request = { model: string; messages: { role: string; content: string }[] }

let requests: Request[]
let push: (text: string) => void
let finish: () => void

// stands in for LM Studio: /models answers at once, the chat reply is fed by hand through push and finish
function mockLmStudio(models = ['text-embedding-x', 'qwen-4b']) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/models') return Response.json({ data: models.map((id) => ({ id })) })

      requests.push(JSON.parse(init?.body as string))
      let controller!: ReadableStreamDefaultController<Uint8Array>
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          controller = c
          init?.signal?.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError')))
        },
      })
      push = (text) => controller.enqueue(encoder.encode(text))
      finish = () => {
        push('data: [DONE]\n\n')
        controller.close()
      }
      return new Response(body)
    }),
  )
}

async function send(text: string) {
  const user = userEvent.setup()
  await screen.findByRole('option', { name: 'qwen-4b' })
  await user.type(screen.getByPlaceholderText('Ask something'), `${text}{Enter}`)
  return user
}

const bubbles = () => document.querySelectorAll('[data-role]')

beforeEach(() => {
  requests = []
  mockLmStudio()
})

test('lists chat models and leaves out embedding models', async () => {
  render(<App />)
  await screen.findByRole('option', { name: 'qwen-4b' })
  expect(screen.queryByRole('option', { name: 'text-embedding-x' })).toBeNull()
})

test('sends the message and shows the reply as it streams in', async () => {
  render(<App />)
  await send('hi')

  await waitFor(() => expect(requests).toHaveLength(1))
  expect(requests[0]).toEqual({ model: 'qwen-4b', messages: [{ role: 'user', content: 'hi' }], stream: true })

  push(chunk('Hel'))
  await screen.findByText('Hel')
  push(chunk('lo'))
  await screen.findByText('Hello')
  finish()
  await screen.findByRole('button', { name: 'Send' })
})

test('sends earlier turns and the system prompt with the next message', async () => {
  render(<App />)
  const user = await send('one')
  await waitFor(() => expect(requests).toHaveLength(1))
  push(chunk('first reply'))
  await screen.findByText('first reply')
  finish()
  await screen.findByRole('button', { name: 'Send' })

  await user.type(screen.getByPlaceholderText(/concise assistant/), 'Be brief.')
  await user.type(screen.getByPlaceholderText('Ask something'), 'two{Enter}')
  await waitFor(() => expect(requests).toHaveLength(2))
  expect(requests[1].messages).toEqual([
    { role: 'system', content: 'Be brief.' },
    { role: 'user', content: 'one' },
    { role: 'assistant', content: 'first reply' },
    { role: 'user', content: 'two' },
  ])
})

test('does not send an empty message', async () => {
  render(<App />)
  await send('   ')
  expect(requests).toHaveLength(0)
  expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true)
})

test('Stop ends the reply, keeps the text so far and shows no error', async () => {
  render(<App />)
  const user = await send('hi')
  await waitFor(() => expect(requests).toHaveLength(1))
  push(chunk('partial'))
  await screen.findByText('partial')

  await user.click(screen.getByRole('button', { name: 'Stop' }))
  await screen.findByRole('button', { name: 'Send' })
  expect(screen.getByText('partial')).toBeTruthy()
  expect(document.querySelector('.text-red-600')).toBeNull()
})

test('Stop before the first token removes the empty reply but keeps the question', async () => {
  render(<App />)
  const user = await send('hi')
  await user.click(await screen.findByRole('button', { name: 'Stop' }))
  await screen.findByRole('button', { name: 'Send' })

  expect(screen.getByText('hi')).toBeTruthy()
  expect(bubbles()).toHaveLength(1)
})

test('a failed request shows the error and leaves no empty reply', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url === '/api/models' ? Response.json({ data: [{ id: 'qwen-4b' }] }) : new Response('', { status: 503 }),
    ),
  )
  render(<App />)
  await send('hi')

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe("Can't reach LM studio. Is the server running?")
  expect(bubbles()).toHaveLength(1)
})

test('every control has an accessible name', async () => {
  render(<App />)
  await screen.findByRole('option', { name: 'qwen-4b' })

  expect(screen.getByRole('combobox', { name: 'Model' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Message' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'System Prompt' })).toBeTruthy()

  await userEvent.setup().click(screen.getByRole('tab', { name: 'Summarize Page' }))
  expect(screen.getByRole('textbox', { name: 'Page URL' })).toBeTruthy()
})

test('tabs follow the ARIA tabs pattern and switch with the arrow keys', async () => {
  render(<App />)
  const user = userEvent.setup()
  const chat = await screen.findByRole('tab', { name: 'Chat' })
  const summarize = screen.getByRole('tab', { name: 'Summarize Page'})

  expect(chat.getAttribute('aria-selected')).toBe('true')
  expect(summarize.getAttribute('tabindex')).toBe('-1')
  expect(screen.getByRole('tabpanel', { name: 'Chat' })).toBeTruthy()
  
  chat.focus()
  await user.keyboard('{ArrowRight}')
  expect(summarize.getAttribute('aria-selected')).toBe('true')
  expect(document.activeElement).toBe(summarize)
  expect(screen.getByRole('tabpanel', { name: 'Summarize Page' })).toBeTruthy()
  expect(screen.queryByRole('tabpanel', { name: 'Chat' })).toBeNull()

  await user.keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(chat)
})

test('chat messages say who is speaking', async () => {
  render(<App />)
  await send('hi')
  await waitFor(() => expect(requests).toHaveLength(1))
  push(chunk('hello'))
  finish()
  await screen.findByRole('button', { name: 'Send' })

  const [question, reply] = bubbles()
  expect(question.textContent).toBe('You: hi')
  expect(reply.textContent).toBe('Assistant: hello')
})

test(`announces the finished reply once, not each token`, async () => {
  render(<App />)
  await send('hi')
  await waitFor(() => expect(requests).toHaveLength(1))
  const status = screen.getByRole('status')

  push(chunk('Hel'))
  await screen.findByText('Hel')
  expect(status.textContent).toBe('')

  push(chunk('lo'))
  finish()
  await screen.findByRole('button', { name: 'Send' })
  expect(status.textContent).toBe('Assistant: Hello')
})

test('announces when a reply is stopped', async () => {
  render(<App />)
  const user = await send('hi')
  await user.click(await screen.findByRole('button', { name: 'Stop'}))
  await screen.findByRole('button', { name: 'Send' })
  expect(screen.getByRole('status').textContent).toBe('Stopped.')
})

test('errors and the no-models banner are alerts', async () => {
  mockLmStudio([])
  render(<App />)
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('No models found. Load one in LM studio, then try again.')
})

test('clicking Send keeps keyboard focus on the message box', async () => {
  render(<App />)
  const user = userEvent.setup()
  await screen.findByRole('option', { name: 'qwen-4b' })
  const box = screen.getByRole('textbox', { name: 'Message' })
  await user.type(box, 'hi')
  await user.click(screen.getByRole('button', { name: 'Send' }))

  await screen.findByRole('button', { name: 'Stop' })
  expect(document.activeElement).toBe(box)
})

test('Stop returns keyboard focus to the message box', async () => {
  render(<App />)
  const user = await send('hi')
  const stop = await screen.findByRole('button', { name: 'Stop' })
  stop.focus()
  await user.keyboard('{Enter}')

  await screen.findByRole('button', { name: 'Send' })
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Message'}))
})

test('Try again moves focus to the model picker', async () => {
  mockLmStudio([])
  render(<App />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Model' }))
})

test('auto-scroll glides by default', async () => {
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
  render(<App />)
  await send('hi')
  expect(scroll).toHaveBeenLastCalledWith({ behavior: 'smooth' })
})

test('auto-scroll jumps instead of gliding when reduced motion is on', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)'}))
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
  render(<App />)
  await send('hi')
  expect(scroll).toHaveBeenLastCalledWith({ behavior: 'auto' })
})