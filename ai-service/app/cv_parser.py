"""Analyse d'un CV par règles, à partir du texte extrait du PDF (sans appel au modèle d'IA).

Pourquoi : la V1 envoyait tout le CV au LLM local (2 à 4 minutes sur CPU) et le modèle perdait ou mélangeait
des informations (dates, technologies, centres d'intérêt...). La plupart des CV suivent pourtant une structure
classique : des rubriques titrées (Compétences, Expériences, Formation, Projets, Langues...), des lignes d'en-tête
avec une période, des puces et une ligne « Outils et technologies : ... ».

Ce module découpe le texte en rubriques et structure chacune d'elles. Il indique aussi les rubriques qu'il n'a
pas su structurer : seules celles-ci sont confiées au LLM (voir main.py), ce qui réduit fortement le temps
d'analyse tout en conservant fidèlement les informations du CV.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

# ---------------------------------------------------------------- normalisation


def strip_accents(value: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", value) if unicodedata.category(c) != "Mn")


def norm_key(value: str) -> str:
    """Clé de comparaison : minuscules, sans accents, apostrophes et espaces normalisés, sans ponctuation finale."""
    v = strip_accents(value).lower()
    v = v.replace("’", "'").replace("`", "'").replace("´", "'")
    v = re.sub(r"[\s\u00a0]+", " ", v).strip()
    v = v.strip(" :.-–—|•*")
    return v


def clean_spaces(value: str) -> str:
    return re.sub(r"[ \t\u00a0]+", " ", value).strip()


# ---------------------------------------------------------------- rubriques

SECTION_ALIASES: dict[str, list[str]] = {
    "contact": ["contact", "contacts", "coordonnees", "informations personnelles", "infos personnelles",
                "informations", "me contacter"],
    "summary": ["profil", "profil professionnel", "a propos", "a propos de moi", "resume", "objectif",
                "objectif professionnel", "summary", "about", "about me", "profile", "presentation",
                "qui suis-je"],
    "skills": ["competences", "competences techniques", "competences informatiques", "competences cles",
               "skills", "technical skills", "hard skills", "savoir-faire", "technologies",
               "stack technique", "outils et technologies", "connaissances techniques", "expertise",
               "competences professionnelles", "informatique"],
    "soft_skills": ["soft skills", "qualites", "savoir-etre", "savoir etre", "competences personnelles",
                    "competences comportementales", "atouts", "qualites personnelles", "points forts"],
    "experience": ["experience", "experiences", "experience professionnelle", "experiences professionnelles",
                   "parcours professionnel", "stages", "stages et experiences", "experiences et stages",
                   "work experience", "professional experience", "experience pro", "emplois",
                   "historique professionnel"],
    "education": ["formation", "formations", "education", "parcours academique", "diplomes", "etudes",
                  "cursus", "formation academique", "parcours scolaire", "diplomes et formations",
                  "formations et diplomes", "academic background"],
    "projects": ["projets", "projet", "projets academiques", "projets personnels",
                 "projets academiques et personnels", "projets personnels et academiques", "projects",
                 "realisations", "projets realises", "principaux projets", "academic projects",
                 "personal projects"],
    "languages": ["langues", "langue", "languages", "competences linguistiques", "langues parlees"],
    "interests": ["centres d'interet", "centres d'interets", "centre d'interet", "centres d interet",
                  "loisirs", "hobbies", "interets", "activites", "activites extra-professionnelles",
                  "activites extra-scolaires", "vie associative", "interests", "passions",
                  "loisirs et centres d'interet", "centres d'interet et loisirs"],
    "certifications": ["certifications", "certification", "certificats", "attestations",
                       "certifications et formations", "licences et certifications"],
    "other": ["permis", "permis de conduire", "references", "divers", "informations complementaires",
              "distinctions", "prix", "benevolat", "engagements", "publications"],
}

_ALIAS_TO_SECTION = {alias: name for name, aliases in SECTION_ALIASES.items() for alias in aliases}


def _letters_key(value: str) -> str:
    """Lettres seulement : rend la détection des titres robuste aux apostrophes et accents mal lus par l'OCR."""
    return re.sub(r"[^a-z]", "", strip_accents(value).lower())


_LETTERS_TO_SECTION = {_letters_key(alias): name for alias, name in _ALIAS_TO_SECTION.items() if len(_letters_key(alias)) >= 5}

