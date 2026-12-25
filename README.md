# Nexa AI

A modern, open-source, multi-provider AI chat platform powered by [OpenRouter](https://openrouter.ai/) and [Groq](https://groq.com/) — **Bring Your Own API Key (BYOK)**. Runs entirely in the browser with no backend, database, or server costs.

**[Live Demo → rahuljsah.github.io/nexa-ai](https://rahuljsah.github.io/nexa-ai/)**

---

## Screenshots

| Desktop | Mobile |
| :---: | :---: |
| ![Nexa AI desktop view](docs/desktop.png) | <img src="docs/mobile.png" alt="Nexa AI mobile view" width="260" /> |

---

## Features

- **Multi-Provider Discovery (OpenRouter & Groq)** — Browse live OpenRouter and Groq models with provider tabs, capability filters (**Reasoning**, **Vision**, **Tools**, **TTS**, **STT**), pricing badges, and a **Free only** filter.
- **Bring Your Own API Keys** — Manage, test, update, or remove your OpenRouter (`openrouter_api_key`) and Groq (`groq_api_key`) keys separately in Settings.
- **Reasoning, Vision, Tools & Audio** — Collapsible reasoning/thinking blocks, image attachments for Vision models, optional safe client-side tools (date/time, calculator, JSON formatter), Groq Text-to-Speech (inline WAV player), and Groq Whisper Speech-to-Text microphone transcription.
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
- OpenRouter API (`https://openrouter.ai/api/v1`) & Groq API (`https://api.groq.com/openai/v1`)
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

## Using Your API Keys

1. **OpenRouter**: Generate a key on [openrouter.ai/keys](https://openrouter.ai/keys) to access hundreds of free and paid models.
2. **Groq**: Generate a key on [console.groq.com/keys](https://console.groq.com/keys) for Reasoning, Vision, Tool Use, TTS (`orpheus`), and Whisper STT models.
3. Open **Settings → API Configuration** in Nexa AI, save your key(s), and click **Test connection**.
4. Use the model selector in the header to filter by provider, **Free only**, or capability.

> **Note:** Direct browser requests to `api.groq.com` depend on Groq's CORS policy for your origin. If a browser blocks direct calls to Groq, you can still use Groq-hosted models via OpenRouter.

---

## Privacy & Security

- No backend server, tracking, or developer-owned API keys.
- Never place API keys in `.env` or `VITE_` variables.
- Your keys are stored unencrypted in browser `localStorage` under `openrouter_api_key` and `groq_api_key` — avoid saving them on shared devices and consider setting spending limits on each provider.
- API keys are kept separate from conversation records, redacted from errors, and excluded from JSON exports.
- Markdown rendering blocks raw HTML and unsafe URL schemes; built-in client tools run without `eval`; `index.html` enforces a CSP restricting requests to `'self'`, `https://openrouter.ai`, and `https://api.groq.com`.

---

## Deployment

Pushing to `main` automatically builds and deploys the site to GitHub Pages via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). For a fork, enable **Settings → Pages → Source: GitHub Actions**.

---

## License

[MIT](LICENSE)
