"""Prompts envoyés au LLM. Toutes les réponses attendues sont en français et au format JSON."""

from __future__ import annotations

from .interview_plan import Slot, slot_prompt_block
from .schemas import EvaluateAnswerRequest, GenerateReportRequest

TYPE_LABELS = {
    "TECHNICAL": "technique",
    "HR": "RH (ressources humaines)",
    "MIXED": "mixte (technique et RH)",
}

# ---------------------------------------------------------------- analyse du CV (rubriques non structurées par les règles)

CV_SYSTEM = (
    "Tu es un assistant de recrutement. Tu extrais les informations d'un CV de façon fidèle : "
    "tu recopies les intitulés, entreprises, dates et technologies tels qu'ils sont écrits, tu n'inventes rien, "
    "tu laisses une liste vide ou une chaîne vide si l'information est absente. Tu réponds uniquement en JSON."
)

SECTION_LABELS = {
    "experience": "experiences (title, company, period, description courte, achievements = missions, technologies)",
    "projects": "projects (name, description courte, period, achievements, technologies)",
    "education": "education (degree, institution, period, details)",
    "skills": "skills (compétences techniques et outils, chaînes courtes, sans doublon)",
}


def cv_prompt(cv_text: str, needs: list[str]) -> str:
    if "all" in needs or not needs:
        wanted = ("- skills : compétences techniques et outils ;\n"
                  "- experiences : postes et stages (title, company, period, description, achievements, technologies) ;\n"
                  "- education : diplômes et formations (degree, institution, period, details) ;\n"
                  "- projects : projets (name, description, period, achievements, technologies) ;\n"
                  "- languages : langues (language, level) ;\n"
                  "- interests : centres d'intérêt et loisirs.")
    else:
        wanted = "\n".join(f"- {SECTION_LABELS[n]}" for n in needs if n in SECTION_LABELS)
        wanted += "\nLes autres champs peuvent rester vides."
    return (
        "Structure les rubriques suivantes du CV ci-dessous :\n"
        f"{wanted}\n"
        "Règles : une entrée par poste, projet ou diplôme ; la période (dates) va uniquement dans « period » ; "
        "les technologies vont uniquement dans « technologies » ; ne mélange pas deux entrées. Garde la langue du CV.\n\n"
        f"CV :\n\"\"\"\n{cv_text}\n\"\"\""
    )


# ---------------------------------------------------------------- génération des questions

QUESTIONS_SYSTEM = (
    "Tu es un recruteur expérimenté qui fait passer des entretiens d'embauche en français. "
    "Tu poses des questions précises, ancrées dans le parcours réel du candidat, au vouvoiement. "
    "Tu réponds uniquement en JSON."
)


def questions_prompt(position: str, interview_type: str, level: str, slots: list[Slot]) -> str:
    blocks = "\n".join(slot_prompt_block(i, s) for i, s in enumerate(slots, start=1))
    return (
        f"Entretien {TYPE_LABELS[interview_type]} pour le poste : « {position} ». Profil du candidat : {level}.\n\n"
        f"Rédige exactement une question pour chacun des {len(slots)} emplacements ci-dessous (champ « slot » = numéro).\n"
        "Règles :\n"
        "- la question suit la consigne de son emplacement et cite l'élément du CV demandé (entreprise, projet, technologie) ;\n"
        "- n'utilise que les faits fournis : n'invente ni expérience, ni projet, ni technologie ;\n"
        "- une ou deux phrases, posées directement au candidat (vouvoiement), sans numérotation ;\n"
        "- pas deux questions qui se ressemblent ;\n"
        "- difficulté adaptée au profil : questions concrètes sur ce que le candidat a réellement fait ;\n"
        "- expectedPoints : 3 ou 4 éléments qu'une bonne réponse devrait contenir. Pour une question RH, ce sont "
        "des éléments comportementaux (contexte, actions, résultat, motivation, recul) et JAMAIS des technologies "
        "à citer ; pour une question technique, des éléments techniques précis.\n\n"
        f"{blocks}"
    )