BULLET_CHARS = "•●▪▫◦‣∙·*–—-➢➤►▶✓✔→\uf0b7\uf0a7\uf076\uf0d8"
BULLET_RE = re.compile(rf"^\s*[{re.escape(BULLET_CHARS)}]\s+")
TECH_LINE_RE = re.compile(
    r"^\s*(outils et technologies|technologies utilis[ée]es|technologies|environnement technique|"
    r"environnement|stack technique|stack|outils|tech(?:nos)?|mots[- ]cl[ée]s|comp[ée]tences mobilis[ée]es)\s*:\s*",
    re.IGNORECASE,
)

MONTH = (r"(?:janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|"
         r"oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?|jan(?:uary)?|feb(?:ruary)?|march|april|may|june|"
         r"july|aug(?:ust)?|september|october|november|december)\.?")
YEAR = r"(?:19|20)\d{2}"
DATE = rf"(?:(?:{MONTH}\s+)?{YEAR}|(?:0?[1-9]|1[0-2])\s*/\s*{YEAR}|{MONTH})"
END = rf"(?:{DATE}|pr[ée]sent|aujourd'hui|aujourd’hui|en cours|actuellement|actuel|now|present|current)"
DURATION = r"(?:\s*[·•,(\-–]\s*\d+\s*(?:mois|ans?|semaines?|months?|years?|weeks?)\s*\)?)"
PERIOD = rf"(?:(?:de\s+|depuis\s+)?{DATE}(?:\s*(?:[-–—]|à|au|to|jusqu'à)\s*{END})?{DURATION}?)"
PERIOD_AT_END_RE = re.compile(rf"(?:^|[\s,(|–—-])({PERIOD})\s*\)?\s*$", re.IGNORECASE)
HAS_YEAR_RE = re.compile(rf"\b{YEAR}\b|\b(?:pr[ée]sent|aujourd'hui|en cours)\b", re.IGNORECASE)

ROLE_WORDS = ("stage", "stagiaire", "developpeu", "developer", "ingenieur", "engineer", "intern", "alternan",
              "apprenti", "chef", "consultant", "analyste", "analyst", "technicien", "assistant", "responsable",
              "manager", "freelance", "designer", "architecte", "administrateur", "charge", "chargee",
              "directeur", "directrice", "coordinat", "formateur", "formatrice", "enseignant", "vendeu",
              "conseill", "employe", "agent", "operateur", "data scientist", "devops", "tech lead",
              "full stack", "fullstack", "backend", "frontend", "scrum", "product owner", "benevole", "job")
DEGREE_WORDS = ("cycle", "ingenieur", "master", "licence", "bachelor", "baccalaureat", "bac ", "bac+", "dut",
                "bts", "deug", "deust", "diplome", "doctorat", "phd", "classes preparatoires", "classe preparatoire",
                "prepa", "formation", "mba", "certificat", "mastere", "cpge", "tronc commun", "dts", "bachelier")
SCHOOL_WORDS = ("ecole", "universite", "university", "lycee", "institut", "faculte", "college", "academy",
                "academie", "centre", "school", "emsi", "ensa", "ensias", "encg", "est ", "fst", "insa", "iut")

NAME_STOPWORDS = {"curriculum", "vitae", "cv", "profil", "contact", "competences", "formation", "experience"}


def detect_section(line: str) -> str | None:
    """Renvoie le nom de rubrique si la ligne est un titre de rubrique."""
    raw = line.strip()
    if not raw or len(raw) > 60:
        return None
    # « Titre : contenu » n'est pas un titre de rubrique (ex. « Outils et technologies : Java, ... »).
    if ":" in raw and raw.split(":", 1)[1].strip():
        return None
    key = norm_key(raw)
    if key in _ALIAS_TO_SECTION:
        return _ALIAS_TO_SECTION[key]
    letters_key = _letters_key(raw)
    if letters_key in _LETTERS_TO_SECTION and len(key.split()) <= 5:
        return _LETTERS_TO_SECTION[letters_key]
    words = key.split()
    if len(words) <= 5:
        letters = [c for c in raw if c.isalpha()]
        upper = bool(letters) and sum(c.isupper() for c in letters) / len(letters) > 0.8
        for alias, name in _ALIAS_TO_SECTION.items():
            if key.startswith(alias + " ") and upper:
                return name
    return None


# ---------------------------------------------------------------- structures


