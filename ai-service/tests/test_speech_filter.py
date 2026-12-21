"""Filtre de fiabilité de la transcription.

Les indicateurs (confiance, absence de parole, compression, température) reprennent des valeurs réellement
mesurées avec faster-whisper sur des enregistrements contrôlés (phrase nette, voix noyée dans le bruit).
"""

import pytest

from app.config import Settings
from app.speech import AudioUnreadable, FilterLimits, SegmentInfo, has_repetition_loop, rejection_reason, reliable_text

LIMITS = FilterLimits.from_settings(Settings())


def seg(text, start=0.0, end=5.0, logprob=-0.3, no_speech=0.01, compression=1.17, temperature=0.0):
    return SegmentInfo(text, start, end, logprob, no_speech, compression, temperature)


def test_clean_speech_is_kept_word_for_word():
    segments = [
        seg("Pendant mon stage chez Acme Logistique, j'ai développé une API REST avec Spring Boot.", 0, 6),
        seg("J'ai sécurisé les endpoints avec Spring Security et des jetons JWT.", 6, 11.4),
    ]
    text, stats = reliable_text(segments, LIMITS)
    assert text == ("Pendant mon stage chez Acme Logistique, j'ai développé une API REST avec Spring Boot. "
                    "J'ai sécurisé les endpoints avec Spring Security et des jetons JWT.")
    assert stats["rejected_seconds"] == 0


def test_slightly_degraded_real_speech_is_kept_for_the_candidate_to_correct():
    # Voix un peu faible dans le bruit : quelques mots déformés, mais c'est bien ce qui a été dit.
    segment = seg("Pendant mon sages chez Atme Logistique, j'ai développé une attireuse avec Spring Boot.",
                  logprob=-0.63, no_speech=0.04, compression=1.20)
    assert rejection_reason(segment, LIMITS) is None
    # Voix nette mais confiance moyenne (accent, débit rapide) : aucun signe de bruit -> gardée.
    assert rejection_reason(seg("Bah en fait j'ai bossé sur le back.", logprob=-0.82, no_speech=0.02, compression=1.15), LIMITS) is None


def test_speech_too_degraded_to_be_faithful_is_rejected():
    # Mots inventés à partir d'une voix très faible : plus fidèle, mieux vaut réenregistrer.
    segment = seg("Pendant mon sas, chez Asmélogici, j'ai développé une apérasse.", logprob=-0.75, no_speech=0.28, compression=1.25)
    assert rejection_reason(segment, LIMITS) == "parole douteuse"


@pytest.mark.parametrize(
    ("segment", "reason"),
    [
        # Voix noyée dans le bruit : phrases inventées (mesures réelles, modèles base et small)
        (seg("En même temps, si vous êtes né de l'étude, vous pouvez le faire.", logprob=-0.87, no_speech=0.46, compression=1.79), "parole douteuse"),
        (seg("Pendant mon plage, je vais s'merder d'ici et de développer une appuyée haute.", logprob=-0.82, no_speech=0.24, compression=1.61), "parole douteuse"),
        (seg("On va nous faire se dire que j'ai besoin de ce qui est de la ville.", logprob=-1.10, no_speech=0.36, temperature=0.4), "repli de température"),
        (seg("Grand domaine de tuets ou direct, tu dors l'extérieur,", logprob=-2.06, no_speech=0.36, temperature=0.2), "confiance faible"),
        (seg("Il y a beaucoup de plus de plus de plus de plus", logprob=-0.11, no_speech=0.76, compression=23.4), "absence de parole probable"),
        (seg("et de vous dire, et de vous dire, et de vous dire", logprob=-0.6, no_speech=0.2, compression=2.2), "répétitions"),
        (seg("Sous-titres réalisés par la communauté d'Amara.org", logprob=-0.5, no_speech=0.72, compression=0.87), "phrase parasite"),
    ],
)
def test_hallucination_signatures_are_rejected(segment, reason):
    assert rejection_reason(segment, LIMITS) == reason


def test_mostly_unreliable_recording_is_refused_with_advice():
    segments = [
        seg("On va m'entraîner, s'il vous plait.", 0, 6, logprob=-0.84, no_speech=0.47),
        seg("Et de vous le dire.", 6, 11, logprob=-0.84, no_speech=0.47),
    ]
    with pytest.raises(AudioUnreadable, match="pas assez clair"):
        reliable_text(segments, LIMITS)


def test_a_short_doubtful_tail_is_dropped_without_losing_the_answer():
    segments = [
        seg("J'ai développé une API REST avec Spring Boot.", 0, 8),
        seg("Merci d'avoir regardé cette vidéo !", 8, 10, no_speech=0.7),
    ]
    text, stats = reliable_text(segments, LIMITS)
    assert text == "J'ai développé une API REST avec Spring Boot."
    assert stats["reasons"] == {"phrase parasite": 1}


def test_identical_consecutive_segments_are_kept_once():
    text, _ = reliable_text([seg("Je suis motivée.", 0, 2), seg("Je suis motivée.", 2, 4), seg("Merci.", 4, 5)], LIMITS)
    assert text == "Je suis motivée. Merci."


def test_no_speech_at_all_gives_empty_text():
    assert reliable_text([], LIMITS)[0] == ""


def test_repetition_loop_detection_ignores_normal_sentences():
    assert has_repetition_loop("Je suis dédiée de la fille. Je suis dédiée de la fille. Je suis dédiée de la fille.")
    assert not has_repetition_loop("J'ai travaillé en équipe, très très motivée, sur une API REST puis une API GraphQL.")
    assert not has_repetition_loop("Oui, oui. Le projet a duré six mois, et le projet suivant aussi.")
