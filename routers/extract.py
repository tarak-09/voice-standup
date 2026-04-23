import json
import uuid
import os
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from anthropic import AsyncAnthropic

router = APIRouter()
client = AsyncAnthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

SYSTEM_PROMPT = """You are a standup meeting assistant. Extract structured standup information from a voice transcript. Return ONLY a raw JSON object, no markdown, no backticks.

Shape:
{
  "yesterday": ["string array of completed items"],
  "today": ["string array of planned items"],
  "blockers": [
    { "id": "uuid", "description": "blocker description" }
  ],
  "mood": "on-track" | "at-risk" | "blocked",
  "slackSummary": "2-3 sentence plain English standup summary written in first person, casual but professional tone. Format: Yesterday I... Today I'm... [Blockers if any]"
}

Rules:
- mood is "blocked" if any blockers exist, "at-risk" if today items seem behind schedule based on context, otherwise "on-track"
- Each item in yesterday/today should be one clear sentence
- blocker description should be specific and actionable
- slackSummary should sound like a human wrote it, not a robot
- If you cannot find information for a field, return an empty array"""


class ExtractRequest(BaseModel):
    transcript: str


@router.post("/extract")
async def extract(req: ExtractRequest):
    message = await client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=1024,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": f"Transcript: {req.transcript}"}],
    )

    raw = message.content[0].text if message.content else ""
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Failed to parse Claude response")

    for blocker in parsed.get("blockers", []):
        if not blocker.get("id"):
            blocker["id"] = str(uuid.uuid4())

    return {
        "yesterday": parsed.get("yesterday", []),
        "today": parsed.get("today", []),
        "blockers": parsed.get("blockers", []),
        "mood": parsed.get("mood", "on-track"),
        "slackSummary": parsed.get("slackSummary", ""),
        "rawTranscript": req.transcript,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }
