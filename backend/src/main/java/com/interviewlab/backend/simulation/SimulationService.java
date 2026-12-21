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
    private static final int HISTORY_SIZE = 5;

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

        boolean skipped = request.isSkipped();
        String content = request.content() == null ? "" : request.content().strip();
        if (!skipped && content.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Les données envoyées sont invalides.", Map.of("content", "Votre réponse est vide."));
        }
        if (content.length() > settings.maxAnswerLength()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Les données envoyées sont invalides.",
                    Map.of("content", "La réponse ne doit pas dépasser " + settings.maxAnswerLength() + " caractères."));
        }
        if (answerRepository.existsByQuestionId(questionId)) {
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_ANSWERED",
                    "Cette question a déjà reçu une réponse.");
        }
        Answer answer = new Answer(question, request.mode(), skipped ? "" : content, skipped);
        answerRepository.saveAndFlush(answer);
        UUID answerId = answer.getId();

        Set<UUID> answered = answeredQuestionIds(simulationId);
        Integer next = sim.getQuestions().stream()
                .filter(q -> !answered.contains(q.getId()))
                .map(Question::getOrderNumber)
                .findFirst()
                .orElse(null);
        if (next == null) {
            sim.finishAnswering();
            dispatcher.dispatch(() -> worker.evaluate(simulationId));
        } else {
            // Évaluation au fil de l'eau : pendant que le candidat répond à la question suivante,
            // la réponse précédente est déjà évaluée. Le rapport final est ainsi prêt beaucoup plus vite.
            dispatcher.dispatch(() -> worker.evaluateAnswerEarly(simulationId, answerId));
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
                .map(this::toQuestionEvaluation)
                .toList();

        Map<?, ?> d = readMap(report.getDetails());
        List<ReportResponse.HistoryEntry> history = reportRepository
                .findRecentByUserId(userId, PageRequest.of(0, HISTORY_SIZE + 1)).stream()
                .filter(r -> !r.getSimulation().getId().equals(sim.getId()))
                .filter(r -> r.getGeneratedAt() == null || report.getGeneratedAt() == null
                        || !r.getGeneratedAt().isAfter(report.getGeneratedAt()))
                .limit(HISTORY_SIZE)
                .map(r -> new ReportResponse.HistoryEntry(r.getSimulation().getId(),
                        r.getSimulation().getInterviewType(), r.getSimulation().getTargetPosition(),
                        r.getGeneratedAt(), r.getGlobalScore(),
                        json.read(r.getCriteriaScores(), ReportResponse.CriteriaScores.class)))
                .toList();

        return new ReportResponse(sim.getId(), report.getGlobalScore(),
                json.read(report.getCriteriaScores(), ReportResponse.CriteriaScores.class),
                json.readStringList(report.getStrengths()),
                json.readStringList(report.getImprovements()),
                report.getSummary(), report.getGeneratedAt(), evaluations,
                sim.getInterviewType(), sim.getTargetPosition(),
                d.get("level") instanceof String level ? level : Scoring.level(report.getGlobalScore()),
                decimal(d.get("technicalScore")), decimal(d.get("behavioralScore")),
                decimal(d.get("communicationScore")),
                text(d.get("technicalAssessment")), text(d.get("behavioralAssessment")),
                text(d.get("communicationAssessment")),
                strings(d.get("recommendations")),
                d.get("skippedQuestions") instanceof Number n ? n.intValue() : null,
                d.get("voiceAnswers") instanceof Number n ? n.intValue() : null,
                history);
    }

    private ReportResponse.QuestionEvaluation toQuestionEvaluation(Evaluation e) {
        Answer a = e.getAnswer();
        Question q = a.getQuestion();
        Map<?, ?> d = readMap(e.getDetails());
        Map<String, String> justification = new java.util.LinkedHashMap<>();
        if (d.get("justification") instanceof Map<?, ?> j) {
            j.forEach((k, v) -> {
                if (k instanceof String key && v instanceof String value && !value.isBlank()) {
                    justification.put(key, value);
                }
            });
        }
        return new ReportResponse.QuestionEvaluation(
                q.getId(), q.getOrderNumber(), q.getQuestionText(), a.getContent(), a.getMode(),
                new ReportResponse.CriteriaScores(e.getScoreRelevance(), e.getScoreAccuracy(),
                        e.getScoreCompleteness(), e.getScoreClarity()),
                e.getScoreGlobal(), e.getFeedback(),
                q.getCategory(), a.isSkipped(), text(d.get("answerQuality")),
                json.readStringList(q.getExpectedPoints()),
                justification.isEmpty() ? null : justification,
                strings(d.get("coveredPoints")), strings(d.get("missingPoints")),
                text(d.get("improvedAnswer")), text(d.get("advice")));
    }

    private Map<?, ?> readMap(String details) {
        if (details == null || details.isBlank()) {
            return Map.of();
        }
        Map<?, ?> map = json.read(details, Map.class);
        return map == null ? Map.of() : map;
    }

    private static BigDecimal decimal(Object value) {
        return value instanceof Number n ? Scoring.round(n.doubleValue()) : null;
    }

    private static String text(Object value) {
        return value instanceof String s && !s.isBlank() ? s : null;
    }

    private static List<String> strings(Object value) {
        if (!(value instanceof List<?> list)) {
            return null;
        }
        return list.stream().filter(v -> v instanceof String s && !s.isBlank()).map(v -> (String) v).toList();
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

    private Map<UUID, Answer> answersByQuestion(UUID simulationId) {
        return answerRepository.findBySimulationId(simulationId).stream()
                .collect(Collectors.toMap(a -> a.getQuestion().getId(), a -> a, (a, b) -> a));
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
        Map<UUID, Answer> answers = answersByQuestion(sim.getId());
        BigDecimal globalScore = sim.getStatus() == SimulationStatus.COMPLETED
                ? reportRepository.findBySimulationId(sim.getId()).map(Report::getGlobalScore).orElse(null)
                : null;
        List<QuestionItem> questions = sim.getQuestions().stream()
                .map(q -> {
                    Answer a = answers.get(q.getId());
                    return new QuestionItem(q.getId(), q.getOrderNumber(), q.getQuestionText(), a != null,
                            q.getCategory(), a == null ? null : a.getContent(), a == null ? null : a.getMode(),
                            a == null ? null : a.isSkipped());
                })
                .toList();
        Integer evaluatedCount = sim.getStatus() == SimulationStatus.EVALUATING
                ? evaluationRepository.findBySimulationId(sim.getId()).size() : null;
        return new SimulationDetailResponse(sim.getId(), cvIdOf(sim), sim.getInterviewType(),
                sim.getTargetPosition(), sim.getQuestionCount(), sim.getStatus(), sim.getCreatedAt(),
                globalScore, questions, sim.getErrorMessage(), sim.getStartedAt(), sim.getEndedAt(),
                evaluatedCount);
    }
}
