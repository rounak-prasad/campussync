# CampusSync AI Agent

A Python FastAPI microservice that uses Groq (llama-3.3-70b-versatile) to analyse
public campus notices and send email reminders to departments that have implicit —
but not directly stated — responsibilities.

## How it works

1. Next.js fires a POST to `/analyze-notice` (fire-and-forget) after any **public** notice is created
2. The agent asks Groq which un-targeted departments are implicitly necessary
3. Those departments receive AI-generated email reminders explaining *why* they are being notified
4. The agent POSTs the suggestion list back to Next.js `/api/ai/remind` for server-side logging

## Setup

```bash
cd ai_agent

# 1. Create a virtual environment
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure environment
cp .env.example .env
#   → set NEXTAUTH_URL to your Next.js dev URL (e.g. http://localhost:3000)
#   → copy SMTP_* values from your Next.js .env

# 4. Run the agent
uvicorn groq_agent:app --host 0.0.0.0 --port 8000 --reload
```

The agent listens on `http://localhost:8000`. 
Check it's alive: `curl http://localhost:8000/health`

## Running both services together

```bash
# Terminal 1 — Next.js
cd campussync && npm run dev

# Terminal 2 — AI Agent
cd campussync/ai_agent && source venv/bin/activate && uvicorn groq_agent:app --port 8000 --reload
```

## Environment variables

| Variable | Where | Purpose |
|----------|-------|---------|
| `AI_AGENT_URL` | Next.js `.env` | URL of this service, e.g. `http://localhost:8000` |
| `AGENT_SECRET` | Both `.env` files | Shared secret for callback auth |
| `GROQ_API_KEY` | Agent `.env` | Groq API key |
| `NEXTAUTH_URL` | Agent `.env` | Base URL of Next.js app |
| `SMTP_*` | Agent `.env` | Same SMTP config as Next.js |
