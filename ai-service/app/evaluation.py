"""Règles déterministes autour de l'évaluation et du rapport.

Le LLM local (3B) est utile pour analyser une réponse et rédiger, mais il peut :
- noter une réponse RH contre des critères techniques ;
- rédiger une synthèse flatteuse alors que la note globale est de 1/10 ;
- inventer des compétences (« Agile », « DevOps ») jamais évoquées par le candidat.

Ce module encadre ses sorties : les cas sans réponse sont notés sans LLM, les notes sont rendues cohérentes
entre elles, et le rapport est vérifié (ton cohérent avec la note, pas de technologie absente des réponses,
pas de première personne). En cas d'incohérence persistante, une synthèse factuelle est construite à partir
des résultats réels.
"""

from __future__ import annotations

import re

from .cv_parser import strip_accents
from .schemas import (
    CriteriaJustification,
    EvaluateAnswerResponse,
    GenerateReportRequest,
    LlmCoaching,
    LlmEvaluation,
    LlmReport,
)

# ---------------------------------------------------------------- réponses vides ou « je ne sais pas »

FILLERS = r"(?:bon|bah|ben|euh+|heu+|alors|donc|hmm+|mmm+|ok|oui|non|franchement|honnetement|desole|desolee|pardon)"
NON_ANSWER_RE = re.compile(
    r"\b(?:je\s+(?:ne\s+)?sais\s+pas|j'?\s*sais\s+pas|sais\s+pas|aucune\s+idee|pas\s+d'?\s*idee|je\s+ne\s+vois\s+pas|"
    r"je\s+ne\s+connais\s+pas|on\s+passe|je\s+passe|passons|pas\s+de\s+reponse|je\s+n'?ai\s+pas\s+de\s+reponse|"
    r"i\s+don'?t\s+know|no\s+idea|idk|rien\s+a\s+dire|je\s+prefere\s+passer|question\s+suivante)\b"
)


def classify_answer(answer: str, skipped: bool) -> str:
    if skipped:
        return "SKIPPED"
    text = strip_accents(answer or "").lower().replace("’", "'")
    words = re.findall(r"[a-z0-9']+", text)
    if sum(len(w) for w in words) < 3:
        return "NO_ANSWER"
    meaningful = [w for w in words if not re.fullmatch(FILLERS, w)]
    if len(meaningful) <= 10 and NON_ANSWER_RE.search(text):
        return "NO_ANSWER"
    return "ANSWERED"


def no_answer_response(quality: str, coaching: LlmCoaching | None) -> EvaluateAnswerResponse:
    if quality == "SKIPPED":
        feedback = ("Vous avez choisi de passer cette question : elle est notée 0 sur chaque critère. "
                    "L'exemple ci-dessous montre les éléments qu'un recruteur attendait.")
        why = "Question passée : aucune réponse à évaluer."
    else:
        feedback = ("Votre réponse indique que vous ne saviez pas répondre : elle ne peut pas être évaluée et reçoit 0. "
                    "En entretien, mieux vaut proposer une piste de réflexion ou un exemple proche de votre expérience "
                    "que de rester sans réponse.")
        why = "Aucun contenu exploitable dans la réponse."
    return EvaluateAnswerResponse(
        relevance=0, accuracy=0, completeness=0, clarity=0,
        feedback=feedback,
        justification=CriteriaJustification(relevance=why, accuracy=why, completeness=why, clarity=why),
        covered_points=[],
        missing_points=(coaching.missing_points if coaching else [])[:5],
        improved_answer=(coaching.improved_answer if coaching else "").strip()[:1500],
        advice=(coaching.advice if coaching else "").strip()[:500],
        answer_quality=quality,
    )


