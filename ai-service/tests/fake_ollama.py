"""Faux serveur Ollama POUR LES TESTS UNIQUEMENT.

Il imite l'API HTTP d'Ollama (/api/tags, /api/chat) et renvoie des réponses JSON conformes au schéma demandé,
ce qui permet de tester toute la chaîne (backend -> Service IA -> "Ollama") sans télécharger de modèle.
Ne jamais l'utiliser en production : les contenus sont fixes et ne reflètent aucune vraie analyse.

Lancement autonome (tests de bout en bout) :
    uvicorn tests.fake_ollama:app --port 11434
"""

import json
import re

from fastapi import FastAPI, Request


def fake_content(payload: dict) -> dict:
    title = (payload.get("format") or {}).get("title", "")
    prompt = payload["messages"][-1]["content"]

    if title == "CvProfile":
        return {
            "skills": ["Java", "Spring Boot", "PostgreSQL", "React"],
            "experiences": [{"title": "Stagiaire développeur", "company": "ACME", "period": "2025",
                             "description": "Développement d'une API REST."}],
            "education": [{"degree": "Cycle ingénieur informatique", "institution": "EMSI", "period": "2022-2027"}],
            "projects": [{"name": "InterviewLab", "description": "Simulation d'entretiens",
                          "technologies": ["Next.js", "Spring Boot"]}],
        }
    if title == "GenerateQuestionsResponse":
        match = re.search(r"exactement (\d+) questions", prompt)
        count = int(match.group(1)) if match else 3
        return {"questions": [
            {"questionText": f"Question de test numéro {i} : présentez votre expérience avec Spring Boot.",
             "expectedPoints": ["Contexte", "Technologies", "Résultats"]}
            for i in range(1, count + 1)
        ]}
    if title == "EvaluateAnswerResponse":
        answer = prompt.rsplit('"""', 2)[-2] if prompt.count('"""') >= 2 else ""
        score = 8 if len(answer.strip()) > 40 else 3
        return {"relevance": score, "accuracy": score, "completeness": score - 1, "clarity": score,
                "feedback": "Réponse évaluée par le faux Ollama de test."}
    if title == "GenerateReportResponse":
        return {"strengths": ["Bonne structure"], "improvements": ["Donner des exemples chiffrés"],
                "summary": "Synthèse produite par le faux Ollama de test."}
    return {}


app = FastAPI(title="Faux Ollama (tests)")


@app.get("/api/tags")
async def tags():
    return {"models": [{"name": "qwen2.5:3b"}]}


@app.post("/api/chat")
async def chat(request: Request):
    payload = await request.json()
    return {"message": {"role": "assistant", "content": json.dumps(fake_content(payload), ensure_ascii=False)}}
