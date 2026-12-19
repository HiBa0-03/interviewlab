package com.interviewlab.backend.simulation;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "answers")
public class Answer {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false, updatable = false, unique = true)
    private Question question;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode", nullable = false, length = 5)
    private AnswerMode mode;

    @Column(name = "content", nullable = false, columnDefinition = "text")
    private String content;

    @Column(name = "answered_at", nullable = false, updatable = false)
    private Instant answeredAt;

    protected Answer() {
    }

    public Answer(Question question, AnswerMode mode, String content) {
        this.question = question;
        this.mode = mode;
        this.content = content;
    }

    @PrePersist
    protected void onCreate() {
        if (answeredAt == null) {
            answeredAt = Instant.now();
        }
    }

    public UUID getId() {
        return id;
    }

    public Question getQuestion() {
        return question;
    }

    public AnswerMode getMode() {
        return mode;
    }

    public String getContent() {
        return content;
    }

    public Instant getAnsweredAt() {
        return answeredAt;
    }
}
