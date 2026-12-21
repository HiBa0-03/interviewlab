from app.cv_parser import detect_section, parse_cv, split_items, split_period
from tests.sample_cv import SAMPLE_CV_TEXT


def test_sections_are_detected_without_ai():
    parsed = parse_cv(SAMPLE_CV_TEXT)
    for section in ("skills", "languages", "interests", "summary", "education", "experience", "projects"):
        assert section in parsed.sections_found
    assert parsed.needs_ai == []


def test_skills_keep_wrapped_lines_and_groups():
    parsed = parse_cv(SAMPLE_CV_TEXT)
    assert "Spring Security" in parsed.skills  # « Spring » + « Security » sur deux lignes
    assert "Python (notions)" in parsed.skills
    categories = [g["category"] for g in parsed.skill_groups]
    assert categories == ["Langages", "Backend", "Frontend", "Outils"]


def test_name_and_headline_are_not_taken_as_interests():
    parsed = parse_cv(SAMPLE_CV_TEXT)
    assert parsed.name == "Sara Bennani"
    assert parsed.interests == ["Photographie", "Course à pied"]
    assert "Full Stack" in parsed.headline


def test_languages_with_levels():
    parsed = parse_cv(SAMPLE_CV_TEXT)
    assert {"language": "Anglais", "level": "intermédiaire (B2)"} in parsed.languages
    assert len(parsed.languages) == 3


def test_experiences_separate_title_company_period_and_technologies():
    exp = parse_cv(SAMPLE_CV_TEXT).experiences
    assert len(exp) == 2
    first = exp[0]
    assert first["company"] == "ACME Logistique"
    assert first["title"] == "Stage en développement informatique"
    assert first["period"] == "Juillet – Août 2025"
    assert "PostgreSQL" in first["technologies"] and "JWT" in first["technologies"]
    # La puce coupée sur deux lignes est recollée, sans mélange avec les dates ou les technologies
    assert any("tests des API avec Postman" in a for a in first["achievements"])
    assert exp[1]["period"] == "2024 · 1 mois"


def test_projects_without_dates_are_split():
    projects = parse_cv(SAMPLE_CV_TEXT).projects
    assert [p["name"] for p in projects] == ["Gestion Bibliothèque", "Chatbot Révisions"]
    assert projects[0]["period"] == "2024 – 2025"
    assert "Ollama" in projects[1]["technologies"]


def test_education_entries():
    edu = parse_cv(SAMPLE_CV_TEXT).education
    assert len(edu) == 2
    assert edu[0]["institution"] == "École Exemple, Rabat"
    assert edu[0]["period"] == "2023 – présent"
    assert edu[1]["institution"] == "Lycée Exemple, Rabat"


def test_unstructured_text_is_delegated_to_ai():
    parsed = parse_cv("Jean Dupont développeur Java avec trois ans d'expérience chez ACME et un master.")
    assert parsed.needs_ai == ["all"]


def test_helpers():
    assert detect_section("EXPÉRIENCE PROFESSIONNELLE") == "experience"
    assert detect_section("Outils et technologies : Java, Spring") is None
    assert split_items("Java, Ollama (Llama 3.2, local), Git") == ["Java", "Ollama (Llama 3.2, local)", "Git"]
    assert split_period("OCP – Stage 2026 · 2 mois") == ("OCP – Stage", "2026 · 2 mois")


def test_ocr_noisy_headings_are_still_detected():
    from app.cv_parser import detect_section

    assert detect_section("CENTRES D?INTERET") == "interests"
    assert detect_section("CENTRES D INTÉRÊT") == "interests"
    assert detect_section("EXPÉRIENCES PROFESSIONNELLES") == "experience"
    # Une phrase ordinaire n'est pas un titre.
    assert detect_section("J'aime la photographie et la course") is None
