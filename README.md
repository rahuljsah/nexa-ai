# Nexa AI

**A modern, open-source, multi-model AI chat platform powered by OpenRouter — Bring Your Own API Key (BYOK).**

Nexa AI is a static, privacy-first frontend chat application inspired by ChatGPT, Google Gemini, and Claude. It runs entirely in the browser with **no backend, no database, and no server costs**, and deploys directly to **GitHub Pages**.

---

## Screenshots

> Add your own screenshots in `docs/` after deploying (for example, desktop chat view, dark mode, model selector, and mobile drawer).

| Desktop (Light / Dark) | Mobile Drawer | Model Selector |
| --- | --- | --- |
| _Coming soon_ | _Coming soon_ | _Coming soon_ |

---

## Features

- **Multi-Model Gateway (OpenRouter)**: Dynamically fetches the live catalogue from `https://openrouter.ai/api/v1/models` — no hardcoded model list.
- **Bring Your Own API Key (BYOK)**: Users enter their own OpenRouter API key in Settings. Requests are sent directly from the browser to OpenRouter.
- **Free Model Discovery**: Identifies free models strictly from OpenRouter pricing metadata (`prompt === 0` and `completion === 0`), displays them prominently, and provides a one-click **Free only** filter alongside paid model indicators.
- **Real-Time Streaming**: Progressive Server-Sent Event (SSE) streaming with `AbortController` stop support, inline error recovery, `[DONE]` handling, and safe buffering across chunk boundaries.
- **Rich Markdown & Code Blocks**: GitHub Flavored Markdown (tables, task lists, headings, blockquotes, lists), adaptive syntax highlighting, and copy buttons on every code block. Raw HTML is intentionally disabled for XSS safety.
- **Conversation Management**: Auto-generated titles from the first message, date-grouped sidebar history, search, inline rename, delete confirmation, edit & resend user messages, regenerate responses, and JSON export (never containing API keys).
- **Persistent Local Storage**: Conversations, model preference, theme, and API key (`openrouter_api_key`) are stored locally in browser `localStorage`, with strict separation between credentials and chat records.
- **Light, Dark & System Themes**: Instant theme switching with FOUC prevention, system preference tracking, and cross-tab sync.
- **Responsive Design**: Collapsible desktop sidebar, mobile modal slide-out drawer, touch-friendly controls, and auto-resizing IME-safe composer.
- **GitHub Pages Ready**: Ships with a GitHub Actions deployment workflow (`.github/workflows/deploy.yml`).

---

## Tech Stack

- **React 19** + **Vite 6**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Lucide React** icons
- **react-markdown**, **remark-gfm**, **rehype-highlight**
- **Vitest** for unit tests
- **OpenRouter API** (`https://openrouter.ai/api/v1`)

---

## Getting Started

### Prerequisites