@dataclass
class ParsedCv:
    name: str = ""
    headline: str = ""
    summary: str = ""
    skills: list[str] = field(default_factory=list)
    skill_groups: list[dict] = field(default_factory=list)
    soft_skills: list[str] = field(default_factory=list)
    experiences: list[dict] = field(default_factory=list)
    education: list[dict] = field(default_factory=list)
    projects: list[dict] = field(default_factory=list)
    languages: list[dict] = field(default_factory=list)
    interests: list[str] = field(default_factory=list)
    certifications: list[str] = field(default_factory=list)
    sections_found: list[str] = field(default_factory=list)
    # Rubriques présentes dans le CV mais non structurées par les règles : à confier au LLM
    needs_ai: list[str] = field(default_factory=list)
    section_texts: dict[str, str] = field(default_factory=dict)

    def to_profile(self) -> dict:
        return {
            "headline": self.headline,
            "summary": self.summary,
            "skills": self.skills,
            "skillGroups": self.skill_groups,
            "softSkills": self.soft_skills,
            "experiences": self.experiences,
            "education": self.education,
            "projects": self.projects,
            "languages": self.languages,
            "interests": self.interests,
            "certifications": self.certifications,
        }


# ---------------------------------------------------------------- utilitaires de découpage


def split_items(text: str) -> list[str]:
    """Découpe « a, b (c, d), e ; f • g » en éléments, sans couper à l'intérieur des parenthèses."""
    items, depth, current = [], 0, []
    for ch in text:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        if depth == 0 and ch in ",;•|·●▪\n":
            items.append("".join(current))
            current = []
        else:
            current.append(ch)
    items.append("".join(current))
    out = []
    for item in items:
        item = clean_spaces(BULLET_RE.sub("", item)).strip(" .-–—:")
        if item and len(item) <= 80:
            out.append(item)
    return out


def dedupe(values: list[str]) -> list[str]:
    seen, out = set(), []
    for v in values:
        k = norm_key(re.sub(r"\(.*?\)", "", v)) or norm_key(v)
        if k and k not in seen:
            seen.add(k)
            out.append(v)
    return out


def is_bullet(line: str) -> bool:
    return bool(BULLET_RE.match(line))


def strip_bullet(line: str) -> str:
    return clean_spaces(BULLET_RE.sub("", line, count=1))


def ends_open(text: str) -> bool:
    """Le texte semble se poursuivre à la ligne suivante."""
    t = text.rstrip()
    return bool(t) and (t[-1] in ",-–/&(" or t.endswith(" et") or t.endswith(" de") or t.endswith(" des")
                        or t.endswith(" à") or t.endswith(" la") or t.endswith(" le") or t.endswith(" du"))


def starts_lower(text: str) -> bool:
    t = text.lstrip()
    return bool(t) and (t[0].islower() or t[0] in "(")


def split_period(line: str) -> tuple[str, str]:
    """« Titre – Entreprise 2024 – présent » -> (« Titre – Entreprise », « 2024 – présent »)."""
    m = PERIOD_AT_END_RE.search(line)
    if not m:
        return line.strip(), ""
    period = clean_spaces(m.group(1)).strip(" ()")
    head = line[: m.start(1)].rstrip(" ,|–—-(")
    return head.strip(), period


def split_parts(head: str) -> list[str]:
    parts = re.split(r"\s+[–—|]\s+|\s+-\s+|\s+@\s+|\s+chez\s+|\s+at\s+", head)
    return [p.strip(" ,") for p in parts if p.strip(" ,")]


def contains_any(text: str, words: tuple[str, ...]) -> bool:
    k = " " + strip_accents(text).lower() + " "
    return any(w in k for w in words)


# ---------------------------------------------------------------- en-tête (nom, titre)


def _looks_like_name(line: str, strict: bool = True) -> bool:
    words = line.split()
    if not 2 <= len(words) <= 4 or any(ch.isdigit() for ch in line) or "@" in line or ":" in line:
        return False
    if norm_key(line) in _ALIAS_TO_SECTION or any(norm_key(w) in NAME_STOPWORDS for w in words):
        return False
    if not strict:  # confirmé par l'adresse e-mail : la casse importe peu (« Hiba El khayat »)
        return all(re.fullmatch(r"[A-Za-zÀ-ÖØ-öø-ÿ'’\-]+", w) for w in words)
    return all(re.fullmatch(r"[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'’\-]*", w) or w.lower() in {"el", "de", "da", "ben", "ibn", "van", "von", "le", "la"}
               for w in words)


