"""Point d'entree securise : exige la cle API sur toutes les routes du service IA."""

import os
import secrets

from fastapi import Request
from fastapi.responses import JSONResponse

from .main import app

API_KEY = os.environ.get("AI_SERVICE_API_KEY", "")

# Sans cle suffisamment longue, le service refuse de demarrer.
if len(API_KEY) < 32:
    raise RuntimeError("AI_SERVICE_API_KEY absente ou trop courte (32 caracteres minimum).")


@app.middleware("http")
async def verifier_cle_api(request: Request, call_next):
    cle_recue = request.headers.get("X-API-Key", "")
    if not secrets.compare_digest(cle_recue.encode("utf-8"), API_KEY.encode("utf-8")):
        return JSONResponse(status_code=401, content={"detail": "Cle API absente ou invalide."})
    return await call_next(request)