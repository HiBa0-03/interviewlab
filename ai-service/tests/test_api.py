import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import OllamaClient
from app.main import app
from tests.fake_ollama import fake_content
from tests.pdf_factory import make_pdf


class FakeTranscriber:
    def __init__(self, result=None, error=None):
        self.result, self.error, self.calls = result, error, []

    def transcribe(self, audio: bytes, suffix: str) -> str:
        self.calls.append(suffix)
        if self.error:
            raise self.error
        return self.result

    def status(self):
        return {"model": "fake", "loaded": True, "loading": False, "error": None}


def make_client(handler, transcriber=None) -> TestClient:
    settings = Settings(ollama_base_url="http://ollama.test", llm_max_attempts=2)
    app.state.llm = OllamaClient(settings, transport=httpx.MockTransport(handler))
    app.state.transcriber = transcriber or FakeTranscriber(result="bonjour")
    return TestClient(app)

REAL_ANSWER = "Pendant mon stage, j'ai sécurisé l'API avec JWT et j'ai testé chaque route avec Postman."


def ollama_ok(request: httpx.Request) -> httpx.Response:
    if request.url.path == "/api/tags":
        return httpx.Response(200, json={"models": [{"name": "qwen2.5:3b"}]})
    payload = json.loads(request.content)
    return httpx.Response(200, json={"message": {"content": json.dumps(fake_content(payload))}})


@pytest.fixture(autouse=True)
def cleanup():
    yield
    for attr in ("llm", "transcriber", "cv_cache"):
        if hasattr(app.state, attr):
            delattr(app.state, attr)


def test_health_up():
    with make_client(ollama_ok) as client:
        body = client.get("/health").json()
    assert body["status"] == "UP"
    assert body["ollama"]["modelAvailable"] is True


def test_analyze_cv_returns_profile():
    pdf = make_pdf("Hiba El Khayat - Developpeuse Java Spring Boot - Stage ACME 2025 - EMSI")
    with make_client(ollama_ok) as client:
        response = client.post("/cv/analyze", files={"file": ("cv.pdf", pdf, "application/pdf")})
    assert response.status_code == 200
    assert "Java" in response.json()["skills"]


def test_analyze_cv_rejects_pdf_without_text():
    with make_client(ollama_ok) as client:
        response = client.post("/cv/analyze", files={"file": ("cv.pdf", make_pdf(""), "application/pdf")})
    assert response.status_code == 422
    assert "texte" in response.json()["detail"]


def test_generate_questions_count_and_camel_case():
    body = {"profile": {"skills": ["Java"]}, "interviewType": "TECHNICAL",
            "targetPosition": "Développeur Java", "questionCount": 4}
    with make_client(ollama_ok) as client:
        response = client.post("/questions/generate", json=body)
    assert response.status_code == 200
    questions = response.json()["questions"]
    assert len(questions) == 4
    assert questions[0]["expectedPoints"]


def test_evaluate_answer_scores_in_range():
    body = {"interviewType": "HR", "targetPosition": "Développeur", "questionText": "Parlez-moi de vous.",
            "expectedPoints": ["Parcours"], "answer": "Je suis étudiante en ingénierie et j'ai fait un stage chez ACME."}
    with make_client(ollama_ok) as client:
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 200
    data = response.json()
    assert 0 <= data["relevance"] <= 10 and data["feedback"]


def test_generate_report():
    body = {"interviewType": "MIXED", "targetPosition": "Développeur", "globalScore": 7.5,
            "criteriaScores": {"relevance": 8, "accuracy": 7, "completeness": 7, "clarity": 8},
            "items": [{"questionText": "Q", "answer": "R", "scoreGlobal": 7.5, "feedback": "Bien"}]}
    with make_client(ollama_ok) as client:
        response = client.post("/reports/generate", json=body)
    assert response.status_code == 200
    assert response.json()["summary"]