def finalize_evaluation(result: LlmEvaluation) -> EvaluateAnswerResponse:
    """Rend les notes cohérentes entre elles et nettoie le texte."""
    relevance = max(0, min(10, result.relevance))
    accuracy = max(0, min(10, result.accuracy))
    completeness = max(0, min(10, result.completeness))
    clarity = max(0, min(10, result.clarity))
    # Une réponse hors sujet ne peut pas être « complète » : la complétude suit la pertinence.
    completeness = min(completeness, relevance + 2)
    return EvaluateAnswerResponse(
        relevance=relevance, accuracy=accuracy, completeness=completeness, clarity=clarity,
        feedback=result.feedback.strip()[:1500],
        justification=CriteriaJustification(
            relevance=result.justification.relevance.strip()[:300],
            accuracy=result.justification.accuracy.strip()[:300],
            completeness=result.justification.completeness.strip()[:300],
            clarity=result.justification.clarity.strip()[:300],
        ),
        covered_points=[p.strip() for p in result.covered_points if p.strip()][:6],
        missing_points=[p.strip() for p in result.missing_points if p.strip()][:6],
        improved_answer=result.improved_answer.strip()[:1500],
        advice=result.advice.strip()[:500],
        answer_quality="ANSWERED",
    )


# ---------------------------------------------------------------- rapport


def score_level(score: float) -> str:
    if score < 2.5:
        return "Insuffisant"
    if score < 5:
        return "À renforcer"
    if score < 6.5:
        return "Correct"
    if score < 8:
        return "Bon"
    return "Très bon"


SUPERLATIVES = ("approfondi", "excellent", "remarquabl", "parfait", "solide maitrise", "maitrise solide",
                "tres bonne maitrise", "expert", "exceptionnel", "brillant", "tres solide", "impressionn",
                "maitrise parfaite", "tres bonne comprehension", "grande maitrise", "parfaitement")

TECH_TERMS = ("agile", "scrum", "kanban", "devops", "kubernetes", "docker", "ci/cd", "microservice", "cloud",
              "aws", "azure", "gcp", "spring boot", "spring security", "spring", "hibernate", "jpa", "java",
              "react", "angular", "vue", "next.js", "typescript", "javascript", "python", "sql", "postgresql",
              "mysql", "mongodb", "kafka", "redis", "jwt", "api rest", "graphql", "terraform", "jenkins",
              "git", "linux", "tdd", "llm", "ollama", "machine learning")

FIRST_PERSON_RE = re.compile(r"(?:^|\s)(?:(?:je|mon|ma|mes|moi)(?=\s|$|[,.;:])|j['’]|m['’](?:a|ont)\b)", re.IGNORECASE)


def _k(text: str) -> str:
    return " " + strip_accents(text or "").lower().replace("’", "'") + " "


def _tech_mentions(text: str) -> set[str]:
    k = _k(text)
    found = set()
    for term in TECH_TERMS:
        if re.search(rf"(?<![a-z]){re.escape(term)}(?![a-z])", k):
            found.add(term)
    # « spring » seul est couvert si « spring boot » ou « spring security » le sont
    if "spring" in found and ({"spring boot", "spring security"} & found):
        found.discard("spring")
    return found


CLEAR_CLAIM_RE = re.compile(
    r"(communication|expression|reponses?|discours)\s+(etait|etaient|est|sont|reste|restent|a ete|ont ete)?\s*"
    r"(tres |plutot |assez |globalement |generalement )?(claire?s?|structuree?s?|fluides?)\b"
    r"|bonne communication|s.exprime (bien|clairement|avec clarte)|communique (bien|clairement)"
)


def claims_clarity(text: str) -> bool:
    """Le texte affirme-t-il que la communication est claire ? (à refuser quand la clarté est faible)"""
    return bool(CLEAR_CLAIM_RE.search(_k(text)))