- Node.js 20+ (22 LTS recommended)
- npm 10+
- An [OpenRouter](https://openrouter.ai/) account and API key

### Installation

```bash
git clone https://github.com/rahuljsah/nexa-ai.git
cd nexa-ai
npm install
```

### Run Locally

```bash
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### Open Directly from a File (No Localhost)

Opening the source `index.html` directly in Chrome will not work because browsers cannot run raw JSX/Vite module files (`/src/main.jsx`) over `file://`. To build a single self-contained HTML file you can double-click directly in Chrome:

```bash
npm run build:standalone
```

Then open `standalone/index.html` directly in your browser.

### Run Tests & Build

```bash
npm test
npm run build
npm run preview
```

---

## How to Get an OpenRouter API Key

1. Sign up or log in at [openrouter.ai](https://openrouter.ai/).
2. Open the [Keys page](https://openrouter.ai/keys).
3. Click **Create Key**, give it a label (and optional credit limit), and copy the key (`sk-or-v1-...`).

---

## How to Configure the API Key

1. Launch Nexa AI in your browser.
2. Click **Settings** (bottom of the sidebar or top-right **Connect Key** button).
3. Open the **API Configuration** tab.
4. Paste your OpenRouter API key into the input field.
5. Click **Save key**.
6. Click **Test connection** to verify the key with OpenRouter's `/api/v1/auth/key` endpoint (consumes zero tokens).

You can show/hide, update, or remove your key at any time.

---

## Selecting Free Models

1. Click the model selector button in the top chat header.
2. Toggle **Free only** to show models whose OpenRouter prompt and completion prices are both `$0`.
3. Search by model name, provider, or description.
4. Click **Refresh** to reload the live model catalogue from OpenRouter.

> **Note:** OpenRouter's free models can change availability and are subject to rate limits. Paid models are clearly badged and bill your own OpenRouter balance.

---

## Deploying to GitHub Pages

Nexa AI includes `.github/workflows/deploy.yml` for automatic deployment on pushes to `main`.

1. Push this repository to GitHub (the GitHub Actions workflow sets `VITE_GITHUB_REPO_URL` automatically for forks).
2. In your GitHub repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push to `main` (or trigger **Actions → Deploy Nexa AI to GitHub Pages → Run workflow**).

The workflow automatically:
- Runs `npm test`.
- Sets `VITE_BASE_PATH="/<repo-name>/"` and `VITE_GITHUB_REPO_URL="https://github.com/<owner>/<repo>"`.
- Builds `dist/` and copies `dist/index.html` to `dist/404.html`.
- Publishes `dist/` to GitHub Pages.

### Manual Static Build

```bash
VITE_BASE_PATH=/your-repo-name/ npm run build
```

When `VITE_BASE_PATH` is omitted, Vite defaults to `./`, so the output works cleanly on relative subpaths too.

---

## Privacy & Security Notes

- **No backend & no telemetry**: Prompts and responses go strictly between your browser and `https://openrouter.ai`.
- **No developer API keys**: Never put API keys in `.env` or `VITE_` variables. Any `VITE_` variable is compiled into the public frontend bundle.
- **localStorage is not encrypted**: Your API key is stored in plain browser `localStorage` under `openrouter_api_key`. Do not save your key on shared or public devices, and consider setting a spending limit on your OpenRouter key.
- **Strict isolation**: API credentials are never saved inside conversation records, never included in JSON exports, and redacted from error messages.
- **XSS protection**: Markdown rendering disables raw HTML (`rehype-raw` is not used) and validates link/image URL schemes (`http:`, `https:`, `mailto:` only).
- **Content Security Policy**: `index.html` restricts network connections to `'self'` and `https://openrouter.ai`.

---

## Known Limitations

- **Browser-local history**: Conversations are stored in a single browser's `localStorage` (subject to browser storage quotas, typically ~5 MB) and do not sync across devices. Use **Settings → General → Export JSON** to back up your chats.
- **Single-model streaming**: Model availability, context lengths, and rate limits depend on OpenRouter and upstream providers.
- **Unencrypted local key**: Because this is a pure static BYOK app with no backend, `localStorage` cannot hide the key from malicious browser extensions or XSS on the same origin.

---

## Project Structure

```text
nexa-ai/
├── public/
│   ├── favicon.svg
│   └── logo.svg
├── src/
│   ├── components/
│   │   ├── Chat/           # ChatHeader, ChatArea, WelcomeScreen
│   │   ├── Common/         # NexaLogo, ConfirmDialog, Toast
│   │   ├── Message/        # MessageItem, MarkdownContent, CodeBlock
│   │   ├── MessageInput/   # Auto-resizing IME-safe composer
│   │   ├── ModelSelector/  # Live searchable model picker
│   │   ├── Settings/       # General, API Configuration, About
│   │   └── Sidebar/        # Collapsible sidebar & mobile drawer
│   ├── context/
│   │   └── AppContext.jsx
│   ├── hooks/
│   │   ├── useAutoScroll.js
│   │   └── useChatStream.js
│   ├── services/
│   │   ├── chat.js
│   │   ├── openrouter.js
│   │   └── storage.js
│   ├── styles/
│   │   └── index.css
│   ├── utils/
│   │   ├── constants.js
│   │   ├── date.js
│   │   ├── errors.js
│   │   └── models.js
│   ├── App.jsx
│   └── main.jsx
├── tests/
│   ├── models.test.js
│   ├── openrouter.test.js
│   └── storage.test.js
├── .github/workflows/deploy.yml
├── .env.example
├── index.html
├── LICENSE
├── package.json
├── vite.config.js
└── README.md
```

---

## Contributing

Contributions are welcome!

1. Fork the repository.
2. Create a feature branch (`git checkout -b feat/your-feature`).
3. Run `npm test` and `npm run build` to verify your changes.
4. Open a pull request with a clear description.

---

## License

Released under the [MIT License](LICENSE).
