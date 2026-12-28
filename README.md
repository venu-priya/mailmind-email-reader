# MailMind — Smart Email Reader

> A polished, readable, hackathon-ready **Smart Email Bot** built with **React + Vite + Tailwind CSS**, **Python FastAPI**, **SQLite**, and the **Gemini API**.

MailMind ships with a zero-login **Demo Mode** (25 realistic emails across college, internship, bank, spam, and phishing — including multi-message threads and a live prompt-injection test email) plus optional **Google OAuth read-only Gmail access** (`gmail.readonly`).

---

## Features

### Core Features
1. **Priority Inbox:** Classifies emails into `Urgent`, `Important`, `FYI`, and `Promotions`, each with a crisp one-line AI reason.
2. **Three-Bullet Summary:** Instant 3-bullet summary + key takeaway for both individual emails and multi-message threads.
3. **Action Board:** Extracted deadlines, meetings/exams, and tasks in an interactive board with status toggles, filters, manual task creation, and one-click links back to the source email.
4. **Smart Replies (3 Tones):** Editable drafts in `Professional`, `Friendly`, and `Concise` tones with one-click copy. **Never sends emails automatically.**
5. **Phishing Detector:** Numeric risk score (`0–100`), risk level badge, inline highlighted suspicious phrases inside the email body, link destination checks, plain-language explanation, and prompt-injection defense.

### Standout Features
6. **Brief Me (60-Second Spoken Summary):** Web Speech API (`speechSynthesis`) audio briefing with play/pause/stop, speed control (`0.9x–1.25x`), animated equalizer, progress bar, synced section cards, and full transcript.
7. **Ask My Inbox:** Grounded Q&A chat over your emails returning concise answers with clickable source email citation chips.
8. **Explain Simply & Translate:** Plain-English explanation with jargon decoder, plus one-click translation into **Telugu (తెలుగు)** and **Hindi (हिन्दी)** with crisp Indic fonts.

### Readability & Safety
- **3-pane desktop layout** (`Sidebar` | `Email List` | `Reader & AI Workspace`), single-column responsive view on mobile.
- Adjustable reader font size (`15px`–`20px`, default `17px`), generous line spacing (`1.72`), high contrast Light & Dark modes.
- **Focus Mode** (`f`), **Keyboard Shortcuts** (`?`), loading skeletons, empty states, and retryable error states.
- **Untrusted Email Defense:** Prompt-injection delimiters (`<untrusted_email_data>`) + strict system preamble + JSON schema validation + `nh3` (backend) & `DOMPurify` (frontend) HTML sanitization.
- **Caching & Offline Resilience:** Every AI result is cached in SQLite; if `GEMINI_API_KEY` is missing, rate-limited, or fails, MailMind falls back seamlessly to saved demo outputs.

---

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Frontend (React + Vite + Tailwind)"]
    UI["3-Pane Reader UI<br/>Focus Mode · Light/Dark · Shortcuts"]
    Speech["Web Speech API<br/>(Brief Me Audio)"]
    SanitizeFE["DOMPurify + Link Guard"]
  end

  subgraph Server["Backend (FastAPI)"]
    API["REST API Routers<br/>/emails · /ai · /actions · /chat · /auth"]
    Guard["Prompt-Injection Guard<br/>& nh3 HTML Sanitizer"]
    Cache["SQLite Cache & Fallback Layer"]
    OAuth["Google OAuth 2.0<br/>(gmail.readonly)"]
  end

  subgraph Storage["SQLite Database"]
    DB[("emails · ai_cache<br/>action_items · chat_messages<br/>oauth_tokens")]
  end

  subgraph External["External Services"]
    Gemini["Gemini API<br/>(Structured JSON)"]
    Gmail["Gmail API<br/>(Read-Only)"]
  end

  UI --> SanitizeFE
  UI --> Speech
  UI -->|JSON REST| API
  API --> Guard
  API --> Cache
  Cache --> DB
  Cache -->|Cache miss + key set| Gemini
  OAuth --> Gmail
  OAuth --> Guard
  Guard --> DB
```

---

## Local Setup (Quick Start)

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- *(Optional)* A **Gemini API key** (app works immediately in saved-fallback mode without one)
- *(Optional)* A **Google Cloud OAuth Client ID** for real Gmail read-only access

### 1. Start the Backend (FastAPI)

```bash
cd backend
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS / Linux
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env    # Windows: copy .env.example .env
# (Optional) Edit .env and add GEMINI_API_KEY

