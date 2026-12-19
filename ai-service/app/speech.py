"""Transcription vocale avec faster-whisper (option du cahier des charges : répondre à la voix).

Le paquet est optionnel (requirements-speech.txt). Le modèle est chargé au premier appel puis gardé en mémoire.
"""

import logging
import os
import tempfile
import threading

from .config import Settings

log = logging.getLogger(__name__)


class SpeechUnavailable(Exception):
    pass


class Transcriber:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._model = None
        self._lock = threading.Lock()

    def _load(self):
        with self._lock:
            if self._model is None:
                try:
                    from faster_whisper import WhisperModel
                except ImportError as exc:
                    raise SpeechUnavailable("La transcription vocale n'est pas installée sur le Service IA.") from exc
                try:
                    log.info("Chargement du modèle Whisper « %s »...", self.settings.whisper_model)
                    self._model = WhisperModel(self.settings.whisper_model, device="cpu", compute_type="int8")
                except Exception as exc:  # téléchargement impossible, modèle inconnu...
                    log.exception("Chargement de Whisper impossible")
                    raise SpeechUnavailable("Le modèle de transcription vocale n'a pas pu être chargé.") from exc
        return self._model

    def transcribe(self, audio: bytes, suffix: str = ".webm") -> str:
        model = self._load()
        fd, path = tempfile.mkstemp(suffix=suffix)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(audio)
            segments, _info = model.transcribe(path, language=self.settings.whisper_language, vad_filter=True)
            return " ".join(segment.text.strip() for segment in segments).strip()
        except SpeechUnavailable:
            raise
        except Exception as exc:
            log.exception("Transcription impossible")
            raise SpeechUnavailable("L'enregistrement audio n'a pas pu être transcrit.") from exc
        finally:
            try:
                os.remove(path)
            except OSError:
                pass
