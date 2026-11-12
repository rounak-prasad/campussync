"""
CampusSync AI Agent — Groq-powered implicit department reminder system.

Run with:
    uvicorn groq_agent:app --host 0.0.0.0 --port 8000 --reload

Environment variables (from ai_agent/.env or system):
    GROQ_API_KEY       — Groq API key (required)
    AGENT_SECRET       — Shared secret for Next.js callback auth (required)
    NEXTAUTH_URL       — Base URL of the Next.js app, e.g. http://localhost:3000
    SMTP_HOST          — SMTP server host
    SMTP_PORT          — SMTP server port (default: 587)
    SMTP_USER          — SMTP username / Gmail address
    SMTP_PASS          — SMTP password / Gmail App Password
    SMTP_FROM          — From header, e.g. "CampusSync <no-reply@campussync.local>"
"""

import json
import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import List, Optional

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from groq import Groq
from pydantic import BaseModel

load_dotenv()  # loads ai_agent/.env

# ── Config ────────────────────────────────────────────────────────────────────
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
AGENT_SECRET = os.getenv("AGENT_SECRET", "")
if not AGENT_SECRET:
    # No built-in default: a shared secret that ships in the source is public.
    print("[agent] WARNING: AGENT_SECRET is not set - callbacks to the app will be rejected.")
APP_URL = os.getenv("NEXTAUTH_URL", "http://localhost:3000")

SMTP_HOST = os.getenv("SMTP_HOST")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER")
SMTP_PASS = os.getenv("SMTP_PASS")
SMTP_FROM = os.getenv("SMTP_FROM", "CampusSync AI <no-reply@campussync.local>")

groq_client = Groq(api_key=GROQ_API_KEY)
app = FastAPI(title="CampusSync AI Agent", version="1.0.0")

# ── Pydantic models ───────────────────────────────────────────────────────────

class DepartmentIn(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    email: Optional[str] = None


class AnalyzeRequest(BaseModel):
    noticeId: str
    title: str
    content: str
    priority: str
    deadline: Optional[str] = None
    targetedDeptIds: List[str]
    allDepts: List[DepartmentIn]


class SuggestedDept(BaseModel):
    id: str
    name: str
    email: Optional[str]
    reason: str


# ── Prompt engineering ────────────────────────────────────────────────────────

SYSTEM_PROMPT = """You are the coordination agent for CampusSync, a college administration system.

When the Super Admin publishes a PUBLIC notice you are given three things:
  1. The notice SUBJECT (its title).
  2. The notice DESCRIPTION (its full body text).
  3. The DEPARTMENTS ALREADY INFORMED — the departments the admin manually selected,
     each listed with the responsibilities it handles.
You are also given the REMAINING DEPARTMENTS that have NOT been informed, each with
its responsibilities.

Your job:
  - Read and analyse the Subject and Description to understand every task the notice implies.
  - Look at which departments are already informed and what they are responsible for.
  - Decide which of the REMAINING (not-yet-informed) departments have been LEFT OUT but
    clearly still need to act — because the notice implies work that falls under their
    responsibilities — so they can be reminded.

Rules:
1. ONLY choose departments from the REMAINING (not-yet-informed) list. NEVER choose a
   department that is already informed.
2. Choose a department ONLY when the Subject or Description clearly implies it has a
   concrete task to perform — not when it is merely loosely related.
3. Be conservative: if no other department is clearly required, that is a valid answer.
4. Department names in your output must match EXACTLY (character for character) a name
   from the remaining list.
5. Return ONLY a valid JSON array — no prose, no markdown, no code fences.
6. Each element must have exactly two fields:
     - "name":   the exact department name from the remaining list
     - "reason": ONE concise sentence stating what that department must do and why.

Output format (exactly this shape):
[{"name": "Exact Department Name", "reason": "One sentence on the action they must take and why."}]

If no remaining department clearly needs to act, return exactly: []"""


def build_user_prompt(req: AnalyzeRequest, untargeted: List[DepartmentIn], targeted: List[DepartmentIn]) -> str:
    # Departments already informed — sent WITH their data (responsibilities) so the
    # LLM can reason about what is and isn't already covered.
    informed_block = (
        "\n".join(
            f"  - {d.name}: {d.description or 'Campus department'}" for d in targeted
        )
        if targeted
        else "  (none)"
    )
    # Remaining departments the LLM may choose from — also with their data.
    remaining_block = (
        "\n".join(
            f"  - {d.name}: {d.description or 'Campus department'}" for d in untargeted
        )
        if untargeted
        else "  (none)"
    )

    deadline_str = f"Deadline: {req.deadline}" if req.deadline else "No deadline specified"

    return f"""PUBLIC NOTICE
Subject: {req.title}
Priority: {req.priority}
{deadline_str}

Description:
{req.content}

---

DEPARTMENTS ALREADY INFORMED (manually selected by the admin — do NOT choose these):
{informed_block}

REMAINING DEPARTMENTS NOT YET INFORMED (choose only from these):
{remaining_block}

---

Task: Analyse the Subject and Description above. Considering what the already-informed
departments already cover, decide which of the REMAINING departments have been left out
but clearly still need to act. Return ONLY the JSON array of those departments."""


# ── Core analysis ─────────────────────────────────────────────────────────────

def call_groq(req: AnalyzeRequest, untargeted: List[DepartmentIn], targeted: List[DepartmentIn]) -> List[dict]:
    """Call Groq API and parse the department suggestions."""
    user_prompt = build_user_prompt(req, untargeted, targeted)

    try:
        response = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.1,   # low temperature = deterministic, factual output
            max_tokens=512,
        )
    except Exception as exc:
        print(f"[agent] Groq API error: {exc}")
        return []

    raw = response.choices[0].message.content.strip()

    # Strip any accidental markdown code fences
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
        raw = raw.strip()

    try:
        parsed = json.loads(raw)
        if not isinstance(parsed, list):
            print(f"[agent] Unexpected Groq output (not a list): {raw!r}")
            return []
        return parsed
    except json.JSONDecodeError as exc:
        print(f"[agent] Failed to parse Groq JSON: {exc}\nRaw: {raw!r}")
        return []


