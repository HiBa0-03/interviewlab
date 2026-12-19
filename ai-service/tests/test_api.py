import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import OllamaClient
from app.main import app
from tests.fake_ollama import fake_content
from tests.pdf_factory import make_pdf


def make_client(handler) -> TestClient:
    settings = Settings(ollama_base_url="http://ollama.test", llm_max_attempts=2)
    app.state.llm = OllamaClient(settings, transport=httpx.MockTransport(handler))
    return TestClient(app)


def ollama_ok(request: httpx.Request) -> httpx.Response:
    if request.url.path == "/api/tags":
        return httpx.Response(200, json={"models": [{"name": "qwen2.5:3b"}]})
    payload = json.loads(request.content)
    return httpx.Response(200, json={"message": {"content": json.dumps(fake_content(payload))}})


@pytest.fixture(autouse=True)
def cleanup():
    yield
    for attr in ("llm",):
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

    body = {"interviewType": "HR", "targetPosition": "Dev", "questionText": "Q ?", "answer": "R"}
    with make_client(bad) as client:
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 502
    assert calls["n"] == 2


def test_missing_model_gives_clear_503():
    with make_client(lambda r: httpx.Response(404, json={"error": "model not found"})) as client:
        body = {"interviewType": "HR", "targetPosition": "Dev", "questionText": "Q ?", "answer": "R"}
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 503
    assert "ollama pull" in response.json()["detail"]


def test_ollama_unreachable_gives_503():
    def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused")

    with make_client(down) as client:
        body = {"interviewType": "HR", "targetPosition": "Dev", "questionText": "Q ?", "answer": "R"}
        response = client.post("/answers/evaluate", json=body)
    assert response.status_code == 503


def test_inline_schema_removes_refs():
    from app.llm import inline_schema
    from app.schemas import CvProfile

    flat = inline_schema(CvProfile.model_json_schema(by_alias=True))
    text = json.dumps(flat)
    assert "$ref" not in text and "$defs" not in text
    assert flat["properties"]["experiences"]["items"]["properties"]["company"]["type"] == "string"
    assert flat["title"] == "CvProfile"
