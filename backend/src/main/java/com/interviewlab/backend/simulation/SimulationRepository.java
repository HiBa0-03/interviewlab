package com.interviewlab.backend.simulation;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SimulationRepository extends JpaRepository<Simulation, UUID> {

    Page<Simulation> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);

    Optional<Simulation> findByIdAndUserId(UUID id, UUID userId);

    List<Simulation> findByStatusIn(List<SimulationStatus> statuses);
}
