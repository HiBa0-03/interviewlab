"""Service IA InterviewLab (FastAPI).

Appelé uniquement par le backend Spring Boot. Il s'appuie sur un LLM local servi par Ollama pour :
analyser un CV, générer les questions d'entretien, évaluer chaque réponse et rédiger le rapport final.
Il propose aussi la transcription vocale (Whisper) des réponses orales.

V2 :
- CV : extraction directe du texte + analyse des rubriques par règles (quelques millisecondes) ; le LLM ne
  structure que les rubriques que les règles n'ont pas su lire ; OCR seulement pour les PDF image ; cache.
- Questions : plan déterministe ancré dans le CV et le poste, formulé par le LLM.
- Évaluation : grilles RH / technique distinctes, non-réponses notées sans LLM, détails par critère.
- Rapport : contrôlé (cohérence avec la note, pas de compétence inventée), synthèse factuelle de secours.
"""

import hashlib
import logging
import re
import time
from collections import OrderedDict
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from . import prompts
from .config import get_settings
from .cv_parser import dedupe, parse_cv
from .evaluation import (
    distinct_recommendations,
    check_report,
    classify_answer,
    factual_improvements,
    factual_strengths,
    factual_summary,
    finalize_evaluation,
    no_answer_response,
    score_level,
)
from .interview_plan import build_plan, clean_points, matches_theme, mentions, similar, tech_vocabulary
from .llm import LlmError, OllamaClient
from .pdf import PdfError, extract
from .schemas import (
    CvAnalysis,
    CvProfile,
    EvaluateAnswerRequest,
    EvaluateAnswerResponse,
    GeneratedQuestion,
    GenerateQuestionsRequest,
    GenerateQuestionsResponse,
    GenerateReportRequest,
    GenerateReportResponse,
    LlmCoaching,
    LlmCvSections,
    LlmEvaluation,
    LlmQuestions,
    LlmReport,
    StructureCvRequest,
    TranscriptionResponse,
)
from .speech import AudioUnreadable, SpeechUnavailable, Transcriber

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s : %(message)s")
log = logging.getLogger("ai-service")

MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_AUDIO_BYTES = 12 * 1024 * 1024
CV_CACHE_SIZE = 64


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not hasattr(app.state, "llm"):  # les tests peuvent injecter leur propre client
        app.state.llm = OllamaClient(settings)
    if not hasattr(app.state, "transcriber"):
        app.state.transcriber = Transcriber(settings)
        if settings.whisper_preload:
            app.state.transcriber.preload_in_background()
    if not hasattr(app.state, "cv_cache"):
        app.state.cv_cache = OrderedDict()
    log.info("Service IA prêt (Ollama : %s, modèle : %s)", settings.ollama_base_url, settings.ollama_model)
    yield
    await app.state.llm.close()


app = FastAPI(title="InterviewLab - Service IA", version="2.0.0", lifespan=lifespan)


