package com.interviewlab.backend.simulation;

import com.interviewlab.backend.common.PageResponse;
import com.interviewlab.backend.security.AuthenticatedUser;
import com.interviewlab.backend.security.CurrentUser;
import com.interviewlab.backend.simulation.dto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/simulations")
@Tag(name = "Simulations")
public class SimulationController {

    private final SimulationService simulationService;

    public SimulationController(SimulationService simulationService) {
        this.simulationService = simulationService;
    }

    @GetMapping
    @Operation(summary = "Historique de mes simulations (paginé, plus récentes d'abord)")
    public PageResponse<SimulationSummaryResponse> list(@CurrentUser AuthenticatedUser user,
                                                        @RequestParam(defaultValue = "0") int page,
                                                        @RequestParam(defaultValue = "10") int size) {
        return simulationService.list(user.id(), page, size);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Créer une simulation (les questions sont générées en arrière-plan)")
    public SimulationSummaryResponse create(@CurrentUser AuthenticatedUser user,
                                            @Valid @RequestBody CreateSimulationRequest request) {
        return simulationService.create(user.id(), request);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Détail d'une simulation et de ses questions")
    public SimulationDetailResponse get(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        return simulationService.get(user.id(), id);
    }

    @PostMapping("/{id}/start")
    @Operation(summary = "Démarrer l'entretien")
    public SimulationDetailResponse start(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        return simulationService.start(user.id(), id);
    }

    @PostMapping("/{id}/questions/{questionId}/answer")
    @Operation(summary = "Envoyer la réponse à une question")
    public AnswerResultResponse answer(@CurrentUser AuthenticatedUser user, @PathVariable UUID id,
                                       @PathVariable UUID questionId,
                                       @Valid @RequestBody AnswerRequest request) {
        return simulationService.submitAnswer(user.id(), id, questionId, request);
    }

    @PostMapping("/{id}/interrupt")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Interrompre l'entretien")
    public void interrupt(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        simulationService.interrupt(user.id(), id);
    }

    @PostMapping("/{id}/retry")
    @Operation(summary = "Relancer une simulation en échec (génération ou évaluation)")
    public SimulationDetailResponse retry(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        return simulationService.retry(user.id(), id);
    }

    @GetMapping("/{id}/report")
    @Operation(summary = "Rapport d'évaluation (scores, points forts, axes d'amélioration)")
    public ReportResponse report(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        return simulationService.getReport(user.id(), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Supprimer une simulation et ses données")
    public void delete(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        simulationService.delete(user.id(), id);
    }
}
