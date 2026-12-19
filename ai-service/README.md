# InterviewLab – Service IA (FastAPI + Ollama)

Service appelé uniquement par le backend Spring Boot. Il utilise un LLM local (Ollama) pour :

| Endpoint | Rôle |
|---|---|
| `POST /cv/analyze` (PDF) | Extrait le texte du CV (pypdf) puis le profil structuré : compétences, expériences, formations, projets |
| `POST /questions/generate` | Génère les questions selon le profil, le type d'entretien (TECHNICAL, HR, MIXED) et le poste |
| `POST /answers/evaluate` | Note une réponse sur 4 critères (pertinence, exactitude, complétude, clarté, de 0 à 10) + commentaire |
| `POST /reports/generate` | Rédige points forts, axes d'amélioration et synthèse (les notes sont calculées par le backend) |
| `POST /speech/transcribe` | Transcrit une réponse orale (faster-whisper, option) |
| `GET /health` | État d'Ollama et présence du modèle |

Documentation interactive : http://localhost:8000/docs

Les réponses du LLM sont contraintes par un schéma JSON (champ `format` d'Ollama) puis validées par Pydantic ;
en cas de JSON invalide, l'appel est retenté (3 fois par défaut).

## Lancement local (Windows, sans Docker)
```
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-speech.txt   (optionnel : réponse à la voix)
ollama pull qwen2.5:3b
uvicorn app.main:app --port 8000
```

## Variables
`OLLAMA_BASE_URL` (défaut `http://localhost:11434`), `OLLAMA_MODEL` (défaut `qwen2.5:3b`),
`OLLAMA_TIMEOUT_SECONDS` (300), `WHISPER_MODEL` (`base`).

## Tests
```
pip install -r requirements-dev.txt
python -m pytest
```
Les tests utilisent un faux Ollama (`tests/fake_ollama.py`) : ils vérifient la chaîne technique, pas la qualité des réponses du modèle.