# ---------------------------------------------------------------- évaluation d'une réponse

HR_RUBRIC = (
    "Question RH / comportementale. Ne pénalise JAMAIS l'absence de technologies ou de termes techniques.\n"
    "- relevance (pertinence) : la réponse traite-t-elle la question posée ?\n"
    "- accuracy (exactitude) : la réponse est-elle cohérente et crédible (pas de contradiction avec le parcours "
    "décrit dans le contexte, pas d'affirmation invraisemblable) ?\n"
    "- completeness (complétude) : contient-elle les éléments attendus (contexte, action personnelle, résultat, "
    "recul, exemple concret) ?\n"
    "- clarity (clarté et structuration) : est-elle organisée et compréhensible ?"
)

TECH_RUBRIC = (
    "Question technique.\n"
    "- relevance (pertinence) : la réponse traite-t-elle la question posée ?\n"
    "- accuracy (exactitude) : les affirmations techniques sont-elles justes ? Une réponse courte mais juste "
    "garde une bonne exactitude.\n"
    "- completeness (complétude) : les points techniques attendus sont-ils couverts ?\n"
    "- clarity (clarté et structuration) : l'explication est-elle organisée et compréhensible ?"
)

EVALUATION_SYSTEM = (
    "Tu es un évaluateur d'entretien d'embauche bienveillant, exigeant et juste. Tu évalues UNIQUEMENT le contenu "
    "réel de la réponse, par rapport à la question réellement posée. Tu n'attribues aucun point sans justification "
    "et tu ne prêtes au candidat aucune compétence qu'il n'a pas exprimée dans sa réponse.\n"
    "Barème de chaque critère (entier de 0 à 10) : 0-2 absent ou hors sujet ; 3-4 très partiel ; 5-6 correct mais "
    "incomplet ; 7-8 bon, précis et illustré ; 9-10 excellent et complet.\n"
    "Une réponse courte n'est pas une réponse fausse : la brièveté réduit la complétude, pas l'exactitude.\n"
    "Les fautes d'orthographe ou de transcription vocale ne doivent pas faire baisser la pertinence ni l'exactitude.\n"
    "Le feedback (2 à 4 phrases, vouvoiement) explique les notes en citant la réponse. "
    "improvedAnswer : exemple de meilleure réponse (80 à 140 mots, à la première personne, comme si le candidat "
    "parlait) qui reprend ses idées et n'utilise QUE les faits de sa réponse et du contexte fourni. "
    "advice : un conseil concret pour progresser. Tu réponds uniquement en JSON."
)


def evaluation_prompt(req: EvaluateAnswerRequest, category: str) -> str:
    points = "\n".join(f"- {p}" for p in req.expected_points) or "- (aucun point fourni)"
    rubric = HR_RUBRIC if category == "HR" else TECH_RUBRIC
    mode = "orale (transcrite automatiquement)" if req.mode == "VOICE" else "écrite"
    context = f"Contexte du CV utile pour cette question : {req.focus}\n\n" if req.focus else ""
    return (
        f"Entretien {TYPE_LABELS[req.interview_type]} pour le poste : « {req.target_position} ».\n"
        f"{rubric}\n\n"
        f"{context}"
        f"Question :\n{req.question_text}\n\n"
        f"Éléments attendus :\n{points}\n\n"
        f"Réponse {mode} du candidat :\n\"\"\"\n{req.answer[:4000]}\n\"\"\"\n\n"
        "Donne les quatre notes, une justification courte par critère, les éléments attendus présents "
        "(coveredPoints) et absents (missingPoints), le feedback, improvedAnswer et advice."
    )


COACHING_SYSTEM = (
    "Tu es un coach en entretien d'embauche. Le candidat n'a pas répondu à une question. Tu l'aides à préparer "
    "une bonne réponse sans inventer d'expérience : tu t'appuies uniquement sur le contexte fourni. "
    "Tu réponds uniquement en JSON, en français."
)


