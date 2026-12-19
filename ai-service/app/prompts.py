"""Prompts envoyés au LLM. Toutes les réponses attendues sont en français et au format JSON."""

import json

from .schemas import EvaluateAnswerRequest, GenerateQuestionsRequest, GenerateReportRequest

TYPE_LABELS = {
    "TECHNICAL": "technique",
    "HR": "RH (ressources humaines)",
    "MIXED": "mixte (technique et RH)",
}

TYPE_GUIDELINES = {
    "TECHNICAL": (
        "Pose uniquement des questions techniques : compétences, technologies, projets et expériences du CV, "
        "résolution de problèmes et connaissances attendues pour le poste."
    ),
    "HR": (
        "Pose uniquement des questions RH et comportementales : motivation, parcours, travail en équipe, "
        "gestion des difficultés, qualités et axes de progrès, projet professionnel."
    ),
    "MIXED": (
        "Alterne questions techniques (compétences, projets, technologies du CV) et questions RH "
        "(motivation, travail en équipe, comportement), environ moitié-moitié."
    ),
}

# ---------------------------------------------------------------- analyse du CV

CV_SYSTEM = (
    "Tu es un assistant de recrutement. Tu extrais les informations d'un CV de façon fidèle : "
    "tu n'inventes rien, tu laisses une liste vide ou une chaîne vide si l'information est absente. "
    "Tu réponds uniquement en JSON."
)


def cv_prompt(cv_text: str) -> str:
    return (
        "Extrais le profil structuré du CV ci-dessous.\n"
        "- skills : compétences techniques et outils (chaînes courtes, sans doublons) ;\n"
        "- experiences : postes et stages (title, company, period, description courte) ;\n"
        "- education : diplômes et formations (degree, institution, period) ;\n"
        "- projects : projets (name, description courte, technologies).\n"
        "Garde la langue du CV.\n\n"
        f"CV :\n\"\"\"\n{cv_text}\n\"\"\""
    )


# ---------------------------------------------------------------- génération des questions

QUESTIONS_SYSTEM = (
    "Tu es un recruteur expérimenté qui fait passer des entretiens d'embauche en français. "
    "Tes questions sont claires, professionnelles, adaptées au profil du candidat et au poste visé. "
    "Tu réponds uniquement en JSON."
)


def questions_prompt(req: GenerateQuestionsRequest) -> str:
    profile = json.dumps(req.profile.model_dump(by_alias=True), ensure_ascii=False)
    return (
        f"Prépare un entretien {TYPE_LABELS[req.interview_type]} pour le poste : « {req.target_position} ».\n"
        f"{TYPE_GUIDELINES[req.interview_type]}\n\n"
        f"Génère exactement {req.question_count} questions, de la plus simple à la plus approfondie, "
        "sans doublon. Chaque question est posée directement au candidat (vouvoiement), en une ou deux phrases, "
        "et s'appuie autant que possible sur son profil.\n"
        "Pour chaque question, donne 3 à 5 points clés (expectedPoints) qu'une bonne réponse devrait aborder.\n\n"
        f"Profil du candidat (extrait de son CV) :\n{profile}"
    )


# ---------------------------------------------------------------- évaluation d'une réponse

EVALUATION_SYSTEM = (
    "Tu es un évaluateur d'entretien d'embauche bienveillant mais exigeant. "
    "Tu notes une réponse sur quatre critères, chacun de 0 à 10 (nombres entiers) :\n"
    "- relevance (pertinence) : la réponse traite-t-elle vraiment la question ?\n"
    "- accuracy (exactitude) : les informations sont-elles correctes ?\n"
    "- completeness (complétude) : les points clés attendus sont-ils couverts ?\n"
    "- clarity (clarté) : la réponse est-elle structurée et compréhensible ?\n"
    "Une réponse vide, hors sujet ou du type « je ne sais pas » obtient des notes basses. "
    "Le feedback (2 à 4 phrases, en français, au vouvoiement) explique les notes et donne un conseil concret. "
    "Tu réponds uniquement en JSON."
)


def evaluation_prompt(req: EvaluateAnswerRequest) -> str:
    points = "\n".join(f"- {p}" for p in req.expected_points) or "- (aucun point fourni)"
    return (
        f"Entretien {TYPE_LABELS[req.interview_type]} pour le poste : « {req.target_position} ».\n\n"
        f"Question :\n{req.question_text}\n\n"
        f"Points clés attendus :\n{points}\n\n"
        f"Réponse du candidat :\n\"\"\"\n{req.answer}\n\"\"\""
    )


# ---------------------------------------------------------------- rapport final

REPORT_SYSTEM = (
    "Tu es un coach en recrutement. À partir des évaluations d'un entretien, tu rédiges un bilan en français, "
    "au vouvoiement, honnête et constructif. Tu réponds uniquement en JSON."
)


def report_prompt(req: GenerateReportRequest) -> str:
    lines = []
    for i, item in enumerate(req.items, start=1):
        lines.append(
            f"Q{i} : {item.question_text}\n"
            f"Réponse : {item.answer[:1500]}\n"
            f"Note : {item.score_global}/10 — Commentaire : {item.feedback}"
        )
    c = req.criteria_scores
    return (
        f"Entretien {TYPE_LABELS[req.interview_type]} pour le poste : « {req.target_position} ».\n"
        f"Note globale : {req.global_score}/10. Moyennes : pertinence {c.relevance}, exactitude {c.accuracy}, "
        f"complétude {c.completeness}, clarté {c.clarity}.\n\n"
        + "\n\n".join(lines)
        + "\n\nRédige :\n"
        "- strengths : 2 à 4 points forts précis ;\n"
        "- improvements : 2 à 4 axes d'amélioration avec un conseil concret chacun ;\n"
        "- summary : une synthèse de 3 à 5 phrases."
    )
