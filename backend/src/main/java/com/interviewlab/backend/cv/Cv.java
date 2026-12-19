package com.interviewlab.backend.cv;

import com.interviewlab.backend.user.User;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "cvs")
public class Cv {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private User user;

    @Column(name = "original_filename", nullable = false, length = 255)
    private String originalFilename;

    @Column(name = "storage_path", nullable = false, length = 500)
    private String storagePath;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private CvStatus status;

    /** Profil extrait par le Service IA (JSON : compétences, expériences, formations, projets). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "profile")
    private String profile;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "uploaded_at", nullable = false, updatable = false)
    private Instant uploadedAt;

    protected Cv() {
    }

    public Cv(User user, String originalFilename, String storagePath) {
        this.user = user;
        this.originalFilename = originalFilename;
        this.storagePath = storagePath;
        this.status = CvStatus.ANALYZING;
    }

    @PrePersist
    protected void onCreate() {
        if (uploadedAt == null) {
            uploadedAt = Instant.now();
        }
    }

    public void startAnalysis() {
        this.status = CvStatus.ANALYZING;
        this.errorMessage = null;
    }

    public void markReady(String profileJson) {
        this.status = CvStatus.READY;
        this.profile = profileJson;
        this.errorMessage = null;
    }

    public void markFailed(String message) {
        this.status = CvStatus.FAILED;
        this.errorMessage = truncate(message, 500);
    }

    static String truncate(String value, int max) {
        if (value == null || value.length() <= max) {
            return value;
        }
        return value.substring(0, max);
    }

    public UUID getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public String getOriginalFilename() {
        return originalFilename;
    }

    public String getStoragePath() {
        return storagePath;
    }

    public CvStatus getStatus() {
        return status;
    }

    public String getProfile() {
        return profile;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public Instant getUploadedAt() {
        return uploadedAt;
    }
}
