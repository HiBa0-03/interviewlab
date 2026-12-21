"""Configuration du Service IA (variables d'environnement)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Ollama : LLM local
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:3b"
    ollama_timeout_seconds: float = 300.0
    ollama_temperature: float = 0.3
    # Nombre de tentatives si le modèle renvoie un JSON invalide
    llm_max_attempts: int = 3
    # Durée pendant laquelle Ollama garde le modèle en mémoire entre deux appels (évite de le recharger)
    ollama_keep_alive: str = "30m"

    # Longueur maximale du texte de CV envoyé au modèle
    cv_max_chars: int = 12000
    # OCR (Tesseract) uniquement si le PDF ne contient pas de texte exploitable (CV scanné)
    ocr_enabled: bool = True
    ocr_languages: str = "fra+eng"
    ocr_max_pages: int = 4

    # Transcription vocale (faster-whisper)
    # « small » : bien plus fiable en français que « base » (vocabulaire technique, voix moins nette), ~3 s
    # pour 12 s de parole sur CPU. « base » invente des phrases dès que la voix est noyée dans le bruit.
    whisper_model: str = "small"
    whisper_language: str = "fr"
    # 5 = recherche en faisceau (plus précise) ; 1 = décodage glouton (plus rapide, moins fiable)
    whisper_beam_size: int = 5
    # Repli de température limité : au-delà de 0,4 Whisper échantillonne presque au hasard (texte inventé et
    # différent à chaque essai). Le segment est alors rejeté par le filtre de fiabilité.
    whisper_temperatures: list[float] = [0.0, 0.2, 0.4]
    # Silences retirés avant la reconnaissance (détection de parole Silero) : pauses de plus de 500 ms
    whisper_vad_min_silence_ms: int = 500
    whisper_vad_speech_pad_ms: int = 300
    # Filtre de fiabilité (seuils calibrés sur des enregistrements contrôlés, voir app/speech.py)
    whisper_min_avg_logprob: float = -1.0
    whisper_max_compression_ratio: float = 2.0
    whisper_max_no_speech_prob: float = 0.6
    # Confiance moyenne + signe de bruit (« peut-être pas de parole » ou texte qui se répète) : signature d'une
    # phrase inventée sur une voix noyée dans le bruit. Une voix nette mais avec un accent garde ces signes à ~0.
    whisper_suspect_avg_logprob: float = -0.7
    whisper_suspect_no_speech_prob: float = 0.15
    whisper_suspect_compression_ratio: float = 1.5
    # Si plus d'un tiers de la parole est jugé non fiable, toute la transcription est refusée (à réenregistrer)
    whisper_max_rejected_ratio: float = 0.34
    # Précharger Whisper au démarrage pour que le premier enregistrement ne déclenche pas le téléchargement
    whisper_preload: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
