import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { beforeEach, expect, test, vi } from 'vitest'
import App from './App'

// Automated WCAG checks with axe-core, the engine behind the axe DevTools extension and Lighthouse.
// jsdom doesn't load index.html or the CSS, so the page title and language are set here, and colour
// contrast is left to the manual Lighthouse and axe DevTools runs (see docs/accessibility.md).

const sse = (...tokens: string[]) =>
  tokens.map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`).join('') +
  'data: [DONE]\n\n'

function mockServers({ models = ['qwen-4b'], page = () => Response.json({ title: 'Sea facts', text: 'Salty.', truncated: false }) } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/models') return Response.json({ data: models.map((id) => ({ id })) })
      if (url === '/tools/fetch-page') return page()
      return new Response(sse('A short ', 'reply.'))
    }),
  )
}

async function expectNoViolations() {
  const results = await axe.run(document, { rules: { 'color-contrast': { enabled: false } } })
  // List each violation with the elements it found, so a failure says what to fix
  const found = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(found).toEqual([])
}

beforeEach(() => {
  document.title = 'Chatbot: local AI chat and page summarizer'
  document.documentElement.lang = 'en'
})

test('Chat tab has no axe violations', async () => {
  mockServers()
  render(<App />)
  await screen.findByRole('option', { name: 'qwen-4b' })
  await expectNoViolations()
})

test('Chat with messages has no axe violations', async () => {
  mockServers()
  render(<App />)
  const user = userEvent.setup()
  await screen.findByRole('option', { name: 'qwen-4b' })
  await user.type(screen.getByRole('textbox', { name: 'Message' }), 'hi{Enter}')
  await screen.findByText('A short reply.')
  await expectNoViolations()
})

test('the no-models banner has no axe violations', async () => {
  mockServers({ models: [] })
  render(<App />)
  await screen.findByRole('alert')
  await expectNoViolations()
})

test('Summarize Page with a summary has no axe violations', async () => {
  mockServers()
  render(<App />)
  const user = userEvent.setup()
  await screen.findByRole('option', { name: 'qwen-4b' })
  await user.click(screen.getByRole('tab', { name: 'Summarize Page' }))
  await user.type(screen.getByRole('textbox', { name: 'Page URL' }), 'https://example.com/sea')
  await user.click(screen.getByRole('button', { name: 'Summarize' }))
  await screen.findByText('A short reply.')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Summarize' })).toBeTruthy())
  await expectNoViolations()
})

test('Summarize Page with an error has no axe violations', async () => {
  mockServers({ page: () => Response.json({ error: 'That address is not allowed' }, { status: 403 }) })
  render(<App />)
  const user = userEvent.setup()
  await screen.findByRole('option', { name: 'qwen-4b' })
  await user.click(screen.getByRole('tab', { name: 'Summarize Page' }))
  await user.type(screen.getByRole('textbox', { name: 'Page URL' }), 'http://127.0.0.1/')
  await user.click(screen.getByRole('button', { name: 'Summarize' }))
  await screen.findByRole('alert')
  await expectNoViolations()
})