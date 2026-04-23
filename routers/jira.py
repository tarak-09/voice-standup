import base64
import os
from datetime import date
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import httpx
import asyncio

router = APIRouter()


class Blocker(BaseModel):
    id: str
    description: str


class JiraRequest(BaseModel):
    blockers: list[Blocker]


async def create_ticket(client: httpx.AsyncClient, blocker: Blocker, auth: str, base_url: str, project_key: str) -> dict:
    today = date.today().strftime("%B %d, %Y")
    try:
        res = await client.post(
            f"{base_url}/rest/api/3/issue",
            headers={
                "Authorization": f"Basic {auth}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json={
                "fields": {
                    "project": {"key": project_key},
                    "summary": blocker.description,
                    "description": {
                        "type": "doc",
                        "version": 1,
                        "content": [
                            {
                                "type": "paragraph",
                                "content": [{"type": "text", "text": f"Auto-created from voice standup on {today}"}],
                            }
                        ],
                    },
                    "issuetype": {"name": "Impediment"},
                    "priority": {"name": "High"},
                }
            },
            timeout=15,
        )
        if res.status_code in (200, 201):
            data = res.json()
            return {"blockerId": blocker.id, "key": data["key"], "url": f"{base_url}/browse/{data['key']}", "status": "created"}
        return {"blockerId": blocker.id, "key": "", "url": "", "status": "failed"}
    except Exception:
        return {"blockerId": blocker.id, "key": "", "url": "", "status": "failed"}


@router.post("/jira")
async def create_jira_tickets(req: JiraRequest):
    base_url = os.environ.get("JIRA_BASE_URL", "").rstrip("/")
    email = os.environ.get("JIRA_EMAIL", "")
    token = os.environ.get("JIRA_API_TOKEN", "")
    project_key = os.environ.get("JIRA_PROJECT_KEY", "")

    if not all([base_url, email, token, project_key]):
        raise HTTPException(status_code=500, detail="Jira env vars not configured")

    auth = base64.b64encode(f"{email}:{token}".encode()).decode()

    async with httpx.AsyncClient() as client:
        results = await asyncio.gather(
            *[create_ticket(client, b, auth, base_url, project_key) for b in req.blockers]
        )

    return list(results)