def match_suggestions(
    suggestions: List[dict], untargeted: List[DepartmentIn]
) -> List[SuggestedDept]:
    """Match Groq-returned names to actual department objects."""
    name_map = {d.name.strip().lower(): d for d in untargeted}
    result = []
    for s in suggestions:
        name = s.get("name", "").strip()
        dept = name_map.get(name.lower())
        if dept:
            result.append(
                SuggestedDept(
                    id=dept.id,
                    name=dept.name,
                    email=dept.email,
                    reason=s.get("reason", "AI-identified implicit involvement."),
                )
            )
        else:
            print(f"[agent] Groq suggested unknown department: {name!r} — skipped")
    return result


# ── Email delivery ────────────────────────────────────────────────────────────

def _build_email(notice: AnalyzeRequest, dept: SuggestedDept) -> MIMEMultipart:
    notice_url = f"{APP_URL}/notices/{notice.noticeId}"
    deadline_str = notice.deadline or "No deadline specified"

    text_body = f"""🤖 CampusSync AI Reminder — Action May Be Required

Department: {dept.name}

A public notice was posted that may require your department's attention,
even though you were not directly targeted.

Notice: {notice.title}
Priority: {notice.priority}
Deadline: {deadline_str}

Why your department is being notified:
{dept.reason}

--- Notice Content ---
{notice.content}

View full notice: {notice_url}

---
This is an automated reminder generated by the CampusSync AI Agent.
The system analysed the notice context and determined your department
may have an implicit role. Please review and take appropriate action.
"""

    html_body = f"""
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family:system-ui,Segoe UI,Arial,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.08)">

    <!-- Header -->
    <div style="background:#0f172a;padding:20px 24px;display:flex;align-items:center;gap:10px">
      <span style="font-size:22px">🤖</span>
      <div>
        <div style="color:#fff;font-weight:700;font-size:16px">CampusSync AI Reminder</div>
        <div style="color:#94a3b8;font-size:12px">Implicit department notification</div>
      </div>
    </div>

    <!-- Body -->
    <div style="padding:24px">
      <p style="color:#64748b;margin:0 0 20px;font-size:14px">
        Your department was not directly targeted on this notice, but our AI agent
        identified your implicit involvement based on the notice content.
      </p>

      <!-- Notice card -->
      <div style="border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin-bottom:20px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
          <span style="background:#fef3c7;color:#92400e;font-size:11px;font-weight:700;padding:3px 10px;border-radius:99px;text-transform:uppercase;letter-spacing:.05em">
            {notice.priority}
          </span>
        </div>
        <h2 style="margin:0 0 8px;font-size:18px;color:#0f172a">{notice.title}</h2>
        <p style="margin:0 0 16px;font-size:13px;color:#64748b">Deadline: {deadline_str}</p>
        <p style="margin:0;font-size:14px;color:#334155;white-space:pre-wrap;line-height:1.6">{notice.content}</p>
      </div>

      <!-- Why notified -->
      <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:16px;margin-bottom:20px">
        <div style="font-size:12px;font-weight:700;color:#1e40af;margin-bottom:6px;text-transform:uppercase;letter-spacing:.06em">
          🔍 Why your department is being reminded
        </div>
        <p style="margin:0;font-size:14px;color:#1e3a8a">{dept.reason}</p>
      </div>

      <!-- CTA -->
      <a href="{notice_url}"
         style="display:inline-block;background:#0f172a;color:#fff;padding:12px 24px;
                border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        View Full Notice &amp; Acknowledge →
      </a>
    </div>

    <!-- Footer -->
    <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #f1f5f9">
      <p style="margin:0;font-size:11px;color:#94a3b8">
        This reminder was generated automatically by the CampusSync AI Agent using
        Groq (llama-3.3-70b-versatile). The system analysed the public notice text
        and inferred your department may have an implicit, necessary role.
      </p>
    </div>
  </div>
</body>
</html>"""

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"[CampusSync AI Reminder] Implicit action required: {notice.title}"
    msg["From"] = SMTP_FROM
    msg["To"] = dept.email  # type: ignore[assignment]
    msg.attach(MIMEText(text_body, "plain"))
    msg.attach(MIMEText(html_body, "html"))
    return msg


