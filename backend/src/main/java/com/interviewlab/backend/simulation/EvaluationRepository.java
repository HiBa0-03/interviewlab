package com.interviewlab.backend.simulation;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface EvaluationRepository extends JpaRepository<Evaluation, UUID> {

    boolean existsByAnswerId(UUID answerId);

    @Query("""
            select e from Evaluation e
            join fetch e.answer a
            join fetch a.question q
            where q.simulation.id = :simulationId
            order by q.orderNumber
            """)
    List<Evaluation> findBySimulationId(@Param("simulationId") UUID simulationId);
}