def check_report(report: LlmReport, req: GenerateReportRequest) -> tuple[LlmReport, list[str]]:
    """Filtre les éléments non justifiés et renvoie la liste des incohérences restantes."""
    answers_text = _k(" ".join(i.answer for i in req.items if not i.skipped))
    questions_text = _k(" ".join(i.question_text for i in req.items))
    problems: list[str] = []

    def supported_by_answers(text: str) -> bool:
        return all(_k(t).strip() in answers_text for t in _tech_mentions(text))

    def supported_by_interview(text: str) -> bool:
        return all(_k(t).strip() in answers_text or _k(t).strip() in questions_text for t in _tech_mentions(text))

    strengths = [s.strip() for s in report.strengths if s.strip() and supported_by_answers(s)
                 and not FIRST_PERSON_RE.search(s)]
    improvements = [s.strip() for s in report.improvements if s.strip() and supported_by_interview(s)
                    and not FIRST_PERSON_RE.search(s)]
    recommendations = [s.strip() for s in report.recommendations if s.strip() and not FIRST_PERSON_RE.search(s)]

    summary = report.summary.strip()
    if req.global_score < 5 and any(word in _k(summary) for word in SUPERLATIVES):
        problems.append("synthèse trop élogieuse pour la note obtenue")
    if not supported_by_interview(summary):
        problems.append("synthèse citant des compétences non évoquées pendant l'entretien")
    if FIRST_PERSON_RE.search(summary):
        problems.append("synthèse rédigée à la première personne")
    low_clarity = req.criteria_scores.clarity < 5
    if low_clarity and claims_clarity(summary):
        problems.append("synthèse jugeant claire une communication notée faible")
    communication = report.communication_assessment.strip()
    if low_clarity and claims_clarity(communication):
        communication = ""

    technical = report.technical_assessment.strip()
    behavioral = report.behavioral_assessment.strip()
    if technical and not supported_by_interview(technical):
        technical = ""
    # Pas de bilan technique sans question technique (et inversement pour le comportemental).
    categories = {i.category for i in req.items if i.category}
    if categories and "TECHNICAL" not in categories:
        technical = ""
    if categories and "HR" not in categories:
        behavioral = ""
    if req.global_score < 5:
        if any(word in _k(technical) for word in SUPERLATIVES):
            technical = ""
        if any(word in _k(behavioral) for word in SUPERLATIVES):
            behavioral = ""

    cleaned = LlmReport(
        summary=summary, strengths=strengths[:5], improvements=improvements[:5],
        technical_assessment=technical, behavioral_assessment=behavioral,
        communication_assessment=communication,
        recommendations=recommendations[:6],
    )
    return cleaned, problems


CRITERIA_FR = {"relevance": "la pertinence", "accuracy": "l'exactitude", "completeness": "la complétude",
               "clarity": "la clarté et la structuration"}


def factual_summary(req: GenerateReportRequest) -> str:
    """Synthèse construite uniquement à partir des résultats (utilisée si le LLM reste incohérent)."""
    items = req.items
    n = len(items)
    skipped = sum(1 for i in items if i.skipped)
    weak = [idx for idx, i in enumerate(items, 1) if not i.skipped and i.score_global < 2]
    best_idx, best = max(enumerate(items, 1), key=lambda p: p[1].score_global)
    crit = req.criteria_scores.model_dump()
    weakest = min(crit, key=crit.get)
    strongest = max(crit, key=crit.get)
    parts = [f"Score global : {req.global_score:.1f}/10 ({score_level(req.global_score).lower()})."]
    detail = f"Sur {n} question{'s' if n > 1 else ''}"
    if skipped:
        detail += f", {skipped} {'ont été passées' if skipped > 1 else 'a été passée'}"
    if weak:
        detail += f", {len(weak)} {'réponses sont restées' if len(weak) > 1 else 'réponse est restée'} très incomplète{'s' if len(weak) > 1 else ''}"
    parts.append(detail + ".")
    if best.score_global >= 4:
        parts.append(f"Votre meilleure réponse est la question {best_idx} ({best.score_global:.1f}/10).")
    parts.append(f"Le critère le mieux réussi est {CRITERIA_FR[strongest]} ({crit[strongest]:.1f}/10) ; "
                 f"le plus faible est {CRITERIA_FR[weakest]} ({crit[weakest]:.1f}/10).")
    if req.global_score < 5:
        parts.append("Pour progresser, développez chaque réponse avec un exemple concret tiré de votre parcours "
                     "(contexte, action, résultat).")
    return " ".join(parts)


