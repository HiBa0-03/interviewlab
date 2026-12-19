package com.interviewlab.backend.simulation;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReportRepository extends JpaRepository<Report, UUID> {

    Optional<Report> findBySimulationId(UUID simulationId);

    List<Report> findBySimulationIdIn(Collection<UUID> simulationIds);

    boolean existsBySimulationId(UUID simulationId);
}
