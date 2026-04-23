# voice-standup

Record a 60-second voice note. Get structured standup notes, Jira tickets, and a Slack summary — automatically.

[demo.gif placeholder]

## What it does

Talk for 60 seconds. voice-standup transcribes your audio, extracts what you did yesterday, what you're doing today, and any blockers — then creates Jira tickets for each blocker and posts a human-sounding summary to Slack. All in under 30 seconds.

## Stack

Python · FastAPI · Uvicorn · Whisper API · Claude claude-sonnet-4-20250514 · Jira REST API v3 · Slack Incoming Webhooks · Vanilla JS

## Setup

```bash
git clone <repo>
cd voice-standup
pip install -r requirements.txt
cp .env.example .env
# fill in env vars
uvicorn main:app --reload
# open http://localhost:8000
```

## Project structure

```
voice-standup/
├── main.py               ← FastAPI app, mounts routes + static files
├── routers/
│   ├── transcribe.py     ← POST /api/transcribe  (OpenAI Whisper)
│   ├── extract.py        ← POST /api/extract     (Claude)
│   ├── jira.py           ← POST /api/jira        (Jira REST API)
│   └── slack.py          ← POST /api/slack       (Slack webhook)
├── static/
│   ├── index.html        ← single-page UI
│   └── app.js            ← state machine, recorder, waveform, history
├── requirements.txt
└── .env.example
```

## Env vars

| Variable | Where to get it |
|---|---|
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `OPENAI_API_KEY` | platform.openai.com |
| `JIRA_BASE_URL` | e.g. `https://yourcompany.atlassian.net` |
| `JIRA_EMAIL` | your Atlassian account email |
| `JIRA_API_TOKEN` | id.atlassian.com/manage-profile/security |
| `JIRA_PROJECT_KEY` | e.g. `ENG` |
| `SLACK_WEBHOOK_URL` | api.slack.com/apps → Incoming Webhooks |

## How it works

```
Voice → Whisper transcription → Claude extracts structure →
Jira REST API creates tickets → Slack Incoming Webhook posts summary
```

## Why

Every developer talks their standup anyway. This just turns that conversation into action.