def send_reminder_emails(notice: AnalyzeRequest, departments: List[SuggestedDept]) -> None:
    """Send AI-reminder emails. Gracefully no-ops if SMTP is not configured."""
    if not (SMTP_HOST and SMTP_USER and SMTP_PASS):
        print("[agent] SMTP not configured — logging reminders instead:")
        for d in departments:
            print(f"  → {d.name} ({d.email}): {d.reason}")
        return

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
            server.ehlo()
            server.starttls()
            server.login(SMTP_USER, SMTP_PASS)
            for dept in departments:
                if not dept.email:
                    print(f"[agent] {dept.name} has no email — skipping")
                    continue
                try:
                    msg = _build_email(notice, dept)
                    server.send_message(msg)
                    print(f"[agent] ✉  Reminder sent → {dept.name} ({dept.email})")
                except Exception as exc:
                    print(f"[agent] ✗  Failed to email {dept.email}: {exc}")
    except Exception as exc:
        print(f"[agent] SMTP connection failed: {exc}")


# ── Next.js callback ──────────────────────────────────────────────────────────

async def notify_nextjs_callback(notice_id: str, suggestions: List[SuggestedDept]) -> None:
    """POST the suggestion list back to Next.js /api/ai/remind for server-side logging."""
    url = f"{APP_URL}/api/ai/remind"
    payload = {
        "noticeId": notice_id,
        "secret": AGENT_SECRET,
        "suggestions": [s.model_dump() for s in suggestions],
    }
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                print(f"[agent] ✓ Next.js callback acknowledged for notice {notice_id}")
            else:
                print(f"[agent] ✗ Next.js callback returned {resp.status_code}: {resp.text[:120]}")
    except Exception as exc:
        print(f"[agent] ✗ Next.js callback failed: {exc}")


# ── FastAPI route ─────────────────────────────────────────────────────────────

@app.post("/analyze-notice")
async def analyze_notice(req: AnalyzeRequest):
    """
    Main endpoint called by Next.js after a public notice is created.
    Analyzes the notice, identifies implicit departments, emails them,
    and POSTs suggestions back to Next.js.
    """
    print(f"\n[agent] ══ Analyzing notice: \"{req.title}\" (id={req.noticeId}) ══")

    targeted_ids = set(req.targetedDeptIds)
    untargeted = [d for d in req.allDepts if d.id not in targeted_ids]
    targeted = [d for d in req.allDepts if d.id in targeted_ids]

    print(f"[agent] Targeted depts: {[d.name for d in targeted]}")
    print(f"[agent] Checking {len(untargeted)} un-targeted dept(s) for implicit involvement…")

    if not untargeted:
        print("[agent] All departments are already targeted — nothing to do.")
        return {"suggested": [], "message": "All departments already targeted."}

    # Step 1: Ask Groq
    raw_suggestions = call_groq(req, untargeted, targeted)
    print(f"[agent] Groq returned {len(raw_suggestions)} suggestion(s): {raw_suggestions}")

    # Step 2: Match to real department objects
    suggested = match_suggestions(raw_suggestions, untargeted)
    print(f"[agent] Matched {len(suggested)} valid suggestion(s): {[s.name for s in suggested]}")

    if not suggested:
        print("[agent] No valid implicit departments found — no reminders sent.")
        return {"suggested": [], "message": "No implicit department involvement identified."}

    # Step 3: Send emails
    send_reminder_emails(req, suggested)

    # Step 4: Callback to Next.js
    await notify_nextjs_callback(req.noticeId, suggested)

    print(f"[agent] ══ Done. Reminded {len(suggested)} department(s). ══\n")
    return {
        "suggested": [s.model_dump() for s in suggested],
        "message": f"Reminded {len(suggested)} department(s).",
    }


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "CampusSync AI Agent", "model": "llama-3.3-70b-versatile"}


# ════════════════════════════════════════════════════════════════════════════
#  DATE / DEADLINE EXTRACTION  (powers the publish-time conflict guard)
#
#  Reads a notice's content and (optionally) its attachments — including
#  scanned/image PDFs via OCR — and returns the calendar dates it mentions.
#  All attachment parsing is lazy + best-effort: if PyMuPDF / Pillow /
#  python-docx are not installed, attachment parsing is skipped and the
#  existing features keep working.
# ════════════════════════════════════════════════════════════════════════════

