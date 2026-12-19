package com.interviewlab.backend.cv.dto;

import java.util.List;

/** Profil structuré extrait du CV par le Service IA. */
public record CvProfile(
        List<String> skills,
        List<Experience> experiences,
        List<Education> education,
        List<Project> projects
) {
    public record Experience(String title, String company, String period, String description) {
    }

    public record Education(String degree, String institution, String period) {
    }

    public record Project(String name, String description, List<String> technologies) {
    }
}
