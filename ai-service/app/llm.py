"""Client Ollama : envoie un prompt et exige une réponse JSON conforme à un schéma Pydantic.

Ollama (>= 0.5) accepte un schéma JSON dans le champ "format" : le modèle est contraint de produire
un JSON de cette forme. La réponse est ensuite validée par Pydantic ; en cas d'échec on réessaie.
"""

import json
import logging
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from .config import Settings

log = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


def inline_schema(schema: dict) -> dict:
    """Remplace les références "$ref" par leur définition : certains moteurs (dont d'anciennes versions
    d'Ollama) gèrent mal "$defs". Les modèles de ce service n'ont pas de références circulaires."""
    defs = schema.get("$defs", {})

    def resolve(node):
        if isinstance(node, dict):
            if "$ref" in node:
                return resolve(defs[node["$ref"].split("/")[-1]])
            return {k: resolve(v) for k, v in node.items() if k != "$defs"}
        if isinstance(node, list):
            return [resolve(v) for v in node]
        return node

    return resolve(schema)


class LlmError(Exception):
    """Erreur affichable (message en français). status_code : code HTTP renvoyé au backend."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class OllamaClient:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = settings
        self._client = httpx.AsyncClient(
            base_url=settings.ollama_base_url,
            timeout=httpx.Timeout(settings.ollama_timeout_seconds, connect=10.0),
            transport=transport,
        )

    async def close(self) -> None:
        await self._client.aclose()

    async def health(self) -> dict:
        """État d'Ollama et présence du modèle configuré."""
        try:
            response = await self._client.get("/api/tags", timeout=5.0)
            response.raise_for_status()
            names = [m.get("name", "") for m in response.json().get("models", [])]
            wanted = self.settings.ollama_model
            available = any(n == wanted or n == f"{wanted}:latest" or n.split(":")[0] == wanted for n in names)
            return {"reachable": True, "model": wanted, "modelAvailable": available}
        except (httpx.HTTPError, ValueError):
            return {"reachable": False, "model": self.settings.ollama_model, "modelAvailable": False}

    async def generate(self, system: str, prompt: str, schema: type[T], temperature: float | None = None) -> T:
        payload = {
            "model": self.settings.ollama_model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
            "stream": False,
            "format": inline_schema(schema.model_json_schema(by_alias=True)),
            "keep_alive": self.settings.ollama_keep_alive,
            "options": {
                "temperature": self.settings.ollama_temperature if temperature is None else temperature,
            },
        }

        last_error = "réponse invalide"
        for attempt in range(1, self.settings.llm_max_attempts + 1):
            content = await self._chat(payload)
            try:
                return schema.model_validate(json.loads(content))
            except (json.JSONDecodeError, ValidationError) as exc:
                last_error = str(exc)[:300]
                log.warning("Réponse JSON invalide d'Ollama (tentative %d) : %s", attempt, last_error)

        raise LlmError("Le modèle d'IA a renvoyé une réponse inexploitable. Réessayez.", 502)

    async def _chat(self, payload: dict) -> str:
        try:
            response = await self._client.post("/api/chat", json=payload)
        except httpx.TimeoutException as exc:
            raise LlmError("Le modèle d'IA met trop de temps à répondre. Réessayez.", 504) from exc
        except httpx.HTTPError as exc:
            raise LlmError(
                f"Ollama est injoignable ({self.settings.ollama_base_url}). Vérifiez qu'il est démarré.", 503
            ) from exc

        if response.status_code == 404:
            model = self.settings.ollama_model
            raise LlmError(f"Le modèle « {model} » n'est pas installé dans Ollama (commande : ollama pull {model}).", 503)
        if response.status_code >= 400:
            log.error("Erreur Ollama %s : %s", response.status_code, response.text[:500])
            raise LlmError("Ollama a renvoyé une erreur. Réessayez.", 502)

        try:
            return response.json()["message"]["content"]
        except (ValueError, KeyError, TypeError) as exc:
            raise LlmError("Réponse d'Ollama illisible.", 502) from exc