def find_name_index(lines: list[str], email_local: str) -> int | None:
    compact_email = re.sub(r"[^a-z]", "", strip_accents(email_local).lower())
    if compact_email:
        for i, line in enumerate(lines):
            if _looks_like_name(line, strict=False):
                compact = re.sub(r"[^a-z]", "", strip_accents(line).lower())
                tokens = [re.sub(r"[^a-z]", "", strip_accents(w).lower()) for w in line.split()]
                tokens = [t for t in tokens if len(t) >= 3]
                if compact and (compact in compact_email or (tokens and all(t in compact_email for t in tokens))):
                    return i
    for i, line in enumerate(lines[:4]):
        if _looks_like_name(line):
            return i
    return None


# ---------------------------------------------------------------- rubriques simples


def parse_skills(lines: list[str]) -> tuple[list[str], list[dict]]:
    groups: list[dict] = []
    current: dict | None = None
    buffer: list[str] = []

    def flush():
        if current is not None:
            items = dedupe(split_items(" ".join(buffer)))
            if items:
                groups.append({"category": current["category"], "items": items})

    for idx, raw in enumerate(lines):
        line = strip_bullet(raw) if is_bullet(raw) else clean_spaces(raw)
        if not line:
            continue
        inline = re.match(r"^([^:,]{2,40})\s*:\s*(.+)$", line)
        next_line = lines[idx + 1] if idx + 1 < len(lines) else ""
        is_label = (
            "," not in line and len(line) <= 32 and len(line.split()) <= 4
            and not ends_open(buffer[-1] if buffer else "")
            and ("," in next_line or line.endswith(":"))
            and not starts_lower(line)
        )
        if inline:
            flush()
            current = {"category": inline.group(1).strip()}
            buffer = [inline.group(2)]
        elif is_label:
            flush()
            current = {"category": line.rstrip(" :")}
            buffer = []
        else:
            if current is None:
                current = {"category": ""}
            if buffer and buffer[-1].endswith("-") and not buffer[-1].endswith(" -"):
                buffer[-1] = buffer[-1][:-1] + line
            else:
                buffer.append(line)
    flush()

    flat = dedupe([item for g in groups for item in g["items"]])
    if len(groups) == 1 and not groups[0]["category"]:
        groups = []
    return flat, groups


LEVEL_HINTS = ("maternelle", "natif", "native", "bilingue", "courant", "fluent", "intermediaire",
               "intermediate", "debutant", "beginner", "notions", "scolaire", "professionnel", "avance",
               "advanced", "lu", "ecrit", "parle", "a1", "a2", "b1", "b2", "c1", "c2", "toeic", "toefl", "ielts", "delf", "dalf")


def parse_languages(lines: list[str]) -> list[dict]:
    out = []
    for raw in lines:
        line = strip_bullet(raw) if is_bullet(raw) else clean_spaces(raw)
        if not line:
            continue
        candidates = [line] if re.search(r"[:(–—]", line) else split_items(line)
        for item in candidates:
            m = re.match(r"^([A-Za-zÀ-ÿ'’ ]{2,30}?)\s*(?:[:–—-]|\()\s*(.+?)\)?$", item)
            if m:
                language, level = m.group(1).strip(), m.group(2).strip()
                if level.count("(") > level.count(")"):
                    level += ")"
            else:
                language, level = item.strip(), ""
            if len(language.split()) > 3:
                continue
            if out and not m and contains_any(language, LEVEL_HINTS) and not out[-1]["level"]:
                out[-1]["level"] = language
                continue
            out.append({"language": language, "level": level})
    return out


def parse_list(lines: list[str], max_words: int = 10) -> list[str]:
    items: list[str] = []
    for raw in lines:
        line = strip_bullet(raw) if is_bullet(raw) else clean_spaces(raw)
        if not line:
            continue
        if items and starts_lower(line) and not is_bullet(raw):
            items[-1] = f"{items[-1]} {line}"
            continue
        for item in split_items(line):
            if len(item.split()) <= max_words:
                items.append(item)
    return dedupe(items)


# ---------------------------------------------------------------- rubriques à entrées (expériences, projets, formations)


@dataclass
class _Entry:
    header: list[str] = field(default_factory=list)
    bullets: list[str] = field(default_factory=list)
    tech: list[str] = field(default_factory=list)
    last: str = "header"  # header | bullet | tech


