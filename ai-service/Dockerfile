FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/models

WORKDIR /app

COPY requirements.txt requirements-speech.txt requirements-ocr.txt ./
RUN pip install -r requirements.txt

# Transcription vocale (Whisper). Mettre INSTALL_SPEECH=false pour une image plus légère.
ARG INSTALL_SPEECH=true
RUN if [ "$INSTALL_SPEECH" = "true" ]; then pip install -r requirements-speech.txt; fi

# OCR des CV scannés (Tesseract, français + anglais). Utilisé seulement si le PDF ne contient pas de texte.
ARG INSTALL_OCR=true
RUN if [ "$INSTALL_OCR" = "true" ]; then \
        apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-fra tesseract-ocr-eng \
        && rm -rf /var/lib/apt/lists/* && pip install -r requirements-ocr.txt; \
    fi

COPY app ./app

RUN useradd --create-home appuser && mkdir -p /models && chown appuser /models
USER appuser

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
