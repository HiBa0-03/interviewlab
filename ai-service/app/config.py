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

    # Longueur maximale du texte de CV envoyé au modèle
    cv_max_chars: int = 12000

    # Transcription vocale (faster-whisper)
    whisper_model: str = "base"
    whisper_language: str = "fr"


@lru_cache
def get_settings() -> Settings:
    return Settings()