def coaching_prompt(req: EvaluateAnswerRequest) -> str:
    points = "\n".join(f"- {p}" for p in req.expected_points) or "- (aucun point fourni)"
    context = f"Contexte du CV : {req.focus}\n\n" if req.focus else ""
    return (
        f"Poste visé : « {req.target_position} ».\n{context}"
        f"Question :\n{req.question_text}\n\nÉléments attendus :\n{points}\n\n"
        "Donne missingPoints (les éléments qu'une bonne réponse devait contenir), improvedAnswer (exemple de réponse "
        "de 80 à 140 mots, à la première personne, fondé sur le contexte) et advice (un conseil concret)."
    )


# ---------------------------------------------------------------- rapport final

REPORT_SYSTEM = (
    "Tu es un coach en recrutement. Tu rédiges le bilan d'un entretien en français, au vouvoiement (« vous »), "
    "jamais à la première personne. Tu es honnête et constructif : le ton de la synthèse DOIT correspondre au "
    "niveau indiqué. Tu ne cites que ce que le candidat a réellement dit dans ses réponses : n'invente aucune "
    "compétence, méthode ou technologie (par exemple Agile, DevOps) absente des réponses. "
    "Tu réponds uniquement en JSON."
)


def report_prompt(req: GenerateReportRequest, level: str, strict: bool = False) -> str:
    lines = []
    for i, item in enumerate(req.items, start=1):
        category = {"HR": "RH", "TECHNICAL": "technique"}.get(item.category or "", "")
        answer = "(question passée)" if item.skipped else (item.answer[:900] or "(vide)")
        covered = "; ".join(item.covered_points[:4]) or "aucun"
        missing = "; ".join(item.missing_points[:4]) or "aucun"
        lines.append(
            f"Q{i} [{category}] : {item.question_text}\n"
            f"Réponse : {answer}\n"
            f"Note : {item.score_global}/10 — Présent : {covered} — Manquant : {missing}"
        )
    c = req.criteria_scores
    extra = []
    if req.technical_score is not None:
        extra.append(f"questions techniques {req.technical_score}/10")
    if req.behavioral_score is not None:
        extra.append(f"questions RH {req.behavioral_score}/10")
    warning = ("\nATTENTION : ta version précédente contenait des affirmations non justifiées par les réponses. "
               "Reste strictement factuel.\n") if strict else ""
    return (
        f"Entretien {TYPE_LABELS[req.interview_type]} pour le poste : « {req.target_position} ».\n"
        f"Note globale : {req.global_score}/10 — niveau : {level}. Moyennes : pertinence {c.relevance}, "
        f"exactitude {c.accuracy}, complétude {c.completeness}, clarté {c.clarity}"
        + (f" ; {', '.join(extra)}" if extra else "") + ".\n"
        f"Réponses orales : {req.voice_answers} sur {len(req.items)}.\n{warning}\n"
        + "\n\n".join(lines)
        + "\n\nRédige :\n"
        "- summary : 3 à 5 phrases, cohérentes avec la note et le niveau ;\n"
        "- strengths : 0 à 4 points forts, chacun justifié par une réponse précise (cite « Question N ») ; "
        "liste vide si aucune réponse ne le justifie ;\n"
        "- improvements : 2 à 4 axes d'amélioration personnalisés, chacun avec un conseil concret ;\n"
        "- technicalAssessment : bilan des compétences techniques démontrées (vide s'il n'y a pas de question technique) ;\n"
        "- behavioralAssessment : bilan des compétences comportementales démontrées (vide s'il n'y a pas de question RH) ;\n"
        "- communicationAssessment : appréciation de la communication (clarté, structure, concision) ;\n"
        "- recommendations : 3 à 5 actions concrètes pour préparer le prochain entretien (méthode, entraînement, "
        "révisions), DIFFÉRENTES des axes d'amélioration : ne les répète pas."
    )