def factual_strengths(req: GenerateReportRequest) -> list[str]:
    out = []
    for idx, item in sorted(enumerate(req.items, 1), key=lambda p: p[1].score_global, reverse=True):
        if item.skipped or item.score_global < 5:
            continue
        point = item.covered_points[0] if item.covered_points else "réponse pertinente et argumentée"
        out.append(f"Question {idx} ({item.score_global:.1f}/10) : {point}.")
        if len(out) == 3:
            break
    return out


def factual_improvements(req: GenerateReportRequest) -> list[str]:
    out = []
    for idx, item in sorted(enumerate(req.items, 1), key=lambda p: p[1].score_global):
        if item.score_global >= 6:
            continue
        if item.skipped:
            out.append(f"Question {idx} : préparer une réponse à ce type de question plutôt que de la passer.")
        elif item.missing_points:
            out.append(f"Question {idx} : aborder {item.missing_points[0][0].lower()}{item.missing_points[0][1:]}.")
        else:
            out.append(f"Question {idx} : développer la réponse avec un exemple concret et un résultat.")
        if len(out) == 3:
            break
    return out


_CRITERION_ADVICE = {
    "relevance": "Avant de répondre, reformulez mentalement la question et vérifiez que chaque phrase y répond directement.",
    "accuracy": "Revoyez les notions citées dans vos réponses et appuyez-vous uniquement sur des faits que vous maîtrisez.",
    "completeness": "Structurez vos réponses avec la méthode STAR (Situation, Tâche, Action, Résultat) pour ne rien oublier.",
    "clarity": "Entraînez-vous à répondre à voix haute en 1 à 2 minutes : une idée principale, un exemple, une conclusion.",
}


def factual_recommendations(req: GenerateReportRequest) -> list[str]:
    """Recommandations déduites des notes (toujours vraies, utilisées quand l'IA n'en propose pas de distinctes)."""
    out: list[str] = []
    criteria = req.criteria_scores.model_dump()
    for name, _ in sorted(criteria.items(), key=lambda kv: kv[1])[:2]:
        out.append(_CRITERION_ADVICE[name])
    skipped = sum(1 for i in req.items if i.skipped)
    if skipped:
        out.append(f"Préparez une première réponse aux {skipped} question(s) passée(s) en vous aidant des exemples du rapport.")
    short = sum(1 for i in req.items if not i.skipped and 0 < len(i.answer.split()) < 25)
    if short >= 2:
        out.append("Développez davantage vos réponses : visez au moins 4 à 6 phrases avec un exemple tiré de votre CV.")
    out.append(f"Refaites une simulation pour le poste « {req.target_position} » et comparez vos notes avec celle-ci.")
    return out


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"[a-z]{4,}", strip_accents(text).lower()))


def distinct_recommendations(recommendations: list[str], improvements: list[str],
                             req: GenerateReportRequest) -> list[str]:
    """Retire les recommandations qui répètent un axe d'amélioration, puis complète avec des conseils factuels."""
    kept: list[str] = []
    for rec in recommendations:
        tr = _tokens(rec)
        if not tr:
            continue
        duplicate = any(
            (ti := _tokens(imp)) and len(tr & ti) / min(len(tr), len(ti)) > 0.6 for imp in improvements + kept
        )
        if not duplicate:
            kept.append(rec.strip())
    for rec in factual_recommendations(req):
        if len(kept) >= 4:
            break
        if rec not in kept:
            kept.append(rec)
    return kept[:5]