import base64 as _b64
import datetime as _dt
import re as _re

GROQ_VISION_MODEL = os.getenv(
    "GROQ_VISION_MODEL", "meta-llama/llama-4-scout-17b-16e-instruct"
)


class AttachmentIn(BaseModel):
    filename: str
    mimeType: Optional[str] = None
    base64: str


class ExtractDatesRequest(BaseModel):
    content: str = ""
    attachments: List[AttachmentIn] = []
    today: Optional[str] = None


DATE_SYSTEM_PROMPT = """You extract calendar dates from official college notice text.

Return ONLY a valid JSON array — no markdown, no prose, no code fences.
Each element must be: {"label": "<short phrase>", "start": "YYYY-MM-DD", "end": "YYYY-MM-DD" or null, "kind": "DEADLINE" | "EVENT" | "PERIOD"}

Rules:
1. Resolve relative or partial dates using TODAY (given). Use the year stated in the text; if no year is stated, choose the nearest sensible upcoming year relative to TODAY.
2. A submission/last/due date is "DEADLINE" with end=null.
3. A date range, exam window, or "from X to Y" is "PERIOD" with both start and end.
4. A single event/ceremony/meeting date is "EVENT" with end=null.
5. Output dates only (ignore clock times). Use ISO YYYY-MM-DD.
6. If the text contains no concrete dates, return exactly: []"""


def _strip_fences(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```"):
        parts = raw.split("```")
        raw = parts[1] if len(parts) > 1 else raw
        if raw.startswith("json"):
            raw = raw[4:]
    return raw.strip()


def _ocr_image(data: bytes, mime: str) -> str:
    """Best-effort OCR of an image via a Groq vision model. Returns '' on failure."""
    try:
        b64 = _b64.b64encode(data).decode("ascii")
        resp = groq_client.chat.completions.create(
            model=GROQ_VISION_MODEL,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "text",
                            "text": "Transcribe ALL text in this image verbatim, "
                            "preserving every date, deadline and schedule exactly.",
                        },
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:{mime or 'image/png'};base64,{b64}"},
                        },
                    ],
                }
            ],
            temperature=0,
            max_tokens=1024,
        )
        return resp.choices[0].message.content or ""
    except Exception as exc:  # vision model unavailable, quota, etc.
        print(f"[agent] OCR skipped ({exc})")
        return ""


def _pdf_text(data: bytes) -> str:
    """Extract text from a PDF; OCR pages that have no text layer (scanned)."""
    try:
        import fitz  # PyMuPDF
    except Exception:
        print("[agent] PyMuPDF not installed — skipping PDF parsing")
        return ""
    out: List[str] = []
    try:
        doc = fitz.open(stream=data, filetype="pdf")
        for page in doc:
            text = (page.get_text() or "").strip()
            if len(text) >= 20:
                out.append(text)
            else:
                try:
                    pix = page.get_pixmap(dpi=150)
                    out.append(_ocr_image(pix.tobytes("png"), "image/png"))
                except Exception as exc:
                    print(f"[agent] page render failed: {exc}")
    except Exception as exc:
        print(f"[agent] PDF parse failed: {exc}")
    return "\n".join(t for t in out if t)


def _docx_text(data: bytes) -> str:
    try:
        import io
        import docx  # python-docx
    except Exception:
        print("[agent] python-docx not installed — skipping .docx parsing")
        return ""
    try:
        document = docx.Document(io.BytesIO(data))
        return "\n".join(p.text for p in document.paragraphs)
    except Exception as exc:
        print(f"[agent] docx parse failed: {exc}")
        return ""


def _attachment_text(att: AttachmentIn) -> str:
    try:
        data = _b64.b64decode(att.base64)
    except Exception:
        return ""
    name = (att.filename or "").lower()
    mime = (att.mimeType or "").lower()

    if "pdf" in mime or name.endswith(".pdf"):
        return _pdf_text(data)
    if "wordprocessingml" in mime or name.endswith(".docx"):
        return _docx_text(data)
    if mime.startswith("image/") or name.endswith((".png", ".jpg", ".jpeg", ".webp", ".gif")):
        return _ocr_image(data, mime or "image/png")
    if mime.startswith("text/") or name.endswith((".txt", ".csv", ".md")):
        try:
            return data.decode("utf-8", "ignore")
        except Exception:
            return ""
    return ""


def _valid_iso(s) -> Optional[str]:
    if not isinstance(s, str):
        return None
    m = _re.match(r"^(\d{4})-(\d{2})-(\d{2})", s.strip())
    if not m:
        return None
    try:
        _dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except ValueError:
        return None
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"


