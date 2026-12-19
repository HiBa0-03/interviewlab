package com.interviewlab.backend.simulation;

import com.interviewlab.backend.ai.AiTaskDispatcher;
import com.interviewlab.backend.common.ApiException;
import com.interviewlab.backend.common.JsonSupport;
import com.interviewlab.backend.common.PageResponse;
import com.interviewlab.backend.config.AppProperties;
import com.interviewlab.backend.cv.Cv;
import com.interviewlab.backend.cv.CvRepository;
import com.interviewlab.backend.cv.CvStatus;
import com.interviewlab.backend.simulation.dto.*;
import com.interviewlab.backend.user.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class SimulationService {

    private static final int MAX_PAGE_SIZE = 50;

    private final SimulationRepository simulationRepository;
    private final AnswerRepository answerRepository;
    private final EvaluationRepository evaluationRepository;
    private final ReportRepository reportRepository;
    private final CvRepository cvRepository;
    private final UserRepository userRepository;
    private final SimulationWorker worker;
    private final AiTaskDispatcher dispatcher;
    private final JsonSupport json;
    private final AppProperties.Simulation settings;

    public SimulationService(SimulationRepository simulationRepository, AnswerRepository answerRepository,
                             EvaluationRepository evaluationRepository, ReportRepository reportRepository,
                             CvRepository cvRepository, UserRepository userRepository, SimulationWorker worker,
                             AiTaskDispatcher dispatcher, JsonSupport json, AppProperties properties) {
        this.simulationRepository = simulationRepository;
        this.answerRepository = answerRepository;
        this.evaluationRepository = evaluationRepository;
        this.reportRepository = reportRepository;
        this.cvRepository = cvRepository;
        this.userRepository = userRepository;
        this.worker = worker;
        this.dispatcher = dispatcher;
        this.json = json;
        this.settings = properties.simulation();
    }

    @Transactional(readOnly = true)
    public PageResponse<SimulationSummaryResponse> list(UUID userId, int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        Page<Simulation> result = simulationRepository.findByUserIdOrderByCreatedAtDesc(
                userId, PageRequest.of(Math.max(page, 0), safeSize));
        Set<UUID> ids = result.getContent().stream().map(Simulation::getId).collect(Collectors.toSet());
        Map<UUID, BigDecimal> scores = ids.isEmpty() ? Map.of() : reportRepository.findBySimulationIdIn(ids).stream()
                .collect(Collectors.toMap(r -> r.getSimulation().getId(), Report::getGlobalScore));
        return PageResponse.from(result, sim -> toSummary(sim, scores.get(sim.getId())));
    }

    @Transactional(readOnly = true)
    public SimulationDetailResponse get(UUID userId, UUID simulationId) {
        return toDetail(findOwned(userId, simulationId));
    }

    @Transactional
    public SimulationSummaryResponse create(UUID userId, CreateSimulationRequest request) {
        Cv cv = cvRepository.findByIdAndUserId(request.cvId(), userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CV_NOT_FOUND", "CV introuvable."));
        if (cv.getStatus() != CvStatus.READY) {
            throw new ApiException(HttpStatus.CONFLICT, "CV_NOT_READY",
                    "Le CV choisi n'est pas prêt : attendez la fin de l'analyse.");
        }
        Simulation sim = simulationRepository.saveAndFlush(new Simulation(userRepository.getReferenceById(userId),
                cv, request.interviewType(), request.targetPosition().strip(), settings.questionCount()));
        UUID id = sim.getId();
        dispatcher.dispatch(() -> worker.generateQuestions(id));
        return toSummary(sim, null);
    }

    @Transactional
    public SimulationDetailResponse start(UUID userId, UUID simulationId) {
        Simulation sim = findOwned(userId, simulationId);
        if (sim.getStatus() == SimulationStatus.READY) {
            sim.start();
        } else if (sim.getStatus() != SimulationStatus.IN_PROGRESS) {
            throw invalidState("Cette simulation ne peut pas être démarrée.");
        }
        return toDetail(sim);
    }

    @Transactional
    public AnswerResultResponse submitAnswer(UUID userId, UUID simulationId, UUID questionId, AnswerRequest request) {
        Simulation sim = findOwned(userId, simulationId);
        if (sim.getStatus() != SimulationStatus.IN_PROGRESS) {
            throw invalidState("Cette simulation n'est pas en cours.");
        }
        Question question = sim.getQuestions().stream()
                .filter(q -> q.getId().equals(questionId))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "QUESTION_NOT_FOUND",
                        "Question introuvable."));

        String content = request.content().strip();
        if (content.length() > settings.maxAnswerLength()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Les données envoyées sont invalides.",
                    Map.of("content", "La réponse ne doit pas dépasser " + settings.maxAnswerLength() + " caractères."));
        }
        if (answerRepository.existsByQuestionId(questionId)) {
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_ANSWERED",
                    "Cette question a déjà reçu une réponse.");
        }
        answerRepository.saveAndFlush(new Answer(question, request.mode(), content));

        Set<UUID> answered = answeredQuestionIds(simulationId);
        Integer next = sim.getQuestions().stream()
                .filter(q -> !answered.contains(q.getId()))
                .map(Question::getOrderNumber)
                .findFirst()
                .orElse(null);
        if (next == null) {
            sim.finishAnswering();
            dispatcher.dispatch(() -> worker.evaluate(simulationId));
        }
        return new AnswerResultResponse(next, sim.getStatus());
    }

    @Transactional
    public void interrupt(UUID userId, UUID simulationId) {
        Simulation sim = findOwned(userId, simulationId);
        if (sim.getStatus() == SimulationStatus.READY || sim.getStatus() == SimulationStatus.IN_PROGRESS) {
            sim.interrupt();
        }
    }

    @Transactional
    public SimulationDetailResponse retry(UUID userId, UUID simulationId) {
        Simulation sim = findOwned(userId, simulationId);
        if (sim.getStatus() != SimulationStatus.FAILED) {
            throw invalidState("Seule une simulation en échec peut être relancée.");
        }
        if (sim.getQuestions().isEmpty()) {
            sim.retryGeneration();
            dispatcher.dispatch(() -> worker.generateQuestions(simulationId));
        } else {
            sim.retryEvaluation();
            dispatcher.dispatch(() -> worker.evaluate(simulationId));
        }
        return toDetail(sim);
    }

    @Transactional(readOnly = true)
    public ReportResponse getReport(UUID userId, UUID simulationId) {
        Simulation sim = findOwned(userId, simulationId);
        Report report = reportRepository.findBySimulationId(sim.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "REPORT_NOT_FOUND",
                        "Aucun rapport n'est disponible pour cette simulation."));

        List<ReportResponse.QuestionEvaluation> evaluations = evaluationRepository.findBySimulationId(sim.getId())
                .stream()
                .map(e -> new ReportResponse.QuestionEvaluation(
                        e.getAnswer().getQuestion().getId(),
                        e.getAnswer().getQuestion().getOrderNumber(),
                        e.getAnswer().getQuestion().getQuestionText(),
                        e.getAnswer().getContent(),
                        e.getAnswer().getMode(),
                        new ReportResponse.CriteriaScores(e.getScoreRelevance(), e.getScoreAccuracy(),
                                e.getScoreCompleteness(), e.getScoreClarity()),
                        e.getScoreGlobal(),
                        e.getFeedback()))
                .toList();

        return new ReportResponse(sim.getId(), report.getGlobalScore(),
                json.read(report.getCriteriaScores(), ReportResponse.CriteriaScores.class),
                json.readStringList(report.getStrengths()),
                json.readStringList(report.getImprovements()),
                report.getSummary(), report.getGeneratedAt(), evaluations);
    }

    @Transactional
    public void delete(UUID userId, UUID simulationId) {
        // Questions, réponses, évaluations et rapport sont supprimés en cascade par la base.
        simulationRepository.delete(findOwned(userId, simulationId));
    }

    // ------------------------------------------------------------------ utilitaires

    private Simulation findOwned(UUID userId, UUID simulationId) {
        return simulationRepository.findByIdAndUserId(simulationId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SIMULATION_NOT_FOUND",
                        "Simulation introuvable."));
    }

    private Set<UUID> answeredQuestionIds(UUID simulationId) {
        return answerRepository.findBySimulationId(simulationId).stream()
                .map(a -> a.getQuestion().getId())
                .collect(Collectors.toSet());
    }

    private static ApiException invalidState(String message) {
        return new ApiException(HttpStatus.CONFLICT, "INVALID_STATE", message);
    }

    private static UUID cvIdOf(Simulation sim) {
        return sim.getCv() == null ? null : sim.getCv().getId();
    }

    private SimulationSummaryResponse toSummary(Simulation sim, BigDecimal globalScore) {
        return new SimulationSummaryResponse(sim.getId(), cvIdOf(sim), sim.getInterviewType(),
                sim.getTargetPosition(), sim.getQuestionCount(), sim.getStatus(), sim.getCreatedAt(),
                sim.getStatus() == SimulationStatus.COMPLETED ? globalScore : null);
    }

    private SimulationDetailResponse toDetail(Simulation sim) {
        Set<UUID> answered = answeredQuestionIds(sim.getId());
        BigDecimal globalScore = sim.getStatus() == SimulationStatus.COMPLETED
                ? reportRepository.findBySimulationId(sim.getId()).map(Report::getGlobalScore).orElse(null)
                : null;
        List<QuestionItem> questions = sim.getQuestions().stream()
                .map(q -> new QuestionItem(q.getId(), q.getOrderNumber(), q.getQuestionText(),
                        answered.contains(q.getId())))
                .toList();
        return new SimulationDetailResponse(sim.getId(), cvIdOf(sim), sim.getInterviewType(),
                sim.getTargetPosition(), sim.getQuestionCount(), sim.getStatus(), sim.getCreatedAt(),
                globalScore, questions, sim.getErrorMessage(), sim.getStartedAt(), sim.getEndedAt());
    }
}
