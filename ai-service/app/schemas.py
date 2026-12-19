"""Modèles de données échangés avec le backend Spring Boot (JSON en camelCase)."""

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


class Education(CamelModel):
    degree: str = ""
    institution: str = ""
    period: str = ""


class Project(CamelModel):
    name: str = ""
    description: str = ""
    technologies: list[str] = Field(default_factory=list)


class CvProfile(CamelModel):
    skills: list[str] = Field(default_factory=list)
    experiences: list[Experience] = Field(default_factory=list)
    education: list[Education] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)


# ---------------------------------------------------------------- questions

InterviewType = Literal["TECHNICAL", "HR", "MIXED"]


class GenerateQuestionsRequest(CamelModel):
    profile: CvProfile
    interview_type: InterviewType
    target_position: str = Field(min_length=1, max_length=150)
    question_count: int = Field(ge=1, le=20)


class GeneratedQuestion(CamelModel):
    question_text: str = Field(min_length=5)
    expected_points: list[str] = Field(default_factory=list)


class GenerateQuestionsResponse(CamelModel):
    questions: list[GeneratedQuestion]


# ---------------------------------------------------------------- évaluation

class EvaluateAnswerRequest(CamelModel):
    interview_type: InterviewType
    target_position: str
    question_text: str
    expected_points: list[str] = Field(default_factory=list)
    answer: str


class EvaluateAnswerResponse(CamelModel):
    relevance: int = Field(ge=0, le=10)
    accuracy: int = Field(ge=0, le=10)
    completeness: int = Field(ge=0, le=10)
    clarity: int = Field(ge=0, le=10)
    feedback: str = Field(min_length=1)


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


class GenerateReportRequest(CamelModel):
    interview_type: InterviewType
    target_position: str
    global_score: float
    criteria_scores: CriteriaScores
    items: list[ReportItem] = Field(min_length=1)


class GenerateReportResponse(CamelModel):
    strengths: list[str]
    improvements: list[str]
    summary: str = Field(min_length=1)


# ---------------------------------------------------------------- voix

class TranscriptionResponse(CamelModel):
    text: str