def _extract_dates_from_text(text: str, today: str) -> List[dict]:
    text = (text or "").strip()
    if not text:
        return []
    # Keep prompt within limits.
    text = text[:12000]
    try:
        resp = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": DATE_SYSTEM_PROMPT},
                {"role": "user", "content": f"TODAY: {today}\n\nTEXT:\n{text}"},
            ],
            temperature=0,
            max_tokens=800,
        )
    except Exception as exc:
        print(f"[agent] date extraction Groq error: {exc}")
        return []

    raw = _strip_fences(resp.choices[0].message.content or "")
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        print(f"[agent] date JSON parse failed: {raw!r}")
        return []
    if not isinstance(parsed, list):
        return []

    result: List[dict] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        start = _valid_iso(item.get("start"))
        if not start:
            continue
        end = _valid_iso(item.get("end")) if item.get("end") else None
        kind = item.get("kind") if item.get("kind") in ("DEADLINE", "EVENT", "PERIOD") else "EVENT"
        label = str(item.get("label") or "Date").strip()[:120]
        result.append({"label": label, "start": start, "end": end, "kind": kind})
    return result


@app.post("/extract-dates")
def extract_dates(req: ExtractDatesRequest):
    """
    Extract calendar dates from a notice's content (and optional attachments,
    including scanned PDFs/images via OCR). Used by the publish-time conflict guard.
    """
    today = req.today or _dt.date.today().isoformat()
    parts: List[str] = []
    if req.content:
        parts.append(req.content)

    attachment_chars = 0
    for att in req.attachments:
        t = _attachment_text(att)
        if t:
            attachment_chars += len(t)
            parts.append(f"\n[Attachment: {att.filename}]\n{t}")

    combined = "\n\n".join(parts)
    dates = _extract_dates_from_text(combined, today)
    print(
        f"[agent] /extract-dates → {len(dates)} date(s) from "
        f"{len(req.content)} content chars + {attachment_chars} attachment chars"
    )
    return {"dates": dates, "today": today}


# ════════════════════════════════════════════════════════════════════════════
#  FEASIBILITY ADVISOR  (warns admin when a notice gives too little lead time)
# ════════════════════════════════════════════════════════════════════════════

class FeasibilityRequest(BaseModel):
    subject: str = ""
    content: str = ""
    deadline: Optional[str] = None
    today: Optional[str] = None


FEASIBILITY_SYSTEM_PROMPT = """You assess whether a college NOTICE gives students enough real-world lead time to comply.

Context: Many students live far from campus and travel home during breaks. In India, CONFIRMED long-distance train tickets usually must be booked ~30 days in advance; last-minute travel is costly or impossible.

Read the notice, decide what action it forces on students and by when, and judge a realistic minimum notice period.

Return ONLY a JSON object (no markdown, no prose, no code fences):
{
  "requiresTravel": true | false,
  "category": "CAMPUS_RETURN" | "TRAVEL" | "IN_PERSON" | "GENERAL",
  "actionDate": "YYYY-MM-DD" or null,
  "recommendedLeadDays": <integer>,
  "rationale": "<one short sentence>",
  "suggestedGuidance": "<one or two sentences to add to the notice to help students comply>"
}

Definitions:
- CAMPUS_RETURN = college reopening, report to campus, return from vacation, occupy/vacate hostel → recommendedLeadDays around 30.
- TRAVEL = some travel required but not a full return → around 21.
- IN_PERSON = submit/attend/verify physically (local) → around 7.
- GENERAL = online or no logistics → around 3.
Resolve relative dates using TODAY. If there is no actionable date, set actionDate to null."""


def _assess_feasibility(subject: str, content: str, deadline, today: str):
    text = (
        f"Subject: {subject}\nDeadline field: {deadline or 'none'}\n\n{content}"
    ).strip()[:8000]
    try:
        resp = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": FEASIBILITY_SYSTEM_PROMPT},
                {"role": "user", "content": f"TODAY: {today}\n\nNOTICE:\n{text}"},
            ],
            temperature=0,
            max_tokens=400,
        )
    except Exception as exc:
        print(f"[agent] feasibility Groq error: {exc}")
        return None

    raw = _strip_fences(resp.choices[0].message.content or "")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        print(f"[agent] feasibility JSON parse failed: {raw!r}")
        return None
    if not isinstance(data, dict):
        return None

    cat = data.get("category")
    if cat not in ("CAMPUS_RETURN", "TRAVEL", "IN_PERSON", "GENERAL"):
        cat = "GENERAL"
    action = _valid_iso(data.get("actionDate")) if data.get("actionDate") else None
    try:
        lead = (
            int(data.get("recommendedLeadDays"))
            if data.get("recommendedLeadDays") is not None
            else None
        )
    except (ValueError, TypeError):
        lead = None

    return {
        "requiresTravel": bool(data.get("requiresTravel")),
        "category": cat,
        "actionDate": action,
        "recommendedLeadDays": lead,
        "rationale": str(data.get("rationale") or "").strip()[:300],
        "suggestedGuidance": str(data.get("suggestedGuidance") or "").strip()[:600],
    }