def segment_entries(lines: list[str], kind: str) -> list[_Entry]:
    entries: list[_Entry] = []
    cur: _Entry | None = None
    for raw in lines:
        if not raw.strip():
            continue
        line = clean_spaces(raw)
        tech_match = TECH_LINE_RE.match(line)
        if is_bullet(raw):
            if cur is None:
                cur = _Entry()
                entries.append(cur)
            cur.bullets.append(strip_bullet(raw))
            cur.last = "bullet"
            continue
        if tech_match and cur is not None:
            cur.tech.append(line[tech_match.end():])
            cur.last = "tech"
            continue
        if cur is not None:
            # Suite d'une ligne coupée (puce ou ligne d'outils)
            if cur.last == "bullet" and cur.bullets and (starts_lower(line) or ends_open(cur.bullets[-1])):
                cur.bullets[-1] = f"{cur.bullets[-1]} {line}"
                continue
            if cur.last == "tech" and cur.tech and (ends_open(cur.tech[-1]) or starts_lower(line)):
                cur.tech[-1] = f"{cur.tech[-1]} {line}"
                continue
            if cur.last == "header" and cur.header and (starts_lower(line) or ends_open(cur.header[-1])):
                cur.header[-1] = f"{cur.header[-1]} {line}"
                continue
        has_date = bool(HAS_YEAR_RE.search(line)) and bool(PERIOD_AT_END_RE.search(line))
        start_new = (
            cur is None
            or cur.last in ("bullet", "tech")
            or (has_date and cur.header and (kind != "education" or True))
        )
        if kind == "education" and cur is not None and not has_date and cur.last == "header":
            start_new = False
        if start_new:
            cur = _Entry(header=[line])
            entries.append(cur)
        else:
            cur.header.append(line)
            cur.last = "header"
    return entries


def _tech_items(entry: _Entry) -> list[str]:
    return dedupe([item for t in entry.tech for item in split_items(t)])


def build_experience(entry: _Entry) -> dict:
    head, period = split_period(entry.header[0]) if entry.header else ("", "")
    parts = split_parts(head)
    title, company = "", ""
    if len(parts) >= 2:
        role_idx = next((i for i, p in enumerate(parts) if contains_any(p, ROLE_WORDS)), None)
        if role_idx is None:
            title, company = parts[0], " – ".join(parts[1:])
        else:
            title = parts[role_idx]
            company = " – ".join(p for i, p in enumerate(parts) if i != role_idx)
    elif parts:
        title = parts[0]
    extra = entry.header[1:]
    if not period:
        for i, line in enumerate(extra):
            h, p = split_period(line)
            if p:
                period = p
                extra[i] = h
                break
    if not company and extra and len(extra[0]) <= 60 and not contains_any(extra[0], ROLE_WORDS):
        company = extra.pop(0)
    context = " ".join(e for e in extra if e).strip()
    achievements = [b.rstrip(" .") + "." for b in entry.bullets if b.strip()]
    description = context or (achievements[0] if achievements else "")
    return {
        "title": title, "company": company, "period": period, "description": description,
        "achievements": achievements, "technologies": _tech_items(entry),
    }


def build_project(entry: _Entry) -> dict:
    head, period = split_period(entry.header[0]) if entry.header else ("", "")
    parts = split_parts(head)
    name = parts[0] if parts else head
    subtitle = " – ".join(parts[1:])
    extra = [e for e in entry.header[1:] if e]
    description = ". ".join(x.rstrip(" .") for x in [subtitle, *extra] if x).strip()
    achievements = [b.rstrip(" .") + "." for b in entry.bullets if b.strip()]
    if not description and achievements:
        description = achievements[0]
    return {"name": name, "description": description, "period": period,
            "achievements": achievements, "technologies": _tech_items(entry)}


def build_education(entry: _Entry) -> dict:
    head, period = split_period(entry.header[0]) if entry.header else ("", "")
    parts = split_parts(head)
    degree, institution = head, ""
    if len(parts) >= 2:
        school_idx = next((i for i, p in enumerate(parts) if contains_any(p, SCHOOL_WORDS)), None)
        degree_idx = next((i for i, p in enumerate(parts) if contains_any(p, DEGREE_WORDS)), 0)
        if school_idx is not None and school_idx != degree_idx:
            institution = parts[school_idx]
            degree = " – ".join(p for i, p in enumerate(parts) if i != school_idx)
        else:
            degree, institution = parts[0], " – ".join(parts[1:])
    details = []
    for line in entry.header[1:] + entry.bullets:
        h, p = split_period(line)
        if p and not period:
            period, line = p, h
        if not institution and contains_any(line, SCHOOL_WORDS) and len(line) <= 90:
            institution = line
        else:
            details.append(line)
    return {"degree": degree, "institution": institution, "period": period, "details": " ".join(details).strip()}