def test_invalid_llm_json_is_retried_then_502():
    calls = {"n": 0}

    def bad(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        return httpx.Response(200, json={"message": {"content": "pas du json"}})

    body = {"interviewType": "HR", "targetPosition": "Dev", "questionText": "Q ?", "answer": REAL_ANSWER}
    with make_client(bad) as client:
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 502
    assert calls["n"] == 2


def test_missing_model_gives_clear_503():
    with make_client(lambda r: httpx.Response(404, json={"error": "model not found"})) as client:
        body = {"interviewType": "HR", "targetPosition": "Dev", "questionText": "Q ?", "answer": REAL_ANSWER}
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 503
    assert "ollama pull" in response.json()["detail"]


def test_ollama_unreachable_gives_503():
    def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused")

    with make_client(down) as client:
        body = {"interviewType": "HR", "targetPosition": "Dev", "questionText": "Q ?", "answer": REAL_ANSWER}
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 503


def test_inline_schema_removes_refs():
    from app.llm import inline_schema
    from app.schemas import CvProfile

    flat = inline_schema(CvProfile.model_json_schema(by_alias=True))
    assert "skillGroups" in flat["properties"]
    text = json.dumps(flat)
    assert "$ref" not in text and "$defs" not in text
    assert flat["properties"]["experiences"]["items"]["properties"]["company"]["type"] == "string"
    assert flat["title"] == "CvProfile"


# ---------------------------------------------------------------- V2 : CV


def test_extract_cv_structures_sections_without_calling_the_llm():
    from tests.sample_cv import SAMPLE_CV_TEXT
    from app.cv_parser import strip_accents

    calls = {"chat": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/chat":
            calls["chat"] += 1
        return ollama_ok(request)

    ascii_text = strip_accents(SAMPLE_CV_TEXT).replace("’", "'").replace("–", "-").replace("•", "-")
    pdf = make_pdf(ascii_text)
    with make_client(handler) as client:
        first = client.post("/cv/extract", files={"file": ("cv.pdf", pdf, "application/pdf")})
        second = client.post("/cv/analyze", files={"file": ("cv.pdf", pdf, "application/pdf")})
    assert first.status_code == 200 and second.status_code == 200
    body = first.json()
    assert body["method"] == "TEXT" and body["needsAi"] == []
    profile = body["profile"]
    assert profile["languages"] and profile["interests"] == ["Photographie", "Course a pied"]
    assert profile["experiences"][0]["company"] == "ACME Logistique"
    assert calls["chat"] == 0  # aucun appel au LLM : le CV est structuré par règles


def test_structure_cv_uses_llm_only_for_missing_sections():
    body = {"text": "Jean Dupont, developpeur Java chez ACME depuis 2022.", "needsAi": ["all"],
            "profile": {"skills": ["Java"]}}
    with make_client(ollama_ok) as client:
        response = client.post("/cv/structure", json=body)
    assert response.status_code == 200
    data = response.json()
    assert data["method"] == "TEXT_AI"
    assert data["profile"]["experiences"][0]["company"] == "ACME"
    assert data["profile"]["skills"][0] == "Java"


def test_old_v1_profile_is_still_accepted():
    body = {"profile": {"skills": ["Java"], "experiences": [{"title": "Stage", "company": "OCP", "period": "2025",
                                                             "description": "API"}]},
            "interviewType": "HR", "targetPosition": "Développeur Java", "questionCount": 3}
    with make_client(ollama_ok) as client:
        response = client.post("/questions/generate", json=body)
    assert response.status_code == 200
    questions = response.json()["questions"]
    assert len(questions) == 3 and all(q["category"] == "HR" for q in questions)


# ---------------------------------------------------------------- V2 : évaluation


def test_non_answer_scores_zero_without_llm_scoring():
    body = {"interviewType": "HR", "targetPosition": "Dev", "questionText": "Vos projets ?",
            "expectedPoints": ["Objectif"], "answer": "bon je sais pas, on passe"}
    with make_client(ollama_ok) as client:
        data = client.post("/answers/evaluate", json=body).json()
    assert (data["relevance"], data["accuracy"], data["completeness"], data["clarity"]) == (0, 0, 0, 0)
    assert data["answerQuality"] == "NO_ANSWER"
    assert data["improvedAnswer"]  # un exemple de réponse est tout de même proposé


def test_skipped_question_is_zero_even_if_llm_is_down():
    def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused")

    body = {"interviewType": "TECHNICAL", "targetPosition": "Dev", "questionText": "Q ?", "answer": "",
            "skipped": True}
    with make_client(down) as client:
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 200
    assert response.json()["answerQuality"] == "SKIPPED"


def test_evaluation_returns_details():
    body = {"interviewType": "MIXED", "targetPosition": "Dev", "questionText": "Parlez de votre stage.",
            "answer": REAL_ANSWER, "category": "HR", "focus": "Stage chez ACME", "mode": "VOICE"}
    with make_client(ollama_ok) as client:
        data = client.post("/answers/evaluate", json=body).json()
    assert data["justification"]["relevance"] and data["missingPoints"] and data["improvedAnswer"]


def test_report_has_level_and_assessments():
    body = {"interviewType": "HR", "targetPosition": "Développeur", "globalScore": 6.0,
            "criteriaScores": {"relevance": 6, "accuracy": 6, "completeness": 6, "clarity": 6},
            "items": [{"questionText": "Q", "answer": "Une réponse claire", "scoreGlobal": 6.0, "feedback": "Bien",
                       "category": "HR"}]}
    with make_client(ollama_ok) as client:
        data = client.post("/reports/generate", json=body).json()
    assert data["level"] == "Correct"
    assert data["communicationAssessment"] and data["recommendations"]


# ---------------------------------------------------------------- V2 : voix


def test_transcription_ok_and_suffix_from_content_type():
    fake = FakeTranscriber(result="Je suis motivée")
    with make_client(ollama_ok, fake) as client:
        response = client.post("/speech/transcribe", files={"audio": ("blob", b"abc", "audio/ogg;codecs=opus")})
    assert response.status_code == 200 and response.json()["text"] == "Je suis motivée"
    assert fake.calls == [".ogg"]


def test_unreadable_audio_gives_422_and_engine_failure_503():
    from app.speech import AudioUnreadable, SpeechUnavailable

    with make_client(ollama_ok, FakeTranscriber(error=AudioUnreadable("illisible"))) as client:
        assert client.post("/speech/transcribe", files={"audio": ("a.webm", b"abc", "audio/webm")}).status_code == 422
    with make_client(ollama_ok, FakeTranscriber(error=SpeechUnavailable("panne"))) as client:
        assert client.post("/speech/transcribe", files={"audio": ("a.webm", b"abc", "audio/webm")}).status_code == 503


def test_health_reports_speech_status():
    with make_client(ollama_ok) as client:
        body = client.get("/health").json()
    assert body["speech"]["loaded"] is True