@app.post("/assess-feasibility")
def assess_feasibility(req: FeasibilityRequest):
    """Classify the notice's required action + realistic lead time (used by the
    publish-time Feasibility Advisor in Next.js)."""
    today = req.today or _dt.date.today().isoformat()
    result = _assess_feasibility(req.subject, req.content, req.deadline, today)
    if result is None:
        return {"ok": False, "today": today}
    print(
        f"[agent] /assess-feasibility → category={result['category']} "
        f"actionDate={result['actionDate']} lead={result['recommendedLeadDays']}"
    )
    return {"ok": True, "today": today, **result}


# ════════════════════════════════════════════════════════════════════════════
#  DEEP-RESEARCH VERIFIER AGENT  (Groq brain + live web search)
#
#  When a student reports they "can't comply" with a notice, this agent reads the
#  pain point and decides whether it is genuine. For externally checkable claims
#  (strikes/bandh, floods/weather, train/flight availability, holidays, exam
#  dates…) it runs real web searches and reasons over the evidence — a plan →
#  search → synthesise loop, like a deep-research agent, powered entirely by Groq
#  (no Gemini). Web search uses Tavily if TAVILY_API_KEY is set, else DuckDuckGo.
# ════════════════════════════════════════════════════════════════════════════

import html as _html
import urllib.parse as _urlparse

TAVILY_API_KEY = os.getenv("TAVILY_API_KEY")
_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)


class VerifyRequest(BaseModel):
    reportId: str
    reasonLabel: str = ""
    note: str = ""
    noticeTitle: str = ""
    noticeContent: str = ""
    today: Optional[str] = None


def _parse_ddg_html(text: str, max_results: int):
    results = []
    for m in _re.finditer(
        r'<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', text, _re.S
    ):
        href = _html.unescape(m.group(1))
        url = href
        try:
            parsed = _urlparse.urlparse(href)
            params = _urlparse.parse_qs(parsed.query)
            if "uddg" in params:
                url = params["uddg"][0]
        except Exception:
            pass
        title = _html.unescape(_re.sub(r"<[^>]+>", "", m.group(2))).strip()
        results.append({"title": title, "url": url, "snippet": ""})
        if len(results) >= max_results:
            break
    snippets = _re.findall(
        r'<a[^>]*class="result__snippet"[^>]*>(.*?)</a>', text, _re.S
    )
    for i, s in enumerate(snippets[: len(results)]):
        results[i]["snippet"] = _html.unescape(
            _re.sub(r"<[^>]+>", "", s)
        ).strip()[:500]
    return results


def _web_search(query: str, max_results: int = 4):
    """Best-effort web search. Tavily when configured, else DuckDuckGo HTML."""
    if TAVILY_API_KEY:
        try:
            r = httpx.post(
                "https://api.tavily.com/search",
                json={
                    "api_key": TAVILY_API_KEY,
                    "query": query,
                    "max_results": max_results,
                    "search_depth": "basic",
                },
                timeout=20,
            )
            if r.status_code == 200:
                data = r.json()
                return [
                    {
                        "title": x.get("title", ""),
                        "url": x.get("url", ""),
                        "snippet": (x.get("content") or "")[:500],
                    }
                    for x in data.get("results", [])[:max_results]
                ]
        except Exception as exc:
            print(f"[verifier] Tavily error: {exc}")
    try:
        r = httpx.post(
            "https://html.duckduckgo.com/html/",
            data={"q": query},
            headers={"User-Agent": _UA},
            timeout=20,
            follow_redirects=True,
        )
        if r.status_code == 200:
            return _parse_ddg_html(r.text, max_results)
        print(f"[verifier] DDG status {r.status_code}")
    except Exception as exc:
        print(f"[verifier] DDG error: {exc}")
    return []


VERIFY_PLAN_PROMPT = """You plan how to verify a student's reason for not complying with a college notice in time.

Return ONLY JSON:
{
  "externallyVerifiable": true | false,
  "claim": "<one-line restatement of the real-world claim to check, or ''>",
  "searchQueries": ["<up to 3 focused web-search queries, include city/state and month/year if relevant>"],
  "internalNote": "<if not externally verifiable, a one-sentence plausibility judgement>"
}

externallyVerifiable = the reason depends on public real-world facts you could look up: transport availability/prices (trains, flights, buses), bandh/strike/curfew, floods/cyclone/weather, public holidays/festivals, board or competitive exam dates, regional disruptions.
NOT externally verifiable = purely personal/internal ("forgot", "didn't feel like it", a private family matter) — judge plausibility instead."""


