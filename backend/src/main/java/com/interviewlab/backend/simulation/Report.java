package com.interviewlab.backend.simulation;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "reports")
public class Report {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "simulation_id", nullable = false, updatable = false, unique = true)
    private Simulation simulation;

    @Column(name = "global_score", nullable = false, precision = 3, scale = 1)
    private BigDecimal globalScore;

    /** JSON : { relevance, accuracy, completeness, clarity }. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "criteria_scores", nullable = false)
    private String criteriaScores;

    /** JSON : liste de chaînes. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "strengths", nullable = false)
    private String strengths;

    /** JSON : liste de chaînes. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "improvements", nullable = false)
    private String improvements;

    @Column(name = "summary", nullable = false, columnDefinition = "text")
    private String summary;

    @Column(name = "generated_at", nullable = false, updatable = false)
    private Instant generatedAt;

    /** JSON (V2) : bilans technique, comportemental et communication, recommandations, niveau. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "details")
    private String details;

    protected Report() {
    }

    public Report(Simulation simulation, BigDecimal globalScore, String criteriaScoresJson,
                  String strengthsJson, String improvementsJson, String summary) {
        this.simulation = simulation;
        this.globalScore = globalScore;
        this.criteriaScores = criteriaScoresJson;
        this.strengths = strengthsJson;
        this.improvements = improvementsJson;
        this.summary = summary;
    }

    public Report(Simulation simulation, BigDecimal globalScore, String criteriaScoresJson,
                  String strengthsJson, String improvementsJson, String summary, String detailsJson) {
        this(simulation, globalScore, criteriaScoresJson, strengthsJson, improvementsJson, summary);
        this.details = detailsJson;
    }

    @PrePersist
    protected void onCreate() {
        if (generatedAt == null) {
            generatedAt = Instant.now();
        }
    }

    public UUID getId() {
        return id;
    }

    public Simulation getSimulation() {
        return simulation;
    }

    public BigDecimal getGlobalScore() {
        return globalScore;
    }

    public String getCriteriaScores() {
        return criteriaScores;
    }

    public String getStrengths() {
        return strengths;
    }

    public String getImprovements() {
        return improvements;
    }

    public String getSummary() {
        return summary;
    }

    public String getDetails() {
        return details;
    }

    public Instant getGeneratedAt() {
        return generatedAt;
    }
}
