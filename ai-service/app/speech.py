"""Transcription vocale avec faster-whisper (option du cahier des charges : répondre à la voix).

Le paquet est optionnel (requirements-speech.txt). Le modèle est préchargé en arrière-plan au démarrage
du service (sinon au premier appel) puis gardé en mémoire.

Deux étapes distinctes, pour donner un message d'erreur juste :
1. décodage de l'audio du navigateur (webm/opus, ogg, mp4/aac, wav...) en signal 16 kHz -> AudioUnreadable (422) ;
2. reconnaissance de la parole par Whisper -> SpeechUnavailable (503) si le moteur lui-même est en panne ;
3. filtre de fiabilité : Whisper peut écrire des phrases jamais prononcées quand la voix est noyée dans le bruit
   (« hallucinations »). Chaque segment est contrôlé (confiance, probabilité d'absence de parole, répétitions,
   phrases parasites connues) ; si trop de parole est douteuse -> AudioUnreadable (422) avec un conseil, plutôt
   qu'un texte inventé présenté comme la réponse du candidat.
"""

import logging
import os
import re
import tempfile
import threading
import time

from dataclasses import dataclass

from .config import Settings

log = logging.getLogger(__name__)

SAMPLE_RATE = 16000
MIN_AUDIO_SECONDS = 0.4


class SpeechUnavailable(Exception):
    """Le moteur de transcription est indisponible (non installé, modèle non chargé, panne interne)."""


class AudioUnreadable(Exception):
    """L'enregistrement reçu ne peut pas être décodé (format non pris en charge, fichier vide ou tronqué)."""


UNCLEAR_AUDIO_MESSAGE = (
    "Le son n'est pas assez clair pour une transcription fiable (bruit autour de vous ou voix trop faible). "
    "Rapprochez-vous du micro, réduisez le bruit et réessayez, ou répondez par écrit."
)