VERIFY_SYNTH_PROMPT = """You are a strict but fair verifier for a college. Decide whether a student's reason for being unable to comply with a notice in time is genuine, using the web evidence provided.

Return ONLY JSON:
{
  "status": "VERIFIED" | "PLAUSIBLE" | "UNVERIFIABLE" | "LIKELY_FALSE" | "IGNORE",
  "confidence": <integer 0-100>,
  "reasoning": "<2-3 sentences; cite what the evidence shows>",
  "recommendation": "<one sentence action for management>",
  "citedEvidence": [ {"title": "", "url": "", "snippet": "" } ]
}

Definitions:
- VERIFIED: evidence clearly supports the claim (e.g. a real strike/flood on those dates; confirmed tickets genuinely unavailable).
- PLAUSIBLE: consistent with general knowledge and reasonable, but no direct evidence found.
- UNVERIFIABLE: cannot confirm or deny from available info.
- LIKELY_FALSE: evidence contradicts the claim.
- IGNORE: vague or not a genuine hardship.
Be fair: real logistical hardships (long-distance travel, no confirmed tickets, strikes, disasters, exam clashes) deserve VERIFIED/PLAUSIBLE, not dismissal. Only choose citedEvidence from the sources provided."""


def _groq_json(system: str, user: str, max_tokens: int = 700, temperature: float = 0.1):
    try:
        resp = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=temperature,
            max_tokens=max_tokens,
        )
    except Exception as exc:
        print(f"[verifier] Groq error: {exc}")
        return None
    raw = _strip_fences(resp.choices[0].message.content or "")
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        print(f"[verifier] JSON parse failed: {raw!r}")
        return None


def _verify_plan(req: "VerifyRequest", today: str):
    user = (
        f"TODAY: {today}\n\nNOTICE: {req.noticeTitle}\n"
        f"STUDENT REASON: {req.reasonLabel}\n"
        f"STUDENT DETAILS: {req.note or '(none)'}"
    )
    return _groq_json(VERIFY_PLAN_PROMPT, user, max_tokens=400)


def _verify_synthesize(req: "VerifyRequest", evidence, today: str):
    if evidence:
        ev_text = "\n".join(
            f"[{i + 1}] {e.get('title', '')}\n{e.get('url', '')}\n{e.get('snippet', '')}"
            for i, e in enumerate(evidence)
        )
    else:
        ev_text = "(no web evidence found — judge on plausibility)"
    user = (
        f"TODAY: {today}\n\nNOTICE: {req.noticeTitle}\n"
        f"STUDENT REASON: {req.reasonLabel}\n"
        f"STUDENT DETAILS: {req.note or '(none)'}\n\n"
        f"WEB EVIDENCE:\n{ev_text}"
    )
    return _groq_json(VERIFY_SYNTH_PROMPT, user, max_tokens=700)


