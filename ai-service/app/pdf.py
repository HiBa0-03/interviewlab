"""Extraction du texte d'un CV PDF.

1. Extraction directe du texte (pypdf) : instantanée et fidèle pour les PDF générés par un traitement de texte.
2. OCR (Tesseract) uniquement si le PDF ne contient pas de texte exploitable (CV scanné ou exporté en image).
   L'OCR est optionnel (requirements-ocr.txt + paquet système tesseract-ocr) : sans lui, un message clair est renvoyé.
"""

import io
import logging
import re
from dataclasses import dataclass

from pypdf import PdfReader
from pypdf.errors import PdfReadError

log = logging.getLogger(__name__)

MAX_PAGES = 10
MIN_TEXT_CHARS = 30  # caractères alphanumériques ; en dessous, le PDF est considéré comme une image


class PdfError(Exception):
    pass


@dataclass
class ExtractedText:
    text: str
    method: str  # TEXT | OCR
    pages: int


def _normalize(text: str) -> str:
    text = text.replace("\u00a0", " ").replace("\u00ad", "")
    # Ligatures fréquentes des polices de CV
    for lig, rep in (("ﬁ", "fi"), ("ﬂ", "fl"), ("ﬀ", "ff"), ("ﬃ", "ffi"), ("ﬄ", "ffl")):
        text = text.replace(lig, rep)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text


def _useful_chars(text: str) -> int:
    return sum(1 for c in text if c.isalnum())


def _ocr(content: bytes, languages: str, max_pages: int) -> str:
    try:
        import pymupdf  # rendu des pages en image
        import pytesseract
    except ImportError as exc:
        raise PdfError(
            "Le PDF ne contient pas de texte lisible (CV scanné en image ?) et la reconnaissance de caractères (OCR) "
            "n'est pas installée. Exportez votre CV en PDF texte depuis votre traitement de texte."
        ) from exc
    try:
        doc = pymupdf.open(stream=content, filetype="pdf")
        texts = []
        for page in list(doc)[:max_pages]:
            pix = page.get_pixmap(dpi=220)
            from PIL import Image

            image = Image.open(io.BytesIO(pix.tobytes("png")))
            texts.append(pytesseract.image_to_string(image, lang=languages))
        return "\n".join(texts)
    except PdfError:
        raise
    except Exception as exc:  # tesseract absent, langue non installée...
        log.exception("OCR impossible")
        raise PdfError("Le PDF est une image et la reconnaissance de caractères (OCR) a échoué. "
                       "Exportez votre CV en PDF texte.") from exc


def extract(content: bytes, max_chars: int, ocr_enabled: bool = True, ocr_languages: str = "fra+eng",
            ocr_max_pages: int = 4) -> ExtractedText:
    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            raise PdfError("Le PDF est protégé par un mot de passe.")
        page_count = len(reader.pages)
        pages = [page.extract_text() or "" for page in reader.pages[:MAX_PAGES]]
    except PdfReadError as exc:
        raise PdfError("Le fichier PDF est illisible ou endommagé.") from exc

    text = _normalize("\n".join(pages))
    method = "TEXT"
    if _useful_chars(text) < MIN_TEXT_CHARS:
        if not ocr_enabled:
            raise PdfError("Le PDF ne contient pas de texte lisible (CV scanné en image ?). Utilisez un PDF texte.")
        log.info("PDF sans texte exploitable : OCR")
        text = _normalize(_ocr(content, ocr_languages, ocr_max_pages))
        method = "OCR"
        if _useful_chars(text) < MIN_TEXT_CHARS:
            raise PdfError("Aucun texte n'a pu être lu dans ce PDF, même par reconnaissance de caractères.")
    return ExtractedText(text=text[:max_chars], method=method, pages=page_count)


def extract_text(content: bytes, max_chars: int) -> str:
    """Compatibilité V1 : texte seul, sans OCR."""
    return extract(content, max_chars, ocr_enabled=False).text
