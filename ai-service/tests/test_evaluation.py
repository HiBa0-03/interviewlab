from app.evaluation import check_report, classify_answer, factual_summary, finalize_evaluation, score_level
from app.interview_plan import build_plan
from app.cv_parser import parse_cv
from app.schemas import CvProfile, GenerateReportRequest, LlmEvaluation, LlmReport
from tests.sample_cv import SAMPLE_CV_TEXT


def test_non_answers_are_detected():
    assert classify_answer("je sais pas", False) == "NO_ANSWER"
    assert classify_answer("bon je sais pas\non passe", False) == "NO_ANSWER"
    assert classify_answer("", False) == "NO_ANSWER"
    assert classify_answer("anything", True) == "SKIPPED"
    # Réponse courte mais réelle : elle doit être évaluée, pas rejetée
    assert classify_answer("L'écoute attentive des idées de l'équipe.", False) == "ANSWERED"
    assert classify_answer("Je ne sais pas tout, mais j'ai sécurisé l'API avec JWT et des filtres Spring Security "
                           "pendant mon stage, en testant chaque route avec Postman.", False) == "ANSWERED"


def test_completeness_follows_relevance():
    result = finalize_evaluation(LlmEvaluation(relevance=1, accuracy=5, completeness=8, clarity=6, feedback="x"))
    assert result.completeness == 3


def _report_request(score: float) -> GenerateReportRequest:
    return GenerateReportRequest(
        interview_type="HR", target_position="Développeur backend", global_score=score,
        criteria_scores={"relevance": score, "accuracy": score, "completeness": score, "clarity": score},
        items=[{"questionText": "Parlez-moi de votre stage chez ACME.", "answer": "J'ai développé une API.",
                "scoreGlobal": score, "feedback": "ok", "category": "HR"}],
    )


def test_flattering_summary_with_low_score_is_rejected():
    req = _report_request(1.0)
    report = LlmReport(summary="Le candidat possède une compréhension approfondie de Spring Security.",
                       strengths=["Travail en mode Agile et DevOps", "J'ai une bonne expérience"],
                       improvements=["Préparer des exemples concrets", "Structurer les réponses"])
    cleaned, problems = check_report(report, req)
    assert problems  # ton incohérent + technologie jamais évoquée
    assert cleaned.strengths == []  # Agile/DevOps absents des réponses ; première personne refusée


def test_factual_summary_reflects_score():
    text = factual_summary(_report_request(1.0))
    assert "1.0/10" in text and "insuffisant" in text
    assert score_level(8.2) == "Très bon"


def test_hr_plan_is_anchored_in_cv_and_behavioral():
    profile = CvProfile.model_validate(parse_cv(SAMPLE_CV_TEXT).to_profile())
    slots, level = build_plan(profile, "HR", "Développeur Backend Spring Boot", 8)
    assert level == "junior"
    assert len(slots) == 8 and all(s.category == "HR" for s in slots)
    texts = " ".join(s.template_question for s in slots)
    assert "ACME" in texts  # expérience réelle citée
    assert len({s.kind for s in slots}) == 8  # pas de doublon


def test_technical_plan_targets_position_skills():
    profile = CvProfile.model_validate(parse_cv(SAMPLE_CV_TEXT).to_profile())
    slots, _ = build_plan(profile, "TECHNICAL", "Développeur Backend Spring Boot", 6)
    assert all(s.category == "TECHNICAL" for s in slots)
    focus = " ".join(s.focus for s in slots)
    assert "Spring" in focus
    assert "Docker" not in focus  # compétence en « notions » : pas de question approfondie


def test_mixed_plan_alternates():
    profile = CvProfile.model_validate(parse_cv(SAMPLE_CV_TEXT).to_profile())
    slots, _ = build_plan(profile, "MIXED", "Développeur Full Stack", 6)
    cats = [s.category for s in slots]
    assert cats[0] == "HR" and "TECHNICAL" in cats and cats.count("HR") >= 2


