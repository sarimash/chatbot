# Chatbot
[![CI](https://github.com/sarimash/chatbot/actions/workflows/ci.yml/badge.svg)](https://github.com/sarimash/chatbot/actions/workflows/ci.yml)

A local-first chatbot and web page summarizer, powered by a model running on your own machine through LM Studio. Conversations stay on your computer; the only outside request is fetching the page you ask it to summarize. 

![Chatbot screenshot](docs/strawberry.png)

## Features

- Streaming replies, with a Stop button that cancels the request
- Model picker (embedding models are hidden)
- Editable system prompt, sent with every request but kept out of the chat history
- Conversation, selected model and system prompt are remembered across reloads
- Clear messages when LM Studio is unreachable or has no model loaded
- Summarize Page: paste a URL and get a 3-5 sentence summary, streamed, with a Stop button

## How it works
![How it works](docs/architecture.svg)

The browser only talks to nginx. nginx serves the built React and forwards `/api/*` to LM Studio's `/v1/*`, with `proxy_buffering off` so tokens reach the browser as they are generated, and forwards `/tools/*` to the api service, which fetches pages for the summarizer.

- **Streaming:** `fetch` with `stream: true`, read through a `ReadableStream` reader. Lines are parsed in `src/sse.ts`, which hands back any half-received line to be joined with the next chunk.
- **Stop:** an `AbortController` cancels the request. Text that has already arrived is kept.
- **System prompt:** added to each request on the way out, never stored with the messages.
- **Fetcher:** the api service (api/src/) fetches the page server-side, since browsers can't fetch other sites because of CORS, then strips scripts, navigation and footers, keeping up to 12,000 characters of text.
- **Summarizer:** uses the fetcher to fetch a page, then the browser sends the text to LM Studio through the same streaming path chat uses, with a built-in system prompt. The api never talks to the model.

## Security
[`safe-fetch.ts`](api/src/safe-fetch.test.ts) and [`ip.ts`](api/src/ip.ts) protect against server-side request forgery (SSRF). The api:
- runs as a non-root user (`USER node`) and isn't published to the host.
- blocks private, loopback, link-local and cloud-metadata addresses, including IPv6 and IPv4-mapped forms.
- re-checks the address on every redirect, stopping with an error after three redirects.
- connects only to the IP it already checked, preventing DNS rebinding (second DNS answer swapping in an untested address) while still checking the TLS certificate against the real hostname.
- has a 10s timeout, 2MB size cap, accepts only HTML and plain text, and rejects compressed responses and credentials in URLs.
- is covered by tests ("safe-fetch.test.ts", "ip.test.ts").
- manual SSRF test cases are in [`docs/user-tests.md`](docs/user-tests.md).
- Dependabot keeps npm packages, Docker base images and GitHub Actions up to date, and CodeQL scans the code on every PR and weekly.

## Accessibility

Targets WCAG 2.1 Level AA, which covers Section 508's requirements for web content.

- **Automated:** axe-core scans five screens as part of `npm test` ([`src/a11y.test.tsx`](src/a11y.test.tsx)), so CI now fails on new violations. Color contrast is checked with axe DevTools and Lighthouse, since the tests run without CSS.
- **Manual:** keyboard-only and screen-reader (NVDA with Chrome, plus a Narrator spot check) passes, with cases in [`docs/user-tests.md`](docs/user-tests.md).
- **Covered:** labelled controls, ARIA tabs with arrow-key navigation, landmarks, announcements for progress, finished replies and errors (never word by word), visible focus that returns to the input after Stop, 4.5:1 text and 3:1 control contrast in light and dark mode, 200% zoom and 320 px reflow, and reduced motion.
- **Results:** Lighthouse went from 3 failed accessibility audits to 0, and axe from 1 issue to 0. The audit and all findings are in [`docs/accessibility.md`](docs/accessibility.md).
- **Known limitations:** a finished reply is read in full, so long replies take a while (press Ctrl to stop the speech.) In NVDA, the "Stopped." announcement is replaced by focus returning to the input.

## Page Fetcher API
`POST /tools/fetch-page`, through nginx at `http://localhost:8080` (or Vite at `:5173` in development).

Request:
```json
{ "url": "https://example.com/article" }
```

Response (200):
```json
{ "title": "Page Title", "text": "Plain text of the page...", "truncated": false }
```

Errors return `{ "error": "message" }`:

| Status | When |
|---|---|
| 400 | Not a valid URL, not http/https, contains a username or password, or the body isn't JSON |
| 403 | The host resolves to a blocked address (private, loopback, link-local, etc.) |
| 404 | Any other path or method |
| 413 | Request body over 10 KB, or page over 2 MB |
| 415 | The page isn't HTML or plain text, or response is compressed |
| 502 | Host not found, connection failed or cut off, non-2xx response, or more than 3 redirects |
| 504 | Page took longer than 10 seconds |

Try it from PowerShell:
```
curl.exe -X POST http://localhost:8080/tools/fetch-page -H "Content-Type: application/json" --data "@req.json"
```

## Run it with Docker

1. Start LM Studio's server and load a model (see [Windows setup notes](#windows-setup-notes)).
2. From this folder:

  ```
  docker compose up --build
  ```
3. Open http://localhost:8080.

This starts two containers:

| Service | What it does | Reachable from |
|---|---|---|
| `web` | nginx: serves the app, routes `/api/*` to LM Studio and `/tools/*` to the api | your browser, at localhost:8080 |
| `api` | Node page fetcher | only the `web` container. No port is published to your machine. |

## Run the published images

Every merge to `main` publishes both images to GitHub Container Registry, tagged `latest` and with the commit (`sha-<commit>`). To run them wtihout building:

```
docker compose -f docker-compose.release.yml up
```

Then open http://localhost:8080. LM Studio still needs to be running on your machine.

## Run it for development
Needs Node 22.18 or later (the api runs its TypeScript directly with Node).

Start the web app and the page fetcher in two terminals:

```
# terminal 1: web app
npm install
npm run dev
```

```
# terminal 2: page fetcher
cd api
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` to LM Studio on `127.0.0.1:1234` and `/tools` to the api on `127.0.0.1:3000`, the same way nginx does in Docker. 

From the root:
`npm run build` type-checks and builds, and `npm run lint` fails on any warning.
`npm test` runs the unit and component tests.

From `api/`: 
`npm test` runs unit and component tests
`npm run typecheck` runs the type-check

**CI:** GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs these checks on every pull request and every push to `main`: lint, build and tests for the web app, and typecheck and tests for the api, and a build of both Docker images with an nginx config check. A failing step fails the check on the PR. On successful merges to main, publishes both images to GitHub Container Registry.

## Windows setup notes

Built and tested on Windows 11 with Docker Desktop.

- **Models:** a small instruct (non-reasoning) model, 4B to 8B parameters, 4-bit, for most uses, tested with qwen3-v1-4b-instruct. A reasoning model is required for some features (the qwen3-instruct model ignores the system prompt, for example.) Those features were built with qwen3.8-27b.
- **LM Studio Server:** start the local server on port 1234, load the model, turn on "Serve on Local Network" and optionally turn off "Just-in-Time Model Loading." 
- **Docker to LM Studio:** the container reaches the host as `host.docker.internal`, which Docker Desktop provides. The address is set in `nginx.conf`. 
- **Powershell:** `curl` is an alias for something else. Use `curl.exe` to test, for example, `curl.exe http://localhost:8080/api/models`.

## Troubleshooting
| What you see | Likely cause |
|---|---|
| "Can't reach LM Studio. Is the server running?" | The server isn't started, the port isn't 1234, or "Serve on Local Network" is off. Check Windows Firewall if everything else looks right. |
| "No models found" | No model is loaded in LM Studio. Load one and press Try Again. |
| The reply never starts | The model may still be loading, or it is too large for your machine. Try a smaller one. |
| "Can't reach the page fetcher" | The api isn't running. In Docker, check `docker compose ps`; in development, start it with `npm run dev` in `api/`. |
| "That address is not allowed" | localhost and intranet URLs are intentionally blocked. |
| "Only HTML and plain text pages are supported" | PDFs and similar files are unsupported. |
| "The page took too long to respond" | The site is slow or blocking automated requests. |

## Limitations
- Pages that build their content with JavaScript come back nearly empty, because there is no browser rendering.
- Long pages are cut off at 12,000 characters, and the app tells the user when that happens.
- Summaries aren't saved across reloads, unlike chat.

Manual test cases are in [docs/user-tests.md](docs/user-tests.md).