async def _verify_callback(report_id: str, verdict: dict, evidence):
    url = f"{APP_URL}/api/ai/verify-report"
    payload = {
        "reportId": report_id,
        "secret": AGENT_SECRET,
        "status": verdict.get("status", "UNVERIFIABLE"),
        "confidence": verdict.get("confidence"),
        "reasoning": verdict.get("reasoning", ""),
        "recommendation": verdict.get("recommendation", ""),
        "evidence": verdict.get("citedEvidence") or evidence[:3],
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                print(f"[verifier] ✓ stored verdict for report {report_id}")
            else:
                print(f"[verifier] ✗ callback {resp.status_code}: {resp.text[:120]}")
    except Exception as exc:
        print(f"[verifier] callback failed: {exc}")


@app.post("/verify-report")
async def verify_report(req: VerifyRequest):
    """Deep-research verification of a student hardship report."""
    today = req.today or _dt.date.today().isoformat()
    print(f"\n[verifier] ══ Verifying report {req.reportId}: {req.reasonLabel!r} ══")

    plan = _verify_plan(req, today)
    evidence: List[dict] = []
    if (
        plan
        and plan.get("externallyVerifiable")
        and isinstance(plan.get("searchQueries"), list)
    ):
        for q in plan["searchQueries"][:3]:
            if not q:
                continue
            print(f"[verifier] 🔎 {q}")
            evidence.extend(_web_search(str(q), max_results=4))
        seen, dedup = set(), []
        for e in evidence:
            u = e.get("url", "")
            if u and u in seen:
                continue
            seen.add(u)
            dedup.append(e)
        evidence = dedup[:8]
        print(f"[verifier] gathered {len(evidence)} source(s)")

    verdict = _verify_synthesize(req, evidence, today) or {
        "status": "UNVERIFIABLE",
        "confidence": 30,
        "reasoning": "The verifier could not complete its analysis.",
        "recommendation": "Review this report manually.",
        "citedEvidence": evidence[:3],
    }
    if verdict.get("status") not in (
        "VERIFIED",
        "PLAUSIBLE",
        "UNVERIFIABLE",
        "LIKELY_FALSE",
        "IGNORE",
    ):
        verdict["status"] = "UNVERIFIABLE"

    await _verify_callback(req.reportId, verdict, evidence)
    print(
        f"[verifier] ══ Done: {verdict.get('status')} "
        f"({verdict.get('confidence')}%) ══\n"
    )
    return {"ok": True, "today": today, **verdict}


# ════════════════════════════════════════════════════════════════════════════
#  NOTICE RECOMMENDER  (proactive: what should management publish next?)
#
#  Reads the operational signals (student voices, verified hardships,
#  unresponsive departments, recent-notice readiness) and drafts ready-to-publish
#  notices that solve the most important issues, written from management's side.
# ════════════════════════════════════════════════════════════════════════════

class RecoSignals(BaseModel):
    today: Optional[str] = None
    departments: List[dict] = []
    voices: List[dict] = []
    hardships: List[dict] = []
    unresponsive: List[dict] = []
    recentNotices: List[dict] = []


RECOMMEND_SYSTEM_PROMPT = """You are the chief-of-staff assistant to a college's management.

You are given operational signals: student complaints ("voices"), verified student hardships, departments that are unresponsive to notices, and recent notices with their readiness. Propose 2 to 4 NEW official notices management should publish to resolve the most important, actionable issues.

Think from management's perspective. Each notice must be clear, professional and actually address a real problem evident in the signals — e.g. extend an infeasible deadline, issue a travel advisory, direct an unresponsive department to act, address a recurring complaint, or clarify a process.

Return ONLY a JSON array (no markdown, no prose):
[
  {
    "title": "<concise official notice title>",
    "content": "<2-4 short professional paragraphs, ready to publish>",
    "targetDepartments": ["<exact department names from the provided list>"],
    "priority": "LOW" | "NORMAL" | "HIGH" | "URGENT",
    "rationale": "<one sentence naming the signal(s) this addresses>"
  }
]

Rules: use department names exactly as provided; base everything on the signals (do not invent facts); if signals are sparse, propose fewer (even 1); return [] only if there is genuinely nothing to act on."""


def _build_reco_digest(s: "RecoSignals", today: str) -> str:
    def fmt_list(items, render):
        return "\n".join(render(x) for x in items) if items else "  (none)"

    departments = "\n".join(
        f"  - {d.get('name', '')}: {d.get('description') or 'Campus department'}"
        for d in s.departments
    ) or "  (none)"
    voices = fmt_list(
        s.voices[:15],
        lambda v: f"  - [{v.get('department', '?')}] {str(v.get('message', ''))[:240]}",
    )
    hardships = fmt_list(
        s.hardships[:20],
        lambda h: (
            f"  - on \"{h.get('noticeTitle', '?')}\": {h.get('reason', '')} "
            f"(verifier: {h.get('verdict', '?')}"
            + (f", can comply by {h.get('canComplyBy')}" if h.get("canComplyBy") else "")
            + f") {str(h.get('note') or '')[:200]}"
        ),
    )
    unresponsive = fmt_list(
        s.unresponsive[:10],
        lambda u: f"  - {u.get('name', '')}: ignored {u.get('unacknowledgedCount', 0)} notices",
    )
    notices = fmt_list(
        s.recentNotices[:15],
        lambda n: (
            f"  - \"{n.get('title', '')}\" [{n.get('priority', '')}/{n.get('status', '')}] "
            f"deadline {n.get('deadline') or 'none'} | ready {n.get('ready', 0)}, "
            f"not-ready {n.get('notReady', 0)}, no-ack {n.get('unacknowledged', 0)}"
        ),
    )

    return f"""TODAY: {today}

DEPARTMENTS (use these exact names as targets):
{departments}

STUDENT VOICES (complaints / experiences):
{voices}

VERIFIED STUDENT HARDSHIPS (from the deep-research verifier):
{hardships}

UNRESPONSIVE DEPARTMENTS:
{unresponsive}

RECENT ACTIVE NOTICES & READINESS:
{notices}

Task: propose the notices management should publish next to resolve the most important issues. Return ONLY the JSON array."""


@app.post("/recommend-notices")
def recommend_notices(req: RecoSignals):
    today = req.today or _dt.date.today().isoformat()
    digest = _build_reco_digest(req, today)
    data = _groq_json(RECOMMEND_SYSTEM_PROMPT, digest, max_tokens=1800, temperature=0.4)

    if isinstance(data, list):
        arr = data
    elif isinstance(data, dict) and isinstance(data.get("recommendations"), list):
        arr = data["recommendations"]
    else:
        arr = []

    recos = []
    for item in arr[:4]:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()[:160]
        content = str(item.get("content") or "").strip()[:4000]
        if not title or not content:
            continue
        prio = item.get("priority")
        if prio not in ("LOW", "NORMAL", "HIGH", "URGENT"):
            prio = "NORMAL"
        tdepts = item.get("targetDepartments")
        if not isinstance(tdepts, list):
            tdepts = []
        recos.append(
            {
                "title": title,
                "content": content,
                "priority": prio,
                "rationale": str(item.get("rationale") or "").strip()[:300],
                "targetDepartments": [str(x) for x in tdepts][:6],
            }
        )

    print(f"[agent] /recommend-notices → {len(recos)} recommendation(s)")
    return {"ok": True, "today": today, "recommendations": recos}
