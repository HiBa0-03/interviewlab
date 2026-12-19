"""Extraction du texte d'un CV PDF."""

import io
import re

from pypdf import PdfReader
from pypdf.errors import PdfReadError


class PdfError(Exception):
    pass


def extract_text(content: bytes, max_chars: int) -> str:
    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            raise PdfError("Le PDF est protégé par un mot de passe.")
        pages = [page.extract_text() or "" for page in reader.pages[:10]]
    except PdfReadError as exc:
        raise PdfError("Le fichier PDF est illisible ou endommagé.") from exc

    text = "\n".join(pages)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) < 30:
        raise PdfError("Le PDF ne contient pas de texte lisible (CV scanné en image ?). Utilisez un PDF texte.")
    return text[:max_chars]