@app.exception_handler(LlmError)
async def llm_error_handler(_request: Request, exc: LlmError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


def llm(request: Request) -> OllamaClient:
    return request.app.state.llm


@app.get("/health")
async def health(request: Request):
    ollama = await llm(request).health()
    status = "UP" if ollama["reachable"] and ollama["modelAvailable"] else "DEGRADED"
    transcriber = getattr(request.app.state, "transcriber", None)
    speech = transcriber.status() if transcriber is not None else None
    return {"status": status, "ollama": ollama, "speech": speech}


# ================================================================== CV


async def _read_pdf(file: UploadFile) -> bytes:
    content = await file.read(MAX_PDF_BYTES + 1)
    if len(content) > MAX_PDF_BYTES:
        raise HTTPException(413, "Le fichier PDF est trop volumineux.")
    if not content:
        raise HTTPException(400, "Le fichier PDF est vide.")
    return content


def _extract_and_parse(content: bytes) -> CvAnalysis:
    settings = get_settings()
    started = time.monotonic()
    extracted = extract(content, settings.cv_max_chars, settings.ocr_enabled, settings.ocr_languages,
                        settings.ocr_max_pages)
    parsed = parse_cv(extracted.text)
    profile = CvProfile.model_validate(parsed.to_profile())
    return CvAnalysis(
        profile=profile, method=extracted.method, needs_ai=parsed.needs_ai, sections_found=parsed.sections_found,
        text=extracted.text, duration_ms=int((time.monotonic() - started) * 1000),
    )


async def _extract_cached(request: Request, content: bytes) -> CvAnalysis:
    cache: OrderedDict = request.app.state.cv_cache
    key = hashlib.sha256(content).hexdigest()
    if key in cache:
        cache.move_to_end(key)
        log.info("CV déjà extrait (cache)")
        return cache[key].model_copy(deep=True)
    try:
        analysis = await run_in_threadpool(_extract_and_parse, content)
    except PdfError as exc:
        raise HTTPException(422, str(exc)) from exc
    cache[key] = analysis
    while len(cache) > CV_CACHE_SIZE:
        cache.popitem(last=False)
    log.info("CV extrait en %d ms (méthode %s, rubriques %s, à compléter par l'IA : %s)",
             analysis.duration_ms, analysis.method, analysis.sections_found, analysis.needs_ai or "aucune")
    return analysis.model_copy(deep=True)


def _merge_profile(base: CvProfile, ai: LlmCvSections, needs: list[str]) -> CvProfile:
    merged = base.model_copy(deep=True)
    everything = "all" in needs
    if ai.experiences and (everything or "experience" in needs or not merged.experiences):
        merged.experiences = ai.experiences
    if ai.projects and (everything or "projects" in needs or not merged.projects):
        merged.projects = ai.projects
    if ai.education and (everything or "education" in needs or not merged.education):
        merged.education = ai.education
    if ai.languages and not merged.languages:
        merged.languages = ai.languages
    if ai.interests and not merged.interests:
        merged.interests = ai.interests
    merged.skills = dedupe(merged.skills + [s for s in ai.skills if s.strip()])
    return merged


async def _structure(request: Request, analysis: CvAnalysis) -> CvAnalysis:
    if not analysis.needs_ai:
        return analysis
    started = time.monotonic()
    text = analysis.text[: get_settings().cv_max_chars]
    ai = await llm(request).generate(prompts.CV_SYSTEM, prompts.cv_prompt(text, analysis.needs_ai), LlmCvSections,
                                     temperature=0.1)
    analysis.profile = _merge_profile(analysis.profile, ai, analysis.needs_ai)
    analysis.method = f"{analysis.method}_AI"
    analysis.duration_ms += int((time.monotonic() - started) * 1000)
    log.info("Rubriques %s structurées par l'IA en %d ms", analysis.needs_ai, int((time.monotonic() - started) * 1000))
    return analysis


@app.post("/cv/extract", response_model=CvAnalysis, response_model_by_alias=True)
async def extract_cv(request: Request, file: UploadFile = File(...)):
    """Étape 1 (rapide, sans LLM) : texte du PDF + profil structuré par règles + rubriques à compléter."""
    return await _extract_cached(request, await _read_pdf(file))


@app.post("/cv/structure", response_model=CvAnalysis, response_model_by_alias=True)
async def structure_cv(request: Request, body: StructureCvRequest):
    """Étape 2 (seulement si nécessaire) : le LLM structure les rubriques que les règles n'ont pas su lire."""
    analysis = CvAnalysis(profile=body.profile, method=body.method, needs_ai=body.needs_ai, text=body.text)
    return await _structure(request, analysis)


@app.post("/cv/analyze", response_model=CvProfile, response_model_by_alias=True)
async def analyze_cv(request: Request, file: UploadFile = File(...)):
    """Compatibilité V1 : les deux étapes en un seul appel."""
    analysis = await _structure(request, await _extract_cached(request, await _read_pdf(file)))
    return analysis.profile


# ================================================================== questions


_QUESTION_FIXES = [
    (re.compile(r"\bPourrai[st]?[- ]vous\b", re.I), "Pourriez-vous"),
    (re.compile(r"\bPeu[tx]?[- ]vous\b", re.I), "Pouvez-vous"),
    (re.compile(r"\bPouvai[st]?[- ]vous\b", re.I), "Pouviez-vous"),
    (re.compile(r"\bVoudrai[st]?[- ]vous\b", re.I), "Voudriez-vous"),
    # « Pourriez-vous se présenter » -> « Pourriez-vous vous présenter »
    (re.compile(r"\b(\w+ez-vous) (se|s['’])\s*", re.I), r"\1 vous "),
]


def polish_question(text: str) -> str:
    """Corrige les tournures fautives fréquentes du petit modèle et la ponctuation (sans changer le sens)."""
    t = " ".join(text.split())
    t = re.sub(r"^(question\s*\d+\s*[:.)-]\s*)", "", t, flags=re.I)
    for pattern, repl in _QUESTION_FIXES:
        t = pattern.sub(repl, t)
    t = re.sub(r"\s*\?(?=\s|$)", " ?", t)
    if t and t[0].islower():
        t = t[0].upper() + t[1:]
    if t and not t.endswith(("?", ".")):
        t += " ?"
    return t


@app.post("/questions/generate", response_model=GenerateQuestionsResponse, response_model_by_alias=True)
async def generate_questions(request: Request, body: GenerateQuestionsRequest):
    slots, level = build_plan(body.profile, body.interview_type, body.target_position, body.question_count)
    if not slots:
        raise HTTPException(422, "Le profil ne contient pas assez d'informations pour préparer l'entretien.")
    result = await llm(request).generate(
        prompts.QUESTIONS_SYSTEM,
        prompts.questions_prompt(body.target_position, body.interview_type, level, slots),
        LlmQuestions, temperature=0.4,
    )
    by_slot = {}
    for q in result.questions:
        if 1 <= q.slot <= len(slots) and q.slot not in by_slot:
            by_slot[q.slot] = q

    vocab = tech_vocabulary(body.profile)
    final: list[GeneratedQuestion] = []
    replaced = 0
    for index, slot in enumerate(slots, start=1):
        q = by_slot.get(index)
        text = polish_question(q.question_text) if q else ""
        usable = (
            len(text) >= 15
            and all(mentions(text, word) for word in slot.must_mention)
            and matches_theme(text, slot.kind)
            and not any(similar(text, other.question_text) for other in final)
        )
        points = clean_points(q.expected_points, slot, vocab) if (q and usable) else []
        if not usable:
            # Formulation du LLM absente, hors sujet ou en double : question construite à partir des mêmes faits du CV.
            text, points = slot.template_question, list(slot.template_points)
            replaced += 1
        elif len(points) < 2:
            points = list(slot.template_points)
        final.append(GeneratedQuestion(question_text=text, expected_points=points, category=slot.category,
                                       focus=f"{slot.focus}. {slot.facts}"[:900]))
    log.info("%d questions générées (%d reformulées à partir du plan), profil %s", len(final), replaced, level)
    return GenerateQuestionsResponse(questions=final)


# ================================================================== évaluation


def _category(body: EvaluateAnswerRequest) -> str:
    if body.category:
        return body.category
    if body.interview_type in ("HR", "TECHNICAL"):
        return body.interview_type
    technical_words = ("technique", "architecture", "api", "code", "spring", "base de données", "framework",
                       "implément", "sécuris", "test", "déploi")
    q = body.question_text.lower()
    return "TECHNICAL" if any(w in q for w in technical_words) else "HR"


@app.post("/answers/evaluate", response_model=EvaluateAnswerResponse, response_model_by_alias=True)
async def evaluate_answer(request: Request, body: EvaluateAnswerRequest):
    category = _category(body)
    quality = classify_answer(body.answer, body.skipped)
    if quality != "ANSWERED":
        # Rien à noter : 0 sans solliciter le LLM pour la note ; il prépare seulement un exemple de réponse.
        coaching = None
        try:
            coaching = await llm(request).generate(prompts.COACHING_SYSTEM, prompts.coaching_prompt(body),
                                                   LlmCoaching, temperature=0.3)
        except LlmError as exc:
            log.warning("Exemple de réponse indisponible : %s", exc.message)
        return no_answer_response(quality, coaching)
    result = await llm(request).generate(prompts.EVALUATION_SYSTEM, prompts.evaluation_prompt(body, category),
                                         LlmEvaluation, temperature=0.2)
    return finalize_evaluation(result)


# ================================================================== rapport


@app.post("/reports/generate", response_model=GenerateReportResponse, response_model_by_alias=True)
async def generate_report(request: Request, body: GenerateReportRequest):
    level = score_level(body.global_score)
    client = llm(request)
    report = await client.generate(prompts.REPORT_SYSTEM, prompts.report_prompt(body, level), LlmReport,
                                   temperature=0.3)
    cleaned, problems = check_report(report, body)
    if problems:
        log.warning("Rapport incohérent (%s) : nouvelle rédaction", ", ".join(problems))
        report = await client.generate(prompts.REPORT_SYSTEM, prompts.report_prompt(body, level, strict=True),
                                       LlmReport, temperature=0.1)
        cleaned, problems = check_report(report, body)
    summary = cleaned.summary
    if problems:
        log.warning("Rapport toujours incohérent (%s) : synthèse factuelle", ", ".join(problems))
        summary = factual_summary(body)
    strengths = cleaned.strengths or factual_strengths(body)
    improvements = cleaned.improvements
    if len(improvements) < 2:
        improvements = improvements + [i for i in factual_improvements(body) if i not in improvements]
    return GenerateReportResponse(
        summary=summary, strengths=strengths, improvements=improvements[:5],
        technical_assessment=cleaned.technical_assessment, behavioral_assessment=cleaned.behavioral_assessment,
        communication_assessment=cleaned.communication_assessment,
        recommendations=distinct_recommendations(cleaned.recommendations, improvements[:5], body),
        level=level, consistency_warnings=problems,
    )


# ================================================================== voix

AUDIO_SUFFIXES = {"webm", "ogg", "oga", "opus", "mp4", "m4a", "aac", "mp3", "mpeg", "wav", "wave", "flac"}


def audio_suffix(filename: str | None, content_type: str | None) -> str:
    """Extension du fichier temporaire : FFmpeg sait détecter le format, mais une extension juste l'aide."""
    name = (filename or "").lower()
    ext = name.rsplit(".", 1)[-1] if "." in name else ""
    if ext in AUDIO_SUFFIXES:
        return "." + ext
    ctype = (content_type or "").lower()
    for key, suffix in (("webm", ".webm"), ("ogg", ".ogg"), ("mp4", ".mp4"), ("aac", ".aac"),
                        ("mpeg", ".mp3"), ("wav", ".wav")):
        if key in ctype:
            return suffix
    return ".webm"


@app.post("/speech/transcribe", response_model=TranscriptionResponse)
async def transcribe(request: Request, audio: UploadFile = File(...)):
    content = await audio.read(MAX_AUDIO_BYTES + 1)
    if not content:
        raise HTTPException(400, "L'enregistrement audio est vide.")
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "L'enregistrement audio est trop long.")
    suffix = audio_suffix(audio.filename, audio.content_type)
    try:
        text = await run_in_threadpool(request.app.state.transcriber.transcribe, content, suffix)
    except AudioUnreadable as exc:
        raise HTTPException(422, str(exc)) from exc
    except SpeechUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    return TranscriptionResponse(text=text)
