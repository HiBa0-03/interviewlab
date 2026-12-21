package com.interviewlab.backend.simulation;

import com.interviewlab.backend.cv.Cv;
import com.interviewlab.backend.user.User;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "simulations")
public class Simulation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private User user;

    /** Peut devenir null si le CV est supprimé (ON DELETE SET NULL). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cv_id")
    private Cv cv;

    @Enumerated(EnumType.STRING)
    @Column(name = "interview_type", nullable = false, length = 20)
    private InterviewType interviewType;

    @Column(name = "target_position", nullable = false, length = 150)
    private String targetPosition;

    @Column(name = "question_count", nullable = false)
    private Short questionCount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 25)
    private SimulationStatus status;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "simulation", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orderNumber ASC")
    private List<Question> questions = new ArrayList<>();

    protected Simulation() {
    }

    public Simulation(User user, Cv cv, InterviewType interviewType, String targetPosition, int questionCount) {
        this.user = user;
        this.cv = cv;
        this.interviewType = interviewType;
        this.targetPosition = targetPosition;
        this.questionCount = (short) questionCount;
        this.status = SimulationStatus.GENERATING_QUESTIONS;
    }

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    // --- Transitions d'état ---

    public void addQuestion(Question question) {
        questions.add(question);
    }

    public void markReady() {
        this.questionCount = (short) questions.size();
        this.status = SimulationStatus.READY;
        this.errorMessage = null;
    }

    public void start() {
        this.status = SimulationStatus.IN_PROGRESS;
        this.startedAt = Instant.now();
    }

    public void finishAnswering() {
        this.status = SimulationStatus.EVALUATING;
        this.endedAt = Instant.now();
    }

    public void interrupt() {
        this.status = SimulationStatus.INTERRUPTED;
        this.endedAt = Instant.now();
    }

    public void complete() {
        this.status = SimulationStatus.COMPLETED;
        this.errorMessage = null;
    }

    public void fail(String message) {
        this.status = SimulationStatus.FAILED;
        this.errorMessage = message == null || message.length() <= 500 ? message : message.substring(0, 500);
    }

    public void retryGeneration() {
        this.status = SimulationStatus.GENERATING_QUESTIONS;
        this.errorMessage = null;
    }

    public void retryEvaluation() {
        this.status = SimulationStatus.EVALUATING;
        this.errorMessage = null;
    }

    public UUID getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public Cv getCv() {
        return cv;
    }

    public InterviewType getInterviewType() {
        return interviewType;
    }

    public String getTargetPosition() {
        return targetPosition;
    }

    public int getQuestionCount() {
        return questionCount;
    }

    public SimulationStatus getStatus() {
        return status;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getEndedAt() {
        return endedAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public List<Question> getQuestions() {
        return questions;
    }
}
