from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from routers import transcribe, extract, jira, slack

app = FastAPI(title="voice-standup")

app.include_router(transcribe.router, prefix="/api")
app.include_router(extract.router, prefix="/api")
app.include_router(jira.router, prefix="/api")
app.include_router(slack.router, prefix="/api")

app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
async def index():
    return FileResponse("static/index.html")
