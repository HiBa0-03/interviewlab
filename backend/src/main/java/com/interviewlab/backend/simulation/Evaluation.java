package com.interviewlab.backend.simulation;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "evaluations")
public class Evaluation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "answer_id", nullable = false, updatable = false, unique = true)
    private Answer answer;

    @Column(name = "score_relevance", nullable = false)
    private Short scoreRelevance;

    @Column(name = "score_accuracy", nullable = false)
    private Short scoreAccuracy;

    @Column(name = "score_completeness", nullable = false)
    private Short scoreCompleteness;

    @Column(name = "score_clarity", nullable = false)
    private Short scoreClarity;

    @Column(name = "score_global", nullable = false, precision = 3, scale = 1)
    private BigDecimal scoreGlobal;

    @Column(name = "feedback", nullable = false, columnDefinition = "text")
    private String feedback;

    @Column(name = "evaluated_at", nullable = false, updatable = false)
    private Instant evaluatedAt;

    /** JSON (V2) : justifications par critère, éléments présents / oubliés, réponse améliorée, conseil. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "details")
    private String details;

    protected Evaluation() {
    }

    public Evaluation(Answer answer, int relevance, int accuracy, int completeness, int clarity,
                      BigDecimal scoreGlobal, String feedback) {
        this.answer = answer;
        this.scoreRelevance = (short) relevance;
        this.scoreAccuracy = (short) accuracy;
        this.scoreCompleteness = (short) completeness;
        this.scoreClarity = (short) clarity;
        this.scoreGlobal = scoreGlobal;
        this.feedback = feedback;
    }

    public Evaluation(Answer answer, int relevance, int accuracy, int completeness, int clarity,
                      BigDecimal scoreGlobal, String feedback, String detailsJson) {
        this(answer, relevance, accuracy, completeness, clarity, scoreGlobal, feedback);
        this.details = detailsJson;
    }

    @PrePersist
    protected void onCreate() {
        if (evaluatedAt == null) {
            evaluatedAt = Instant.now();
        }
    }

    public UUID getId() {
        return id;
    }

    public Answer getAnswer() {
        return answer;
    }

    public int getScoreRelevance() {
        return scoreRelevance;
    }

    public int getScoreAccuracy() {
        return scoreAccuracy;
    }

    public int getScoreCompleteness() {
        return scoreCompleteness;
    }

    public int getScoreClarity() {
        return scoreClarity;
    }

    public BigDecimal getScoreGlobal() {
        return scoreGlobal;
    }

    public String getFeedback() {
        return feedback;
    }

    public String getDetails() {
        return details;
    }

    public Instant getEvaluatedAt() {
        return evaluatedAt;
    }
}
