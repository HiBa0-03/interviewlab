FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/models

WORKDIR /app

COPY requirements.txt requirements-speech.txt ./
RUN pip install -r requirements.txt

# Transcription vocale (Whisper). Mettre INSTALL_SPEECH=false pour une image plus légère.
ARG INSTALL_SPEECH=true
RUN if [ "$INSTALL_SPEECH" = "true" ]; then pip install -r requirements-speech.txt; fi

COPY app ./app

RUN useradd --create-home appuser && mkdir -p /models && chown appuser /models
USER appuser

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
