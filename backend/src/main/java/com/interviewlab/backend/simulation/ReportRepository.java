package com.interviewlab.backend.simulation;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReportRepository extends JpaRepository<Report, UUID> {

    Optional<Report> findBySimulationId(UUID simulationId);

    List<Report> findBySimulationIdIn(Collection<UUID> simulationIds);

    boolean existsBySimulationId(UUID simulationId);

    /** Rapports de l'utilisateur, du plus récent au plus ancien (historique et comparaison). */
    @Query("select r from Report r join fetch r.simulation s where s.user.id = :userId order by r.generatedAt desc")
    List<Report> findRecentByUserId(@Param("userId") UUID userId, Pageable pageable);
}