def test_recommendations_do_not_repeat_improvements():
    from app.evaluation import distinct_recommendations
    from app.schemas import CriteriaScores, GenerateReportRequest, ReportItem

    req = GenerateReportRequest(
        interview_type="HR", target_position="Développeur Java", global_score=4.0,
        criteria_scores=CriteriaScores(relevance=4, accuracy=5, completeness=3, clarity=4),
        items=[ReportItem(question_text="Q", answer="Parce que j'aime le backend.", score_global=3, feedback="f"),
               ReportItem(question_text="Q2", answer="", score_global=0, feedback="f", skipped=True)],
    )
    improvements = ["Il serait utile de fournir plus de détails sur son expérience de stage chez ACME."]
    recs = distinct_recommendations(
        ["Il serait utile pour le candidat de fournir plus de détails sur son expérience de stage chez ACME."],
        improvements, req)
    assert all("ACME" not in r for r in recs)
    assert any("STAR" in r for r in recs)  # complétude = critère le plus faible
    assert any("passée" in r for r in recs)
    assert 3 <= len(recs) <= 5


def test_polish_question_fixes_common_mistakes():
    from app.main import polish_question

    assert polish_question("Pourrait-vous me présenter votre parcours?") == "Pourriez-vous me présenter votre parcours ?"
    assert polish_question("question 2 : peux-vous décrire votre stage") == "Pouvez-vous décrire votre stage ?"


def test_polish_question_fixes_reflexive_pronoun():
    from app.main import polish_question

    assert polish_question("Pourriez-vous se présenter ?") == "Pourriez-vous vous présenter ?"


def test_clear_communication_claim_rejected_when_clarity_is_low():
    from app.schemas import CriteriaScores, ReportItem

    req = GenerateReportRequest(
        interview_type="MIXED", target_position="Développeuse", global_score=2.6,
        criteria_scores=CriteriaScores(relevance=3, accuracy=2.8, completeness=2.3, clarity=2.3),
        items=[ReportItem(question_text="Q", answer="Parce que j'aime le backend.", score_global=2.6, feedback="f")],
    )
    report = LlmReport(summary="Sa communication était claire mais ses réponses manquaient de précision.",
                       strengths=[], improvements=["Développer les réponses."],
                       communication_assessment="Le candidat s'exprime clairement.")
    cleaned, problems = check_report(report, req)
    assert any("claire" in p for p in problems)
    assert cleaned.communication_assessment == ""
    ok = LlmReport(summary="La communication manquait de clarté et de structure.", strengths=[], improvements=["x"])
    assert check_report(ok, req)[1] == []


def test_no_technical_assessment_for_hr_only_interview():
    from app.schemas import CriteriaScores, ReportItem

    req = GenerateReportRequest(
        interview_type="HR", target_position="Développeur", global_score=5.7,
        criteria_scores=CriteriaScores(relevance=6, accuracy=6, completeness=5, clarity=6),
        items=[ReportItem(question_text="Q", answer="Stage chez ACME avec Spring Boot.", score_global=5.7,
                          feedback="f", category="HR")],
    )
    report = LlmReport(summary="Réponses correctes mais peu détaillées.", strengths=[], improvements=["x"],
                       technical_assessment="Compréhension de Spring Boot.", behavioral_assessment="Travail en équipe.")
    cleaned, _ = check_report(report, req)
    assert cleaned.technical_assessment == ""
    assert cleaned.behavioral_assessment == "Travail en équipe."


def test_hr_question_must_match_its_slot_theme():
    from app.interview_plan import matches_theme

    assert not matches_theme("Pourquoi est-ce que vous vous intéressez au poste de développeuse ?", "presentation")
    assert matches_theme("Pourriez-vous me présenter votre parcours ?", "presentation")
    assert matches_theme("Qu'est-ce qui vous motive dans ce poste ?", "motivation")
    assert matches_theme("Comment avez-vous sécurisé l'API ?", "architecture")  # technique : non filtré
