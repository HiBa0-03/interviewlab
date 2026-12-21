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

    if title in ("CvProfile", "LlmCvSections"):
        return {
            "skills": ["Java", "Spring Boot", "PostgreSQL", "React"],
            "experiences": [{"title": "Stagiaire développeur", "company": "ACME", "period": "2025",
                             "description": "Développement d'une API REST.", "achievements": [],
                             "technologies": ["Java", "Spring Boot"]}],
            "education": [{"degree": "Cycle ingénieur informatique", "institution": "EMSI", "period": "2022-2027",
                           "details": ""}],
            "projects": [{"name": "InterviewLab", "description": "Simulation d'entretiens", "period": "",
                          "achievements": [], "technologies": ["Next.js", "Spring Boot"]}],
            "languages": [],
            "interests": [],
        }
    if title == "LlmQuestions":
        slots = [int(n) for n in re.findall(r"Emplacement (\d+) —", prompt)]
        return {"questions": [
            {"slot": n, "questionText": f"Question de test numéro {n} : décrivez une situation précise de votre parcours.",
             "expectedPoints": ["Contexte", "Actions", "Résultat"]}
            for n in slots
        ]}
    if title == "LlmEvaluation":
        answer = prompt.rsplit('"""', 2)[-2] if prompt.count('"""') >= 2 else ""
        score = 8 if len(answer.strip()) > 40 else 3
        return {"relevance": score, "accuracy": score, "completeness": score - 1, "clarity": score,
                "justification": {"relevance": "ok", "accuracy": "ok", "completeness": "ok", "clarity": "ok"},
                "coveredPoints": ["Contexte"], "missingPoints": ["Résultat"],
                "feedback": "Réponse évaluée par le faux Ollama de test.",
                "improvedAnswer": "Exemple de réponse améliorée.", "advice": "Donnez un exemple chiffré."}
    if title == "LlmCoaching":
        return {"missingPoints": ["Contexte", "Résultat"], "improvedAnswer": "Exemple de réponse.",
                "advice": "Préparez un exemple."}
    if title == "LlmReport":
        return {"summary": "Synthèse produite par le faux Ollama de test.", "strengths": ["Bonne structure (Question 1)"],
                "improvements": ["Donner des exemples chiffrés", "Mieux conclure"],
                "technicalAssessment": "", "behavioralAssessment": "Comportement adapté.",
                "communicationAssessment": "Communication claire.", "recommendations": ["Préparer des exemples"]}
    return {}


app = FastAPI(title="Faux Ollama (tests)")


@app.get("/api/tags")
async def tags():
    return {"models": [{"name": "qwen2.5:3b"}]}


@app.post("/api/chat")
async def chat(request: Request):
    payload = await request.json()
    return {"message": {"role": "assistant", "content": json.dumps(fake_content(payload), ensure_ascii=False)}}
