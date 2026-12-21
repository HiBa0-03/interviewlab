package com.interviewlab.backend.cv;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CvRepository extends JpaRepository<Cv, UUID> {

    List<Cv> findByUserIdOrderByUploadedAtDesc(UUID userId);

    Optional<Cv> findByIdAndUserId(UUID id, UUID userId);

    List<Cv> findByStatus(CvStatus status);

    List<Cv> findByUserId(UUID userId);

    /** CV identiques (même empreinte SHA-256) déjà importés par cet utilisateur. */
    List<Cv> findByUserIdAndContentHashAndStatus(UUID userId, String contentHash, CvStatus status);
}
