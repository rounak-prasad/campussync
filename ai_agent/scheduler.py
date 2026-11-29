"""
Optional scheduler for CampusSync — auto-publishes SCHEDULED notices when their
time arrives by periodically calling the Next.js cron endpoint.

Run it separately (it is NOT part of the FastAPI agent):

    cd ai_agent
    source venv/bin/activate          # Windows: venv\\Scripts\\activate
    python scheduler.py

Environment (from ai_agent/.env):
    NEXTAUTH_URL                — Next.js base URL (default http://localhost:3000)
    CRON_SECRET or AGENT_SECRET — shared secret matching the Next.js .env
    SCHEDULER_INTERVAL_SECONDS  — poll interval (default 300 = 5 min)

In production prefer a managed scheduler (e.g. Vercel Cron) hitting
GET /api/cron/run with `Authorization: Bearer <CRON_SECRET>`.
"""

import os
import time

import httpx
from dotenv import load_dotenv

load_dotenv()

APP_URL = os.getenv("NEXTAUTH_URL", "http://localhost:3000").rstrip("/")
SECRET = os.getenv("CRON_SECRET") or os.getenv("AGENT_SECRET")
if not SECRET:
    # No built-in default: a shared secret that ships in the source is public.
    raise SystemExit("[scheduler] Set CRON_SECRET (or AGENT_SECRET) in ai_agent/.env")
INTERVAL = int(os.getenv("SCHEDULER_INTERVAL_SECONDS", "300"))


def main() -> None:
    task_mode = os.getenv("SCHEDULER_TASK", "all")
    print(f"[scheduler] polling {APP_URL}/api/cron/run (task={task_mode}) every {INTERVAL}s")
    while True:
        try:
            resp = httpx.post(
                f"{APP_URL}/api/cron/run",
                json={"secret": SECRET, "task": task_mode},
                timeout=60,
            )
            if resp.status_code == 200:
                data = resp.json()
                summary = []
                if data.get("published"):
                    summary.append(f"published={data['published']}")
                if data.get("sla"):
                    summary.append(f"sla={data['sla']}")
                if data.get("autopilot"):
                    summary.append(f"autopilot={data['autopilot']}")
                if summary:
                    print(f"[scheduler] tick ok: {', '.join(summary)}")
            else:
                print(f"[scheduler] cron returned {resp.status_code}: {resp.text[:120]}")
        except Exception as exc:
            print(f"[scheduler] error: {exc}")
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
