package com.interviewlab.backend.simulation;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface AnswerRepository extends JpaRepository<Answer, UUID> {

    boolean existsByQuestionId(UUID questionId);

    @Query("select a from Answer a join fetch a.question q where q.simulation.id = :simulationId order by q.orderNumber")
    List<Answer> findBySimulationId(@Param("simulationId") UUID simulationId);
}
