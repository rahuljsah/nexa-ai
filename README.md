# Nexa AI

A modern, open-source, multi-model AI chat platform powered by [OpenRouter](https://openrouter.ai/) — **Bring Your Own API Key (BYOK)**. Runs entirely in the browser with no backend, database, or server costs.

**[Live Demo → rahuljsah.github.io/nexa-ai](https://rahuljsah.github.io/nexa-ai/)**

---

## Screenshots

| Desktop | Mobile |
| :---: | :---: |
| ![Nexa AI desktop view](docs/desktop.png) | <img src="docs/mobile.png" alt="Nexa AI mobile view" width="260" /> |

---

## Features

- **Dynamic Model Discovery** — Loads the live model catalogue from OpenRouter with search, provider info, pricing badges, and a **Free only** filter.
- **Bring Your Own API Key** — Enter, test, update, or remove your OpenRouter key in Settings. Requests go directly from your browser to OpenRouter.
- **Real-Time Streaming** — Progressive SSE responses with stop generation, retry, regenerate, and edit-and-resend support.
- **Rich Markdown & Code** — GFM tables, lists, headings, blockquotes, syntax-highlighted code blocks with copy buttons, and raw HTML disabled for safety.
- **Local Conversation History** — Auto-titled chats grouped by date, search, inline rename, delete confirmation, and JSON export (without API keys).
- **Light, Dark & System Themes** — Instant theme switching synced across tabs with no flash on load.
- **Responsive Layout** — Collapsible desktop sidebar, mobile slide-out drawer, and auto-resizing IME-safe message composer.

---

## Tech Stack

- React 19, Vite 6, Tailwind CSS v4
- Lucide React
- `react-markdown`, `remark-gfm`, `rehype-highlight`
- OpenRouter API (`https://openrouter.ai/api/v1`)
- Vitest

---

## Getting Started

```bash
git clone https://github.com/rahuljsah/nexa-ai.git
cd nexa-ai
npm install
npm run dev
```

### Build Options

- **Production build (GitHub Pages / static hosts):** `npm run build` (outputs to `dist/`)
- **Single-file HTML (open directly without localhost):** `npm run build:standalone` (outputs `standalone/index.html`)
- **Preview build:** `npm run preview`

---

## Using Your OpenRouter API Key

1. Create an account at [openrouter.ai](https://openrouter.ai/) and generate a key on the [Keys page](https://openrouter.ai/keys).
2. Open **Settings → API Configuration** in Nexa AI.
3. Paste your key, click **Save key**, and optionally click **Test connection**.
4. Open the model selector in the header and enable **Free only** to browse models with `$0` prompt and completion pricing.

---

## Privacy & Security

- No backend server, tracking, or developer-owned API keys.
- Never place API keys in `.env` or `VITE_` variables.
- Your key is stored unencrypted in browser `localStorage` under `openrouter_api_key` — avoid saving it on shared devices and consider setting a spending limit on OpenRouter.
- API keys are kept separate from conversation records, redacted from errors, and excluded from JSON exports.
- Markdown rendering blocks raw HTML and unsafe URL schemes; `index.html` enforces a CSP restricting requests to `'self'` and `https://openrouter.ai`.

---

## Deployment

Pushing to `main` automatically builds and deploys the site to GitHub Pages via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). For a fork, enable **Settings → Pages → Source: GitHub Actions**.

---

## License

[MIT](LICENSE)