# ---------------------------------------------------------------- point d'entrée


def parse_cv(text: str) -> ParsedCv:
    raw_lines = [ln.rstrip() for ln in text.replace("\r", "\n").split("\n")]
    lines = [ln for ln in (clean_spaces(x) for x in raw_lines) if ln]

    email = next((m.group(0) for ln in lines for m in [re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", ln)] if m), "")
    name_idx = find_name_index(lines, email.split("@")[0] if email else "")

    # Découpage en rubriques
    sections: dict[str, list[str]] = {}
    order: list[str] = []
    header_lines: list[str] = []
    current = "header"
    for i, line in enumerate(lines):
        if name_idx is not None and i == name_idx:
            current = "header"  # le nom et le titre peuvent apparaître au milieu (CV en colonnes)
            header_lines.append(line)
            continue
        section = detect_section(line)
        if section:
            current = section
            if section not in sections:
                sections[section] = []
                order.append(section)
            continue
        if current == "header":
            header_lines.append(line)
        else:
            sections[current].append(line)

    parsed = ParsedCv(sections_found=order)
    parsed.section_texts = {k: "\n".join(v) for k, v in sections.items()}

    # En-tête : nom, titre (lignes courtes qui suivent le nom)
    if name_idx is not None:
        parsed.name = lines[name_idx]
    headline_lines = [h for h in header_lines if h != parsed.name and "@" not in h and not re.search(r"\d{6,}", h)
                      and not h.lower().startswith(("http", "www", "linkedin", "github"))]
    if headline_lines:
        parsed.headline = " · ".join(headline_lines[:2])[:200]

    if "summary" in sections:
        parsed.summary = clean_spaces(" ".join(sections["summary"]))[:1200]
    if "skills" in sections:
        parsed.skills, parsed.skill_groups = parse_skills(sections["skills"])
    if "soft_skills" in sections:
        parsed.soft_skills = parse_list(sections["soft_skills"], max_words=6)
    if "languages" in sections:
        parsed.languages = parse_languages(sections["languages"])
    if "interests" in sections:
        parsed.interests = parse_list(sections["interests"], max_words=8)
    if "certifications" in sections:
        parsed.certifications = parse_list(sections["certifications"], max_words=16)

    if "experience" in sections:
        parsed.experiences = [e for e in (build_experience(x) for x in segment_entries(sections["experience"], "experience"))
                              if e["title"] or e["company"]]
    if "projects" in sections:
        parsed.projects = [p for p in (build_project(x) for x in segment_entries(sections["projects"], "projects"))
                           if p["name"]]
    if "education" in sections:
        parsed.education = [e for e in (build_education(x) for x in segment_entries(sections["education"], "education"))
                            if e["degree"]]

    # Compétences complétées par les technologies citées dans les expériences et projets
    tech_from_entries = [t for e in parsed.experiences + parsed.projects for t in e.get("technologies", [])]
    if not parsed.skills and tech_from_entries:
        parsed.skills = dedupe(tech_from_entries)

    parsed.needs_ai = _sections_needing_ai(parsed, sections)
    return parsed


def _sections_needing_ai(parsed: ParsedCv, sections: dict[str, list[str]]) -> list[str]:
    """Rubriques présentes dans le texte mais que les règles n'ont pas su structurer de façon fiable."""
    needs = []
    if len(parsed.sections_found) < 2:
        # Mise en page inhabituelle : aucune rubrique reconnue -> tout est confié au LLM
        return ["all"]
    if "experience" in sections and sections["experience"] and (
        not parsed.experiences or any(not e["period"] and not e["company"] for e in parsed.experiences)
    ):
        needs.append("experience")
    if "projects" in sections and sections["projects"] and not parsed.projects:
        needs.append("projects")
    if "education" in sections and sections["education"] and (
        not parsed.education or all(not e["period"] for e in parsed.education)
    ):
        needs.append("education")
    if "skills" not in sections and not parsed.skills:
        needs.append("skills")
    return needs
