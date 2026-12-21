"""Plan d'entretien : quelles questions poser, sur quels éléments réels du CV, dans quelle catégorie.

Pourquoi : en V1, le profil était envoyé en JSON brut au LLM avec la consigne « pose des questions RH » ;
le petit modèle local produisait alors des questions génériques, et des « points attendus » techniques
(Docker, Spring...) pour des questions RH, ce qui faussait ensuite l'évaluation.

Ici, le plan est construit de façon déterministe à partir du CV et du poste visé :
- chaque emplacement a une catégorie (HR ou TECHNICAL) et un type (présentation, motivation, difficulté...) ;
- il s'appuie sur une expérience, un projet ou une compétence réellement présents dans le CV, choisis
  selon leur pertinence pour le poste ;
- le LLM ne fait que formuler la question et les points attendus ; une question de repli, construite à
  partir des mêmes faits, est prévue si la formulation du LLM est inexploitable.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from .cv_parser import norm_key, strip_accents
from .schemas import CvProfile

# Mots-clés associés aux grandes familles de postes (pour classer expériences et projets par pertinence)
DOMAIN_KEYWORDS: dict[str, tuple[str, ...]] = {
    "backend": ("spring", "java", "api", "rest", "jpa", "hibernate", "sql", "postgres", "mysql", "jwt", "security",
                "backend", "node", "express", "django", "flask", "fastapi", "php", "laravel", "symfony", ".net",
                "c#", "microservice", "maven", "kafka", "redis", "mongodb"),
    "frontend": ("react", "next", "angular", "vue", "typescript", "javascript", "css", "tailwind", "html",
                 "frontend", "front-end", "interface", "ui", "ux", "bootstrap", "redux"),
    "mobile": ("android", "kotlin", "flutter", "swift", "ios", "mobile", "react native", "firebase"),
    "data": ("python", "llm", "ollama", "ia", "intelligence artificielle", "machine learning", "ml", "pandas",
             "tensorflow", "pytorch", "data", "nlp", "scikit", "spark", "power bi"),
    "devops": ("docker", "kubernetes", "ci", "cd", "jenkins", "gitlab", "linux", "devops", "cloud", "aws",
               "azure", "terraform", "ansible", "conteneur"),
}
DOMAIN_TRIGGERS: dict[str, tuple[str, ...]] = {
    "backend": ("backend", "back-end", "back end", "spring", "java", "api", "php", "node", ".net", "django"),
    "frontend": ("frontend", "front-end", "front end", "react", "angular", "vue", "next", "web", "ui"),
    "mobile": ("mobile", "android", "ios", "flutter", "kotlin"),
    "data": ("data", "ia", "ai", "intelligence", "machine", "ml", "llm"),
    "devops": ("devops", "cloud", "sre", "infrastructure", "docker"),
}
FULLSTACK_TRIGGERS = ("full stack", "fullstack", "full-stack")

JUNIOR_HINTS = ("etudiant", "eleve", "stagiaire", "stage", "pfe", "fin d'etudes", "junior", "alternan",
                "jeune diplome", "apprenti", "en cours")


@dataclass
class Anchor:
    kind: str  # experience | project
    label: str  # « votre stage chez OCP », « votre projet Portail Doctorant »
    keyword: str  # mot qui doit apparaître dans la question (OCP, Portail Doctorant)
    facts: str
    technologies: list[str]
    text: str  # texte complet pour le calcul de pertinence
    score: float = 0.0


@dataclass
class Slot:
    category: str  # HR | TECHNICAL
    kind: str
    instruction: str
    facts: str
    focus: str  # résumé court enregistré avec la question (contexte pour l'évaluateur)
    template_question: str
    template_points: list[str]
    must_mention: list[str] = field(default_factory=list)


# ---------------------------------------------------------------- analyse du profil


def _k(text: str) -> str:
    return " " + strip_accents(text).lower() + " "


def position_domains(position: str) -> list[str]:
    p = _k(position)
    if any(t in p for t in FULLSTACK_TRIGGERS):
        return ["backend", "frontend"]
    found = [d for d, triggers in DOMAIN_TRIGGERS.items() if any(re.search(rf"(?<![a-z]){re.escape(t)}(?![a-z])", p) for t in triggers)]
    return found or ["backend", "frontend"]


def position_terms(position: str) -> set[str]:
    words = re.findall(r"[a-z0-9.#+]+", strip_accents(position).lower())
    stop = {"developpeur", "developpeuse", "developer", "ingenieur", "engineer", "en", "de", "du", "des", "le",
            "la", "junior", "senior", "stagiaire", "stage", "poste", "h", "f", "et", "pfe", "confirme"}
    return {w for w in words if w not in stop and len(w) > 1}


def candidate_level(profile: CvProfile) -> str:
    text = _k(" ".join([profile.headline, profile.summary] + [e.period for e in profile.education]
                       + [e.title for e in profile.experiences]))
    if any(h in text for h in JUNIOR_HINTS) or len(profile.experiences) <= 2:
        return "junior"
    return "confirmé"


def is_basic(skill: str) -> bool:
    return bool(re.search(r"\((?:notions?|bases?|d[ée]butant|scolaire)\)", skill, re.IGNORECASE))


def clean_skill(skill: str) -> str:
    return re.sub(r"\s*\((?:notions?|bases?|d[ée]butant|scolaire)\)", "", skill, flags=re.IGNORECASE).strip()


def _short(text: str, limit: int) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= limit else text[: limit - 1].rsplit(" ", 1)[0] + "…"


def build_anchors(profile: CvProfile, position: str) -> list[Anchor]:
    domains = position_domains(position)
    terms = position_terms(position)
    anchors: list[Anchor] = []
    for exp in profile.experiences:
        company = exp.company.strip() or exp.title.strip()
        if not company:
            continue
        keyword = re.split(r"\s*[/–—-]\s*", company)[-1].strip() or company
        label = f"votre {('stage' if 'stage' in _k(exp.title) else 'expérience')} chez {company}"
        missions = "; ".join(exp.achievements[:4]) or exp.description
        facts = _short(
            f"Expérience : {exp.title} — {company} ({exp.period}). Contexte : {exp.description}. "
            f"Missions : {missions}. Technologies : {', '.join(exp.technologies)}.", 600)
        anchors.append(Anchor("experience", label, keyword, facts, exp.technologies,
                              " ".join([exp.title, exp.description, missions, " ".join(exp.technologies)])))
    for proj in profile.projects:
        if not proj.name.strip():
            continue
        missions = "; ".join(proj.achievements[:3]) or proj.description
        facts = _short(
            f"Projet : {proj.name} ({proj.period or 'période non précisée'}). Description : {proj.description}. "
            f"Réalisations : {missions}. Technologies : {', '.join(proj.technologies)}.", 600)
        anchors.append(Anchor("project", f"votre projet {proj.name}", proj.name.strip(), facts, proj.technologies,
                              " ".join([proj.name, proj.description, missions, " ".join(proj.technologies)])))
    for a in anchors:
        text = _k(a.text)
        a.score = sum(2 for d in domains for kw in DOMAIN_KEYWORDS[d] if kw in text)
        a.score += sum(3 for t in terms if t in text)
        a.score += 1 if a.kind == "experience" else 0  # à pertinence égale, l'expérience en entreprise d'abord
    anchors.sort(key=lambda a: a.score, reverse=True)
    return anchors


def relevant_skill(anchor: Anchor | None, profile: CvProfile, position: str, used: set[str]) -> str | None:
    """Compétence réellement utilisée (présente dans l'ancrage) et utile pour le poste, sans « notions »."""
    domains = position_domains(position)
    terms = position_terms(position)
    basic = {norm_key(clean_skill(s)) for s in profile.skills if is_basic(s)}
    pool = anchor.technologies if anchor else [clean_skill(s) for s in profile.skills if not is_basic(s)]

    def score(skill: str) -> int:
        t = _k(skill)
        return sum(3 for term in terms if term in t) + sum(1 for d in domains for kw in DOMAIN_KEYWORDS[d] if kw in t)

    candidates = [s for s in pool if norm_key(s) not in used and norm_key(clean_skill(s)) not in basic
                  and len(s) <= 40 and score(s) > 0]
    candidates.sort(key=score, reverse=True)
    return candidates[0] if candidates else None


# ---------------------------------------------------------------- construction des emplacements


def _profile_facts(profile: CvProfile) -> str:
    edu = profile.education[0] if profile.education else None
    parts = []
    if profile.headline:
        parts.append(f"Titre : {profile.headline}")
    if edu:
        parts.append(f"Formation actuelle : {edu.degree} – {edu.institution} ({edu.period})")
    if profile.summary:
        parts.append(f"Profil : {_short(profile.summary, 350)}")
    if profile.experiences:
        parts.append("Expériences : " + "; ".join(f"{e.title} – {e.company}" for e in profile.experiences[:4]))
    return _short(". ".join(parts), 700) or "Pas d'information de profil détaillée."


def _hr_slots(profile: CvProfile, position: str, anchors: list[Anchor]) -> list[Slot]:
    exp_anchors = [a for a in anchors if a.kind == "experience"]
    proj_anchors = [a for a in anchors if a.kind == "project"]
    first_exp = exp_anchors[0] if exp_anchors else (proj_anchors[0] if proj_anchors else None)
    second = (exp_anchors[1] if len(exp_anchors) > 1 else None) or (proj_anchors[0] if proj_anchors else None)
    if second is first_exp:
        second = proj_anchors[1] if len(proj_anchors) > 1 else None
    team_anchor = (proj_anchors[0] if proj_anchors else None) or first_exp
    profile_facts = _profile_facts(profile)
    star = ["Contexte de la situation", "Actions personnelles menées", "Résultat obtenu", "Ce que vous en avez appris"]
    slots = [
        Slot("HR", "presentation",
             "Question d'ouverture : demander au candidat de se présenter en reliant son parcours au poste visé.",
             profile_facts, "Présentation du parcours",
             f"Pouvez-vous vous présenter et expliquer en quoi votre parcours vous prépare au poste de {position} ?",
             ["Formation et parcours en quelques phrases", "Expériences les plus marquantes",
              "Lien explicite avec le poste visé", "Présentation structurée et concise"]),
        Slot("HR", "motivation",
             "Question de motivation : pourquoi ce poste et ce domaine, en lien avec ce qu'il a déjà fait.",
             profile_facts, "Motivation pour le poste",
             f"Qu'est-ce qui vous motive dans le poste de {position}, au regard de ce que vous avez déjà réalisé ?",
             ["Raisons personnelles et professionnelles du choix", "Exemple vécu qui a confirmé cet intérêt",
              "Connaissance des missions du poste", "Projection dans le poste"]),
    ]
    if first_exp:
        slots.append(Slot(
            "HR", "experience_role",
            f"Demander de présenter {first_exp.label} : rôle, missions, apprentissages. Citer explicitement « {first_exp.keyword} ».",
            first_exp.facts, f"{first_exp.label[0].upper()}{first_exp.label[1:]}",
            f"Pouvez-vous présenter {first_exp.label} : votre rôle, vos principales missions et ce que vous en retenez ?",
            ["Contexte et objectif de la mission", "Rôle et responsabilités personnelles", "Réalisations concrètes",
             "Apprentissages et compétences développées"],
            [first_exp.keyword]))
    if second:
        slots.append(Slot(
            "HR", "challenge",
            f"Question comportementale (méthode STAR) sur une difficulté rencontrée pendant {second.label}. "
            f"Citer explicitement « {second.keyword} ».",
            second.facts, f"Difficulté rencontrée – {second.keyword}",
            f"Quelle difficulté avez-vous rencontrée pendant {second.label}, et comment l'avez-vous surmontée ?",
            star, [second.keyword]))
    if team_anchor:
        slots.append(Slot(
            "HR", "teamwork",
            f"Question sur le travail en équipe et la communication pendant {team_anchor.label}. "
            f"Citer explicitement « {team_anchor.keyword} ».",
            team_anchor.facts, f"Travail en équipe – {team_anchor.keyword}",
            f"Comment s'est organisé le travail en équipe sur {team_anchor.label}, et quelle a été votre contribution ?",
            ["Organisation de l'équipe et répartition des rôles", "Communication et coordination",
             "Contribution personnelle", "Gestion d'un désaccord ou d'une difficulté"],
            [team_anchor.keyword]))
    soft = ", ".join(profile.soft_skills[:5])
    slots.append(Slot(
        "HR", "qualities",
        "Question sur une qualité et un axe de progrès, chacun illustré par un exemple tiré du parcours.",
        (f"Qualités citées dans le CV : {soft}. " if soft else "") + profile_facts, "Qualités et axes de progrès",
        f"Quelle qualité vous sera la plus utile comme {position}, et quel axe de progrès travaillez-vous actuellement ? "
        "Illustrez chacun par un exemple.",
        ["Une qualité précise et pertinente pour le poste", "Un exemple concret qui l'illustre",
         "Un axe de progrès honnête", "Les actions mises en place pour progresser"]))
    slots.append(Slot(
        "HR", "career", "Question sur le projet professionnel à 3-5 ans et la cohérence avec le poste.",
        profile_facts, "Projet professionnel",
        f"Comment voyez-vous votre évolution professionnelle dans les trois à cinq prochaines années, "
        f"et quelle place ce poste de {position} y occupe-t-il ?",
        ["Objectif professionnel clair", "Étapes pour y parvenir", "Cohérence avec le poste visé",
         "Compétences à développer"]))
    learning_anchor = next((a for a in anchors if any(w in _k(a.text) for w in (" ia ", "llm", "ollama", "intelligence"))), None)
    slots.append(Slot(
        "HR", "learning",
        "Question sur la façon d'apprendre une nouvelle technologie ou méthode, avec un exemple vécu"
        + (f" (par exemple pendant {learning_anchor.label})." if learning_anchor else "."),
        learning_anchor.facts if learning_anchor else profile_facts, "Capacité d'apprentissage",
        "Racontez une situation où vous avez dû apprendre rapidement un nouvel outil ou une nouvelle technologie : "
        "comment vous y êtes-vous pris(e) ?",
        ["Situation et besoin d'apprentissage", "Méthode et ressources utilisées", "Résultat obtenu",
         "Ce que la démarche a apporté"]))
    if profile.interests:
        interests = ", ".join(profile.interests[:4])
        slots.append(Slot(
            "HR", "interests", f"Question sur les centres d'intérêt ({interests}) et ce qu'ils apportent professionnellement.",
            f"Centres d'intérêt : {interests}.", "Centres d'intérêt",
            f"Votre CV mentionne {interests}. Qu'est-ce que ces activités vous apportent dans votre façon de travailler ?",
            ["Description de l'activité", "Qualités développées grâce à elle", "Lien avec le travail en entreprise"]))
    slots.append(Slot(
        "HR", "pressure", "Question comportementale sur la gestion d'un délai serré ou de la pression, avec un exemple.",
        profile_facts, "Gestion des priorités",
        "Décrivez une situation où vous avez dû respecter un délai serré : comment avez-vous organisé votre travail ?",
        star))
    return slots


def _tech_slots(profile: CvProfile, position: str, anchors: list[Anchor], level: str) -> list[Slot]:
    slots: list[Slot] = []
    used_skills: set[str] = set()
    ranked = anchors[:4]
    if ranked:
        a = ranked[0]
        slots.append(Slot(
            "TECHNICAL", "architecture",
            f"Question sur l'architecture technique de {a.label} : composants, technologies et justification des choix. "
            f"Citer explicitement « {a.keyword} ».",
            a.facts, f"Architecture – {a.keyword}",
            f"Pouvez-vous décrire l'architecture technique de {a.label} et justifier les principaux choix technologiques ?",
            ["Composants de l'application et leurs rôles", "Technologies utilisées et justification",
             "Échanges entre les couches (API, base de données)", "Limites ou améliorations possibles"],
            [a.keyword]))
    for a in ranked:
        skill = relevant_skill(a, profile, position, used_skills)
        if not skill:
            continue
        used_skills.add(norm_key(skill))
        slots.append(Slot(
            "TECHNICAL", "skill_in_context",
            f"Question précise : comment le candidat a utilisé « {skill} » dans {a.label}. "
            f"Citer explicitement « {skill} » et « {a.keyword} ».",
            a.facts, f"{skill} – {a.keyword}",
            f"Comment avez-vous utilisé {skill} dans {a.label} ? Décrivez votre mise en œuvre et les difficultés rencontrées.",
            [f"Rôle de {skill} dans l'application", "Mise en œuvre concrète (configuration, code, intégration)",
             "Difficulté rencontrée et solution", "Bonnes pratiques ou limites"],
            [skill, a.keyword]))
        if len([s for s in slots if s.kind == "skill_in_context"]) >= 3:
            break
    core = relevant_skill(None, profile, position, used_skills)
    if core:
        used_skills.add(norm_key(core))
        slots.append(Slot(
            "TECHNICAL", "concept",
            f"Question de connaissance sur « {clean_skill(core)} » adaptée à un profil {level} "
            f"(notion fondamentale utile au poste, pas de question piège).",
            f"Compétence déclarée dans le CV : {core}.", f"Connaissances – {clean_skill(core)}",
            f"Pouvez-vous expliquer une notion clé de {clean_skill(core)} que vous utilisez régulièrement, "
            "et illustrer son intérêt par un exemple ?",
            ["Définition juste de la notion", "Fonctionnement ou mécanisme", "Exemple concret d'utilisation",
             "Avantages et limites"],
            [clean_skill(core)]))
    if len(ranked) > 1:
        a = ranked[1]
        slots.append(Slot(
            "TECHNICAL", "problem_solving",
            f"Question sur un problème technique (bug, performance, sécurité, intégration) résolu pendant {a.label}. "
            f"Citer explicitement « {a.keyword} ».",
            a.facts, f"Résolution de problème – {a.keyword}",
            f"Quel problème technique avez-vous dû résoudre pendant {a.label}, et quelle démarche avez-vous suivie ?",
            ["Description précise du problème", "Démarche de diagnostic", "Solution mise en place et justification",
             "Vérification du résultat"],
            [a.keyword]))
    quality_anchor = next((a for a in anchors if any(w in _k(a.text) for w in ("test", "swagger", "postman", "documentation"))), None)
    if quality_anchor:
        slots.append(Slot(
            "TECHNICAL", "quality",
            f"Question sur les tests et la documentation des API pendant {quality_anchor.label}. "
            f"Citer explicitement « {quality_anchor.keyword} ».",
            quality_anchor.facts, f"Tests et documentation – {quality_anchor.keyword}",
            f"Comment avez-vous testé et documenté votre travail pendant {quality_anchor.label} ?",
            ["Types de tests réalisés", "Outils utilisés et leur intérêt", "Documentation produite",
             "Impact sur la qualité du livrable"],
            [quality_anchor.keyword]))
    fullstack_anchor = next((a for a in anchors if any(w in _k(a.text) for w in DOMAIN_KEYWORDS["frontend"])
                             and any(w in _k(a.text) for w in ("spring", "api", "node", "django", "php"))), None)
    if fullstack_anchor:
        slots.append(Slot(
            "TECHNICAL", "frontend_backend",
            f"Question sur l'organisation du développement frontend et backend dans {fullstack_anchor.label}. "
            f"Citer explicitement « {fullstack_anchor.keyword} ».",
            fullstack_anchor.facts, f"Frontend / backend – {fullstack_anchor.keyword}",
            f"Comment avez-vous organisé le développement du frontend et du backend dans {fullstack_anchor.label} ?",
            ["Découpage des responsabilités", "Contrat d'API entre les deux parties", "Gestion de l'authentification",
             "Outils de coordination et de test"],
            [fullstack_anchor.keyword]))
    domains = position_domains(position)
    scenario = {
        "backend": "concevoir et sécuriser une API REST pour une nouvelle fonctionnalité",
        "frontend": "concevoir une interface performante et accessible pour une nouvelle fonctionnalité",
        "mobile": "concevoir une fonctionnalité mobile fonctionnant aussi hors connexion",
        "data": "intégrer un modèle d'IA dans une application existante de façon fiable",
        "devops": "mettre en place le déploiement automatisé d'une application",
    }[domains[0]]
    slots.append(Slot(
        "TECHNICAL", "scenario",
        f"Question de mise en situation adaptée au poste et à un profil {level} : {scenario}. "
        "Le candidat doit pouvoir s'appuyer sur les technologies de son CV.",
        f"Compétences du CV : {', '.join(clean_skill(s) for s in profile.skills[:15])}.", "Mise en situation",
        f"Si vous deviez {scenario}, comment procéderiez-vous, étape par étape ?",
        ["Analyse du besoin", "Choix techniques justifiés", "Étapes de réalisation", "Tests et sécurité"]))
    return slots


def build_plan(profile: CvProfile, interview_type: str, position: str, count: int) -> tuple[list[Slot], str]:
    anchors = build_anchors(profile, position)
    level = candidate_level(profile)
    hr = _hr_slots(profile, position, anchors)
    tech = _tech_slots(profile, position, anchors, level)
    if interview_type == "HR":
        pool = hr
    elif interview_type == "TECHNICAL":
        pool = tech
    else:
        # Mixte : ouverture RH, puis alternance technique / RH
        pool = [hr[0]]
        rest_hr, rest_tech = hr[1:], tech
        while rest_hr or rest_tech:
            if rest_tech:
                pool.append(rest_tech.pop(0))
            if rest_hr:
                pool.append(rest_hr.pop(0))
    if len(pool) < count:
        # Plus de questions demandées que d'emplacements distincts : on complète avec l'autre catégorie
        extra = tech if interview_type == "HR" else hr
        pool = pool + [s for s in extra if s not in pool]
    return pool[:count], level


def slot_prompt_block(index: int, slot: Slot) -> str:
    category = "RH / comportementale" if slot.category == "HR" else "technique"
    return (f"Emplacement {index} — catégorie {category} — {slot.instruction}\n"
            f"   Faits du CV utilisables : {slot.facts}")


# ---------------------------------------------------------------- contrôle des questions produites par le LLM


def tech_vocabulary(profile: CvProfile) -> set[str]:
    vocab = set()
    for s in profile.skills + [t for e in profile.experiences for t in e.technologies] + \
            [t for p in profile.projects for t in p.technologies]:
        key = norm_key(clean_skill(s))
        if 2 <= len(key) <= 30:
            vocab.add(key)
    vocab |= {"docker", "kubernetes", "agile", "scrum", "devops", "spring", "java", "sql", "api", "jwt", "react"}
    return vocab


def mentions(text: str, word: str) -> bool:
    if not word:
        return True
    return norm_key(word) in norm_key(text)


def similar(a: str, b: str) -> bool:
    ta = set(re.findall(r"[a-z]{4,}", strip_accents(a).lower()))
    tb = set(re.findall(r"[a-z]{4,}", strip_accents(b).lower()))
    if not ta or not tb:
        return False
    return len(ta & tb) / len(ta | tb) > 0.6


def clean_points(points: list[str], slot: Slot, vocab: set[str]) -> list[str]:
    out = []
    facts_key = norm_key(slot.facts)
    for p in points:
        p = re.sub(r"\s+", " ", p).strip(" -•.")
        if not p or len(p) > 160:
            continue
        if slot.category == "HR":
            # Une question RH ne doit pas exiger de technologies absentes des faits de l'emplacement
            key = norm_key(p)
            if any(re.search(rf"(?<![a-z]){re.escape(v)}(?![a-z])", key) and v not in facts_key for v in vocab):
                continue
        out.append(p)
    return out[:5]


# Mots qui doivent apparaître dans une question RH pour qu'elle traite bien le thème de son emplacement
# (évite par exemple deux questions de motivation quand la première devait être la présentation).
THEME_WORDS = {
    "presentation": ("present", "parcours", "vous-meme", "decri"),
    "motivation": ("motiv", "interess", "attir", "pourquoi", "envie", "choisi"),
    "experience_role": ("role", "mission", "responsabilit", "stage", "experience", "decri"),
    "challenge": ("difficult", "defi", "probleme", "obstacle", "surmont", "situation"),
    "teamwork": ("equipe", "collabor", "collegue", "ensemble"),
    "qualities": ("qualit", "point fort", "atout", "defaut", "force", "progres"),
    "career": ("projet professionnel", " ans", "avenir", "evolu", "carriere", "voyez", "objectif"),
    "learning": ("appren", "nouvelle", "formation", "autoform", "decouv"),
    "interests": ("interet", "passion", "loisir", "temps libre", "activite", "photograph", "sport"),
    "pressure": ("pression", "stress", "delai", "urgence", "charge"),
}


def matches_theme(text: str, kind: str) -> bool:
    """Une question RH doit contenir au moins un mot de son thème (les questions techniques ne sont pas filtrées ici)."""
    words = THEME_WORDS.get(kind)
    if not words:
        return True
    key = strip_accents(text).lower()
    return any(w in key for w in words)
