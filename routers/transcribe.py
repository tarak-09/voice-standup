from fastapi import APIRouter, UploadFile, File, HTTPException
from openai import AsyncOpenAI
import os

router = APIRouter()
client = AsyncOpenAI(api_key=os.environ.get("OPENAI_API_KEY"))


@router.post("/transcribe")
async def transcribe(file: UploadFile = File(...)):
    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 25MB limit")

    try:
        transcript = await client.audio.transcriptions.create(
            model="whisper-1",
            file=(file.filename or "standup.webm", content, file.content_type or "audio/webm"),
            language="en",
            response_format="text",
        )
        return {"transcript": transcript.strip()}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Whisper error: {e}")
