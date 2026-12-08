# Accessibility

Target: WCAG 2.1 Level AA, the standard Section 508 uses for web content.

## Baseline audit (2026-12-07)

Tools: axe DevTools (browser extension) and the Lighthouse accessibility audit in Chrome Devtools, run on the production build at http://localhost:8080.

| Screen | Lighthouse (light) | Lighthouse (dark) | axe issues |
|---|---|---|---|
| Chat, empty | | | |
| Chat, after a reply | | | |
| Summarize Page, with a summary | | | |
| Error banner (LM Studio stopped) | | | |

## Findings

| # | Issue | WCAG criterion | Where | Found by | Ticket | Status |
|---|---|---|---|---|---|---|
| 1 | Model picker has no label | 1.3.1, 4.1.2 | Header (all screens) | axe, Lighthouse | SCRUM-37 | Fixed |
| 2 | No main landmark | Best practice (related: 2.4.1) | All screens | Lighthouse | SCRUM-37 |  Fixed |
| 3 | Grey text contract 3.74:1 (needs 4.5:1) in dark mode | 1.4.3 | Inactive tab, "System Prompt" summary | axe, lighthouse | SCRUM-40 | Fixed
| 4 | Text fields use placeholders as their only label (chat box, system prompt, URL field) | 3.3.2, 1.3.1 | Chat and Summarize Page | Manual (code review) | SCRUM-37 | Fixed |
| 5 | Chat/Summarize Page tabs are plain buttons, selected tab only shown visually | 4.1.2 | header, all screens | Manual (code review) | SCRUM-37 | Fixed |
| 6 | Chat bubbles show who is speaking only by position and color | 1.3.1 | Chat | Manual (code review) | SCRUM-37 | Fixed |
| 7 | Page title is a generic "Chatbot" | 2.4.2 | All screens | Manual (code review) | SCRUM-37 | Fixed | Fixed |
| 8 | Status messages, errors and the LM Studio banner aren't announced to screen readers | 4.1.3 | Chat, Summarize Page, banner | Manual (code review) | SCRUM-38 | Fixed |
| 9 | Keyboard focus is lost when Send/Summarize swaps to Stop and back | 2.4.3 | Chat, Summarize Page | Manual (code review) | SCRUM-39 | Fixed |
| 10 | Input borders 1.48:1 (light) and 2.36:1 (dark), need 3:1 | 1.4.11 | All inputs, model picker | Manual (calculated) | SCRUM-40 | Fixed |
| 11 | "Fetching the page..." uses the same gray as #3 (3.74:1 in dark mode), shown too briefly for scanners | 1.4.3 | Summarize Page | Manual (code review) | SCRUM-40 | Fixed |
| 12 | Smooth auto-scroll ignores the reduced-motion setting | Best practice (related: 2.3.3, AAA) | Chat | Manual (code review) | SCRUM-40 | Fixed |
| 13 | Tab list sits outside any landmark | Best practice (related: 1.3.1) | All screens | automated test (axe-core, SCRUM-41) | SCRUM-41 | Fixed |

Automated tools (axe, Lighthouse) found 3 of these 12 issues. The rest came from code review and are confirmed or updated in each fix ticket.

