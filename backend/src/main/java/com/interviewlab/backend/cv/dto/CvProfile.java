package com.interviewlab.backend.cv.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * Profil structuré extrait du CV par le Service IA.
 * V2 : titre, résumé, groupes de compétences, langues, centres d'intérêt, certifications, missions et
 * technologies par expérience. Les profils V1 déjà enregistrés restent lisibles (champs absents = null).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CvProfile(
        String headline,
        String summary,
        List<String> skills,
        List<SkillGroup> skillGroups,
        List<String> softSkills,
        List<Experience> experiences,
        List<Education> education,
        List<Project> projects,
        List<Language> languages,
        List<String> interests,
        List<String> certifications
) {
    /** Constructeur V1 (compétences, expériences, formations, projets). */
    public CvProfile(List<String> skills, List<Experience> experiences, List<Education> education,
                     List<Project> projects) {
        this(null, null, skills, null, null, experiences, education, projects, null, null, null);
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Experience(String title, String company, String period, String description,
                             List<String> achievements, List<String> technologies) {
        public Experience(String title, String company, String period, String description) {
            this(title, company, period, description, null, null);
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Education(String degree, String institution, String period, String details) {
        public Education(String degree, String institution, String period) {
            this(degree, institution, period, null);
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Project(String name, String description, String period, List<String> achievements,
                          List<String> technologies) {
        public Project(String name, String description, List<String> technologies) {
            this(name, description, null, null, technologies);
        }
    }

    public record SkillGroup(String category, List<String> items) {
    }

    public record Language(String language, String level) {
    }

    /** Remplace les listes absentes par des listes vides (profil toujours complet pour le frontend). */
    public CvProfile normalized() {
        return new CvProfile(
                headline == null ? "" : headline,
                summary == null ? "" : summary,
                orEmpty(skills), orEmpty(skillGroups), orEmpty(softSkills), orEmpty(experiences),
                orEmpty(education), orEmpty(projects), orEmpty(languages), orEmpty(interests),
                orEmpty(certifications));
    }

    private static <T> List<T> orEmpty(List<T> values) {
        return values == null ? List.of() : values;
    }
}
