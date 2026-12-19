"""Service IA InterviewLab (FastAPI).

Appelé uniquement par le backend Spring Boot. Il s'appuie sur un LLM local servi par Ollama pour :
analyser un CV, générer les questions d'entretien, évaluer chaque réponse et rédiger le rapport final.
Il propose aussi la transcription vocale (Whisper) des réponses orales.
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from . import prompts
from .config import get_settings
from .llm import LlmError, OllamaClient
from .pdf import PdfError, extract_text
from .schemas import (
    CvProfile,
    EvaluateAnswerRequest,
    EvaluateAnswerResponse,
    GenerateQuestionsRequest,
    GenerateQuestionsResponse,
    GenerateReportRequest,
    GenerateReportResponse,
    TranscriptionResponse,
)
from .speech import SpeechUnavailable, Transcriber

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s : %(message)s")
log = logging.getLogger("ai-service")

MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_AUDIO_BYTES = 12 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not hasattr(app.state, "llm"):  # les tests peuvent injecter leur propre client
        app.state.llm = OllamaClient(settings)
    if not hasattr(app.state, "transcriber"):
        app.state.transcriber = Transcriber(settings)
    log.info("Service IA prêt (Ollama : %s, modèle : %s)", settings.ollama_base_url, settings.ollama_model)
    yield
    await app.state.llm.close()


app = FastAPI(title="InterviewLab - Service IA", version="1.0.0", lifespan=lifespan)


@app.exception_handler(LlmError)
async def llm_error_handler(_request: Request, exc: LlmError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


def llm(request: Request) -> OllamaClient:
    return request.app.state.llm


@app.get("/health")
async def health(request: Request):
    ollama = await llm(request).health()
    status = "UP" if ollama["reachable"] and ollama["modelAvailable"] else "DEGRADED"
    return {"status": status, "ollama": ollama}


@app.post("/cv/analyze", response_model=CvProfile, response_model_by_alias=True)
async def analyze_cv(request: Request, file: UploadFile = File(...)):
    content = await file.read(MAX_PDF_BYTES + 1)
    if len(content) > MAX_PDF_BYTES:
        raise HTTPException(413, "Le fichier PDF est trop volumineux.")
    try:
        text = await run_in_threadpool(extract_text, content, get_settings().cv_max_chars)
    except PdfError as exc:
        raise HTTPException(422, str(exc)) from exc
    return await llm(request).generate(prompts.CV_SYSTEM, prompts.cv_prompt(text), CvProfile)


@app.post("/questions/generate", response_model=GenerateQuestionsResponse, response_model_by_alias=True)
async def generate_questions(request: Request, body: GenerateQuestionsRequest):
    client = llm(request)
    best: list = []
    # Les petits modèles produisent parfois moins de questions que demandé : une seconde tentative au besoin.
    for _ in range(2):
        result = await client.generate(prompts.QUESTIONS_SYSTEM, prompts.questions_prompt(body),
                                       GenerateQuestionsResponse)
        unique, seen = [], set()
        for q in result.questions:
            key = q.question_text.strip().lower()
            if key and key not in seen:
                seen.add(key)
                unique.append(q)
        if len(unique) > len(best):
            best = unique
        if len(best) >= body.question_count:
            break
    if not best:
        raise HTTPException(502, "Le modèle d'IA n'a généré aucune question.")
    return GenerateQuestionsResponse(questions=best[: body.question_count])


@app.post("/answers/evaluate", response_model=EvaluateAnswerResponse, response_model_by_alias=True)
async def evaluate_answer(request: Request, body: EvaluateAnswerRequest):
    return await llm(request).generate(prompts.EVALUATION_SYSTEM, prompts.evaluation_prompt(body),
                                       EvaluateAnswerResponse)


@app.post("/reports/generate", response_model=GenerateReportResponse, response_model_by_alias=True)
async def generate_report(request: Request, body: GenerateReportRequest):
    return await llm(request).generate(prompts.REPORT_SYSTEM, prompts.report_prompt(body), GenerateReportResponse)


@app.post("/speech/transcribe", response_model=TranscriptionResponse)
async def transcribe(request: Request, audio: UploadFile = File(...)):
    content = await audio.read(MAX_AUDIO_BYTES + 1)
    if not content:
        raise HTTPException(400, "L'enregistrement audio est vide.")
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "L'enregistrement audio est trop long.")
    name = audio.filename or "answer.webm"
    suffix = "." + name.rsplit(".", 1)[-1] if "." in name else ".webm"
    try:
        text = await run_in_threadpool(request.app.state.transcriber.transcribe, content, suffix)
    except SpeechUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    return TranscriptionResponse(text=text)
