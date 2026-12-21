"""Modèles de données échangés avec le backend Spring Boot (JSON en camelCase).

V2 : tous les nouveaux champs ont une valeur par défaut, si bien que les profils et requêtes de la V1
restent valides (compatibilité ascendante avec les données déjà enregistrées).
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# ---------------------------------------------------------------- profil du CV

class Experience(CamelModel):
    title: str = ""
    company: str = ""
    period: str = ""
    description: str = ""
    achievements: list[str] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)


class Education(CamelModel):
    degree: str = ""
    institution: str = ""
    period: str = ""
    details: str = ""


class Project(CamelModel):
    name: str = ""
    description: str = ""
    period: str = ""
    achievements: list[str] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)


class SkillGroup(CamelModel):
    category: str = ""
    items: list[str] = Field(default_factory=list)


class Language(CamelModel):
    language: str = ""
    level: str = ""


class CvProfile(CamelModel):
    headline: str = ""
    summary: str = ""
    skills: list[str] = Field(default_factory=list)
    skill_groups: list[SkillGroup] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    experiences: list[Experience] = Field(default_factory=list)
    education: list[Education] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)
    languages: list[Language] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)


class LlmCvSections(CamelModel):
    """Ce que le LLM doit structurer quand les règles n'y suffisent pas (sortie volontairement réduite)."""
    skills: list[str] = Field(default_factory=list)
    experiences: list[Experience] = Field(default_factory=list)
    education: list[Education] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)
    languages: list[Language] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)


class CvAnalysis(CamelModel):
    """Résultat de /cv/extract et /cv/structure : profil + informations de traitement."""
    profile: CvProfile
    method: str  # TEXT | OCR, suffixé de _AI si le LLM a complété des rubriques
    needs_ai: list[str] = Field(default_factory=list)
    sections_found: list[str] = Field(default_factory=list)
    text: str = ""
    duration_ms: int = 0


class StructureCvRequest(CamelModel):
    text: str = Field(min_length=1, max_length=20000)
    profile: CvProfile = Field(default_factory=CvProfile)
    needs_ai: list[str] = Field(default_factory=lambda: ["all"])
    method: str = "TEXT"


# ---------------------------------------------------------------- questions

InterviewType = Literal["TECHNICAL", "HR", "MIXED"]
QuestionCategory = Literal["HR", "TECHNICAL"]


class GenerateQuestionsRequest(CamelModel):
    profile: CvProfile
    interview_type: InterviewType
    target_position: str = Field(min_length=1, max_length=150)
    question_count: int = Field(ge=1, le=20)


class GeneratedQuestion(CamelModel):
    question_text: str = Field(min_length=5)
    expected_points: list[str] = Field(default_factory=list)
    category: QuestionCategory = "HR"
    focus: str = ""


class GenerateQuestionsResponse(CamelModel):
    questions: list[GeneratedQuestion]


class LlmQuestion(CamelModel):
    slot: int
    question_text: str
    expected_points: list[str] = Field(default_factory=list)


class LlmQuestions(CamelModel):
    questions: list[LlmQuestion]


# ---------------------------------------------------------------- évaluation

class EvaluateAnswerRequest(CamelModel):
    interview_type: InterviewType
    target_position: str
    question_text: str
    expected_points: list[str] = Field(default_factory=list)
    answer: str = ""
    category: QuestionCategory | None = None
    focus: str = ""
    mode: Literal["VOICE", "TEXT"] = "TEXT"
    skipped: bool = False


class CriteriaJustification(CamelModel):
    relevance: str = ""
    accuracy: str = ""
    completeness: str = ""
    clarity: str = ""


class LlmEvaluation(CamelModel):
    """Sortie demandée au LLM pour une réponse réelle."""
    relevance: int = Field(ge=0, le=10)
    accuracy: int = Field(ge=0, le=10)
    completeness: int = Field(ge=0, le=10)
    clarity: int = Field(ge=0, le=10)
    justification: CriteriaJustification = Field(default_factory=CriteriaJustification)
    covered_points: list[str] = Field(default_factory=list)
    missing_points: list[str] = Field(default_factory=list)
    feedback: str = Field(min_length=1)
    improved_answer: str = ""
    advice: str = ""


class LlmCoaching(CamelModel):
    """Sortie demandée au LLM quand il n'y a pas de vraie réponse (question passée, « je ne sais pas »)."""
    missing_points: list[str] = Field(default_factory=list)
    improved_answer: str = ""
    advice: str = ""


AnswerQuality = Literal["NO_ANSWER", "SKIPPED", "ANSWERED"]


class EvaluateAnswerResponse(CamelModel):
    relevance: int = Field(ge=0, le=10)
    accuracy: int = Field(ge=0, le=10)
    completeness: int = Field(ge=0, le=10)
    clarity: int = Field(ge=0, le=10)
    feedback: str = Field(min_length=1)
    justification: CriteriaJustification = Field(default_factory=CriteriaJustification)
    covered_points: list[str] = Field(default_factory=list)
    missing_points: list[str] = Field(default_factory=list)
    improved_answer: str = ""
    advice: str = ""
    answer_quality: AnswerQuality = "ANSWERED"


# ---------------------------------------------------------------- rapport

class CriteriaScores(CamelModel):
    relevance: float
    accuracy: float
    completeness: float
    clarity: float


class ReportItem(CamelModel):
    question_text: str
    answer: str
    score_global: float
    feedback: str
    category: QuestionCategory | None = None
    skipped: bool = False
    scores: CriteriaScores | None = None
    covered_points: list[str] = Field(default_factory=list)
    missing_points: list[str] = Field(default_factory=list)


class GenerateReportRequest(CamelModel):
    interview_type: InterviewType
    target_position: str
    global_score: float
    criteria_scores: CriteriaScores
    items: list[ReportItem] = Field(min_length=1)
    technical_score: float | None = None
    behavioral_score: float | None = None
    voice_answers: int = 0


class LlmReport(CamelModel):
    summary: str = Field(min_length=1)
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)
    technical_assessment: str = ""
    behavioral_assessment: str = ""
    communication_assessment: str = ""
    recommendations: list[str] = Field(default_factory=list)


class GenerateReportResponse(CamelModel):
    strengths: list[str]
    improvements: list[str]
    summary: str = Field(min_length=1)
    technical_assessment: str = ""
    behavioral_assessment: str = ""
    communication_assessment: str = ""
    recommendations: list[str] = Field(default_factory=list)
    level: str = ""
    consistency_warnings: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------- voix

class TranscriptionResponse(CamelModel):
    text: str