# Phrases que Whisper produit sur du bruit ou du silence (issues des sous-titres de ses données d'entraînement).
_PARASITE_RE = re.compile(
    r"sous-titr|amara\.org|merci d'avoir regard|abonnez-vous|n'oubliez pas de vous abonner|"
    r"radio-canada|soustitreur|www\.|\.com\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class SegmentInfo:
    """Ce que le filtre lit d'un segment Whisper (découplé de faster-whisper pour être testable)."""

    text: str
    start: float
    end: float
    avg_logprob: float
    no_speech_prob: float
    compression_ratio: float
    temperature: float


@dataclass(frozen=True)
class FilterLimits:
    min_avg_logprob: float = -1.0
    max_compression_ratio: float = 2.0
    max_no_speech_prob: float = 0.6
    suspect_avg_logprob: float = -0.7
    suspect_no_speech_prob: float = 0.15
    suspect_compression_ratio: float = 1.5
    max_temperature: float = 0.4
    max_rejected_ratio: float = 0.34

    @classmethod
    def from_settings(cls, settings: Settings) -> "FilterLimits":
        return cls(
            min_avg_logprob=settings.whisper_min_avg_logprob,
            max_compression_ratio=settings.whisper_max_compression_ratio,
            max_no_speech_prob=settings.whisper_max_no_speech_prob,
            suspect_avg_logprob=settings.whisper_suspect_avg_logprob,
            suspect_no_speech_prob=settings.whisper_suspect_no_speech_prob,
            suspect_compression_ratio=settings.whisper_suspect_compression_ratio,
            max_temperature=max(settings.whisper_temperatures),
            max_rejected_ratio=settings.whisper_max_rejected_ratio,
        )


def _words(text: str) -> list[str]:
    return re.findall(r"[\w']+", text.lower())


def has_repetition_loop(text: str, min_repeats: int = 3) -> bool:
    """Boucle typique d'une hallucination : la même suite de 2 à 6 mots répétée au moins 3 fois d'affilée."""
    words = _words(text)
    for size in range(2, 7):
        for i in range(0, len(words) - size * min_repeats + 1):
            chunk = words[i:i + size]
            if all(words[i + k * size:i + (k + 1) * size] == chunk for k in range(1, min_repeats)):
                return True
    return False


def rejection_reason(segment: SegmentInfo, limits: FilterLimits) -> str | None:
    """Raison pour laquelle le segment n'est pas fiable, ou None s'il peut être gardé."""
    if not segment.text.strip():
        return None
    if _PARASITE_RE.search(segment.text):
        return "phrase parasite"
    if segment.temperature >= limits.max_temperature and segment.temperature > 0:
        return "repli de température"
    if segment.avg_logprob < limits.min_avg_logprob:
        return "confiance faible"
    if segment.no_speech_prob > limits.max_no_speech_prob:
        return "absence de parole probable"
    if segment.avg_logprob < limits.suspect_avg_logprob and (
        segment.no_speech_prob >= limits.suspect_no_speech_prob
        or segment.compression_ratio >= limits.suspect_compression_ratio
    ):
        return "parole douteuse"
    if segment.compression_ratio > limits.max_compression_ratio or has_repetition_loop(segment.text):
        return "répétitions"
    return None


def reliable_text(segments: list[SegmentInfo], limits: FilterLimits) -> tuple[str, dict]:
    """Assemble le texte des segments fiables.

    Lève AudioUnreadable si une part trop importante de la parole n'est pas fiable : mieux vaut demander de
    réenregistrer que d'afficher (et faire évaluer) des phrases que le candidat n'a pas dites.
    """
    kept: list[str] = []
    reasons: dict[str, int] = {}
    total = rejected = 0.0
    for segment in segments:
        text = segment.text.strip()
        if not text:
            continue
        duration = max(segment.end - segment.start, 0.01)
        total += duration
        reason = rejection_reason(segment, limits)
        if reason:
            rejected += duration
            reasons[reason] = reasons.get(reason, 0) + 1
        elif not kept or kept[-1] != text:  # segment répété à l'identique : gardé une fois
            kept.append(text)
    stats = {"segments": len(segments), "rejected_seconds": round(rejected, 1), "speech_seconds": round(total, 1), "reasons": reasons}
    if total > 0 and (not kept or rejected / total > limits.max_rejected_ratio):
        raise AudioUnreadable(UNCLEAR_AUDIO_MESSAGE)
    if has_repetition_loop(" ".join(kept)):  # boucle répartie sur plusieurs segments
        raise AudioUnreadable(UNCLEAR_AUDIO_MESSAGE)
    return " ".join(kept).strip(), stats


class Transcriber:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._model = None
        self._lock = threading.Lock()
        self._load_error: str | None = None
        self._loading = False

    # ------------------------------------------------------------------ chargement

    def _load(self):
        with self._lock:
            if self._model is None:
                self._loading = True
                try:
                    try:
                        from faster_whisper import WhisperModel
                    except ImportError as exc:
                        self._load_error = "La transcription vocale n'est pas installée sur le Service IA."
                        raise SpeechUnavailable(self._load_error) from exc
                    try:
                        started = time.monotonic()
                        log.info("Chargement du modèle Whisper « %s »...", self.settings.whisper_model)
                        self._model = WhisperModel(self.settings.whisper_model, device="cpu", compute_type="int8")
                        self._load_error = None
                        log.info("Modèle Whisper prêt en %.1f s", time.monotonic() - started)
                    except Exception as exc:  # téléchargement impossible, modèle inconnu...
                        log.exception("Chargement de Whisper impossible")
                        self._load_error = "Le modèle de transcription vocale n'a pas pu être chargé."
                        raise SpeechUnavailable(self._load_error) from exc
                finally:
                    self._loading = False
        return self._model

    def preload_in_background(self) -> None:
        """Charge Whisper sans bloquer le démarrage : le premier enregistrement n'attend plus le téléchargement."""

        def run():
            try:
                self._load()
            except SpeechUnavailable:
                pass  # déjà journalisé ; l'erreur sera renvoyée au premier appel

        threading.Thread(target=run, name="whisper-preload", daemon=True).start()

    def status(self) -> dict:
        return {
            "model": self.settings.whisper_model,
            "loaded": self._model is not None,
            "loading": self._loading,
            "error": self._load_error,
        }

    # ------------------------------------------------------------------ transcription

    @staticmethod
    def _decode(path: str):
        try:
            from faster_whisper.audio import decode_audio
        except ImportError as exc:
            raise SpeechUnavailable("La transcription vocale n'est pas installée sur le Service IA.") from exc
        try:
            return decode_audio(path, sampling_rate=SAMPLE_RATE)
        except TypeError as exc:
            # Incompatibilité de versions entre faster-whisper et PyAV (cause de la panne de la V1).
            log.exception("Décodage audio impossible : incompatibilité de bibliothèques")
            raise SpeechUnavailable("Le moteur de décodage audio du Service IA est mal configuré.") from exc
        except Exception as exc:  # av.error.InvalidDataError, fichier tronqué, codec inconnu...
            log.warning("Audio illisible : %s", exc)
            raise AudioUnreadable(
                "L'enregistrement audio est illisible ou dans un format non pris en charge. Réessayez l'enregistrement."
            ) from exc

    def transcribe(self, audio: bytes, suffix: str = ".webm") -> str:
        model = self._load()
        fd, path = tempfile.mkstemp(suffix=suffix)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(audio)
            signal = self._decode(path)
            if len(signal) < SAMPLE_RATE * MIN_AUDIO_SECONDS:
                raise AudioUnreadable("L'enregistrement est trop court. Parlez au moins quelques secondes.")
            started = time.monotonic()
            settings = self.settings
            segments, _info = model.transcribe(
                signal,
                language=settings.whisper_language,
                beam_size=settings.whisper_beam_size,
                temperature=settings.whisper_temperatures,
                # Chaque segment est reconnu sans s'appuyer sur le texte précédent : une erreur ne se propage
                # pas en phrases inventées sur le reste de l'enregistrement.
                condition_on_previous_text=False,
                vad_filter=True,
                vad_parameters={
                    "min_silence_duration_ms": settings.whisper_vad_min_silence_ms,
                    "speech_pad_ms": settings.whisper_vad_speech_pad_ms,
                },
            )
            infos = [
                SegmentInfo(s.text, s.start, s.end, s.avg_logprob, s.no_speech_prob, s.compression_ratio, s.temperature)
                for s in segments
            ]
            try:
                text, stats = reliable_text(infos, FilterLimits.from_settings(settings))
            except AudioUnreadable:
                log.info("Transcription refusée (parole non fiable) : %s", _stats_for_log(infos))
                raise
            # Pas de texte dans les journaux (confidentialité) : uniquement des indicateurs de qualité.
            log.info(
                "Transcription de %.1f s d'audio en %.1f s (%s)",
                len(signal) / SAMPLE_RATE, time.monotonic() - started, stats,
            )
            return text
        except (SpeechUnavailable, AudioUnreadable):
            raise
        except Exception as exc:
            log.exception("Transcription impossible")
            raise SpeechUnavailable("L'enregistrement audio n'a pas pu être transcrit.") from exc
        finally:
            try:
                os.remove(path)
            except OSError:
                pass


def _stats_for_log(segments: list[SegmentInfo]) -> dict:
    return {
        "segments": len(segments),
        "min_logprob": round(min((s.avg_logprob for s in segments), default=0.0), 2),
        "max_no_speech": round(max((s.no_speech_prob for s in segments), default=0.0), 2),
        "max_compression": round(max((s.compression_ratio for s in segments), default=0.0), 2),
        "max_temperature": max((s.temperature for s in segments), default=0.0),
    }