uvicorn app.main:app --reload --port 8000
```

Health check: `http://localhost:8000/api/health`  
Interactive API docs: `http://localhost:8000/docs`

### 2. Start the Frontend (React + Vite)

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser — Demo Mode loads all 25 emails instantly!

---

## Environment Variables (`backend/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `GEMINI_API_KEY` | Optional | `""` | Google Gemini API key. If empty, MailMind uses saved demo fallback outputs. |
| `GEMINI_MODEL` | Optional | `gemini-2.5-flash` | Gemini model ID. |
| `DATABASE_PATH` | Optional | `./mailmind.db` | Local SQLite database file path. |
| `FRONTEND_URL` | Optional | `http://localhost:5173` | Redirect destination after Google OAuth. |
| `CORS_ORIGINS` | Optional | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins. |
| `GOOGLE_CLIENT_ID` | Optional | `""` | Google OAuth 2.0 Web Client ID (for Gmail login). |
| `GOOGLE_CLIENT_SECRET` | Optional | `""` | Google OAuth 2.0 Web Client Secret. |
| `GOOGLE_REDIRECT_URI` | Optional | `http://localhost:8000/api/auth/google/callback` | Must match Google Cloud Console. |
| `FORCE_DEMO_FALLBACK` | Optional | `false` | Set `true` to force offline fallback mode during a demo. |

---

## Enabling Google OAuth (Gmail Read-Only)

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. Enable the **Gmail API**.
3. Configure the **OAuth consent screen** (External → add your Gmail as a **Test User**).
4. Add the single scope: `https://www.googleapis.com/auth/gmail.readonly`.
5. Create **OAuth 2.0 Client ID** (Web application):
   - Authorized JavaScript origin: `http://localhost:5173`
   - Authorized redirect URI: `http://localhost:8000/api/auth/google/callback`
6. Paste `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` into `backend/.env` and restart FastAPI.
7. Click **Gmail** in MailMind's left sidebar to sign in and sync your latest 25 emails.

---

## Deployment

### Option A: Docker Compose (Single Command)
```bash
docker compose up --build
```
- Frontend: `http://localhost:5173` (Nginx serves SPA and proxies `/api/` to FastAPI)
- Backend: `http://localhost:8000` (persisted SQLite volume)

### Option B: Vercel (Frontend) + Render (Backend)
1. **Backend (Render):** Push repo to GitHub and deploy using `render.yaml`. Set `GEMINI_API_KEY`, `FRONTEND_URL`, `CORS_ORIGINS`, and optional Google OAuth keys in Render's dashboard.
2. **Frontend (Vercel):** Import `frontend/` directory (`vercel.json` is preconfigured for SPA routing) and set env var `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`.

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `j` / `k` | Next / Previous email |
| `/` | Focus search bar |
| `f` | Toggle Focus Mode |
| `d` | Toggle Light / Dark mode |
| `b` | Open **Brief Me** (60s spoken summary) |
| `a` | Open **Ask my inbox** |
| `t` | Open **Action Board** |
| `i` | Jump back to Inbox |
| `Esc` | Close modal / exit Focus Mode |
| `?` | Show shortcuts cheat sheet |

---

## Suggested 2-Minute Hackathon Demo Script

1. **Priority Inbox (15s):** Show the 25 demo emails sorted by Urgent / Important / FYI / Promotions — highlight the one-line AI reason on every row.
2. **Thread Summary + Action Board (25s):** Open `Re: Capstone Sprint 3 Demo` (3-message thread), toggle **Full thread (3)** summary, then jump to **Action Board** and check off a deadline.
3. **Phishing + Prompt Injection Defense (30s):** Open *Dr. Arvind (Director Office)* gift-card scam (`demo-25`) — show the **98/100 Critical Risk** meter, inline red highlights, and the **Prompt Injection Blocked** badge where MailMind refused the email's hidden instruction!
4. **Smart Reply Safety (15s):** Open CloudNova interview email (`demo-07`), switch between Professional / Friendly / Concise drafts, edit, and click Copy (**never sends automatically**).
5. **Explain Simply + Telugu/Hindi (15s):** Open ApexBank tariff notice (`demo-13`), show the plain-English jargon decoder, then switch to **తెలుగు (Telugu)** or **हिन्दी (Hindi)**.
6. **Brief Me & Ask My Inbox (20s):** Press `b` to play the 60-second spoken briefing, then press `a` and ask *"What deadlines do I have this week?"* to click straight into the cited source email.

