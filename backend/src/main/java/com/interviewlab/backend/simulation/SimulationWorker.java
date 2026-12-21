package com.interviewlab.backend.simulation;

import com.interviewlab.backend.ai.AiClient;
import com.interviewlab.backend.ai.AiDtos.*;
import com.interviewlab.backend.ai.AiServiceException;
import com.interviewlab.backend.common.JsonSupport;
import com.interviewlab.backend.cv.Cv;
import com.interviewlab.backend.cv.CvStatus;
import com.interviewlab.backend.cv.dto.CvProfile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Traitements IA d'une simulation, exécutés en arrière-plan :
 * 1) génération des questions à partir du profil du CV, du type d'entretien et du poste ;
 * 2) évaluation de chaque réponse (au fil de l'eau, dès qu'elle est enregistrée) puis construction du rapport.
 * Les appels au Service IA (longs) sont faits hors transaction. En cas d'erreur, la simulation passe
 * en FAILED avec un message ; la relance reprend là où le traitement s'était arrêté.
 */
@Component
public class SimulationWorker {

    private static final Logger log = LoggerFactory.getLogger(SimulationWorker.class);

    private final SimulationRepository simulationRepository;
    private final AnswerRepository answerRepository;
    private final EvaluationRepository evaluationRepository;
    private final ReportRepository reportRepository;
    private final AiClient aiClient;
    private final JsonSupport json;
    private final TransactionTemplate tx;
    /** Une seule évaluation à la fois par simulation (évaluation au fil de l'eau + évaluation finale). */
    private final Map<UUID, ReentrantLock> locks = new ConcurrentHashMap<>();

    public SimulationWorker(SimulationRepository simulationRepository, AnswerRepository answerRepository,
                            EvaluationRepository evaluationRepository, ReportRepository reportRepository,
                            AiClient aiClient, JsonSupport json, TransactionTemplate tx) {
        this.simulationRepository = simulationRepository;
        this.answerRepository = answerRepository;
        this.evaluationRepository = evaluationRepository;
        this.reportRepository = reportRepository;
        this.aiClient = aiClient;
        this.json = json;
        this.tx = tx;
    }

    // ------------------------------------------------------------------ génération des questions

    private record GenerationInput(CvProfile profile, String interviewType, String targetPosition, int count) {
    }

    public void generateQuestions(UUID simulationId) {
        try {
            GenerationInput input = tx.execute(status -> {
                Simulation sim = simulationRepository.findById(simulationId).orElse(null);
                if (sim == null || sim.getStatus() != SimulationStatus.GENERATING_QUESTIONS
                        || !sim.getQuestions().isEmpty()) {
                    return null;
                }
                Cv cv = sim.getCv();
                if (cv == null || cv.getStatus() != CvStatus.READY) {
                    throw new AiServiceException("Le CV utilisé pour cette simulation n'est plus disponible.");
                }
                CvProfile profile = json.read(cv.getProfile(), CvProfile.class);
                return new GenerationInput(profile == null ? null : profile.normalized(),
                        sim.getInterviewType().name(), sim.getTargetPosition(), sim.getQuestionCount());
            });
            if (input == null) {
                return;
            }

            GenerateQuestionsResponse response = aiClient.generateQuestions(new GenerateQuestionsRequest(
                    input.profile(), input.interviewType(), input.targetPosition(), input.count()));

            List<GeneratedQuestion> questions = response.questions() == null ? List.of()
                    : response.questions().stream()
                    .filter(q -> q != null && q.questionText() != null && !q.questionText().isBlank())
                    .limit(input.count())
                    .toList();
            if (questions.isEmpty()) {
                throw new AiServiceException("Le Service IA n'a produit aucune question exploitable.");
            }

            tx.executeWithoutResult(status -> {
                Simulation sim = simulationRepository.findById(simulationId).orElse(null);
                if (sim == null || sim.getStatus() != SimulationStatus.GENERATING_QUESTIONS
                        || !sim.getQuestions().isEmpty()) {
                    return;
                }
                int order = 1;
                for (GeneratedQuestion q : questions) {
                    List<String> points = q.expectedPoints() == null ? List.of() : q.expectedPoints();
                    sim.addQuestion(new Question(sim, order++, q.questionText().strip(), json.write(points),
                            normalizeCategory(q.category()), q.focus()));
                }
                sim.markReady();
            });
            log.info("Simulation {} : {} questions générées", simulationId, questions.size());
        } catch (AiServiceException e) {
            fail(simulationId, e.getMessage());
        } catch (RuntimeException e) {
            log.error("Génération des questions impossible pour la simulation {}", simulationId, e);
            fail(simulationId, "La génération des questions a échoué. Vous pouvez relancer.");
        }
    }

    private static String normalizeCategory(String category) {
        return "TECHNICAL".equals(category) || "HR".equals(category) ? category : null;
    }

    // ------------------------------------------------------------------ évaluation et rapport

    private record AnswerToEvaluate(UUID answerId, String questionText, List<String> expectedPoints, String content,
                                    String category, String focus, String mode, boolean skipped) {
    }

    private record Context(String interviewType, String targetPosition) {
    }

    private AnswerToEvaluate toEvaluate(Answer a) {
        Question q = a.getQuestion();
        return new AnswerToEvaluate(a.getId(), q.getQuestionText(), json.readStringList(q.getExpectedPoints()),
                a.getContent(), q.getCategory(), q.getFocus(), a.getMode().name(), a.isSkipped());
    }

    /**
     * Évalue une réponse dès son enregistrement, pendant que le candidat passe à la question suivante.
     * En cas d'échec, rien n'est marqué en erreur : l'évaluation finale reprendra cette réponse.
     */
    public void evaluateAnswerEarly(UUID simulationId, UUID answerId) {
        ReentrantLock lock = locks.computeIfAbsent(simulationId, id -> new ReentrantLock());
        lock.lock();
        try {
            Context context = tx.execute(status -> simulationRepository.findById(simulationId)
                    .filter(sim -> sim.getStatus() == SimulationStatus.IN_PROGRESS
                            || sim.getStatus() == SimulationStatus.EVALUATING)
                    .map(sim -> new Context(sim.getInterviewType().name(), sim.getTargetPosition()))
                    .orElse(null));
            if (context == null) {
                return;
            }
            AnswerToEvaluate answer = tx.execute(status -> answerRepository.findById(answerId)
                    .filter(a -> !evaluationRepository.existsByAnswerId(a.getId()))
                    .map(this::toEvaluate)
                    .orElse(null));
            if (answer != null) {
                saveEvaluation(answer.answerId(), aiClient.evaluateAnswer(request(context, answer)));
            }
        } catch (RuntimeException e) {
            log.warn("Évaluation anticipée impossible (simulation {}, réponse {}) : {} — elle sera refaite à la fin",
                    simulationId, answerId, e.getMessage());
        } finally {
            lock.unlock();
        }
    }

    public void evaluate(UUID simulationId) {
        ReentrantLock lock = locks.computeIfAbsent(simulationId, id -> new ReentrantLock());
        lock.lock();
        try {
            Context context = tx.execute(status -> simulationRepository.findById(simulationId)
                    .filter(sim -> sim.getStatus() == SimulationStatus.EVALUATING)
                    .map(sim -> new Context(sim.getInterviewType().name(), sim.getTargetPosition()))
                    .orElse(null));
            if (context == null) {
                return;
            }

            List<AnswerToEvaluate> pending = tx.execute(status -> answerRepository.findBySimulationId(simulationId)
                    .stream()
                    .filter(a -> !evaluationRepository.existsByAnswerId(a.getId()))
                    .map(this::toEvaluate)
                    .toList());

            // Une réponse après l'autre : chaque évaluation est enregistrée dès qu'elle est prête.
            for (AnswerToEvaluate answer : pending) {
                saveEvaluation(answer.answerId(), aiClient.evaluateAnswer(request(context, answer)));
            }

            buildReport(simulationId, context);
            log.info("Simulation {} évaluée", simulationId);
        } catch (AiServiceException e) {
            fail(simulationId, e.getMessage());
        } catch (RuntimeException e) {
            log.error("Évaluation impossible pour la simulation {}", simulationId, e);
            fail(simulationId, "L'évaluation a échoué. Vous pouvez relancer.");
        } finally {
            lock.unlock();
            locks.remove(simulationId);
        }
    }

    private static EvaluateAnswerRequest request(Context context, AnswerToEvaluate a) {
        return new EvaluateAnswerRequest(context.interviewType(), context.targetPosition(), a.questionText(),
                a.expectedPoints(), a.content(), a.category(), a.focus() == null ? "" : a.focus(), a.mode(),
                a.skipped());
    }

    private void saveEvaluation(UUID answerId, EvaluateAnswerResponse r) {
        int relevance = Scoring.clamp(r.relevance());
        int accuracy = Scoring.clamp(r.accuracy());
        int completeness = Scoring.clamp(r.completeness());
        int clarity = Scoring.clamp(r.clarity());
        String feedback = r.feedback() == null || r.feedback().isBlank()
                ? "Aucun commentaire détaillé." : r.feedback().strip();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("justification", r.justification() == null ? Map.of() : r.justification());
        details.put("coveredPoints", cleanList(r.coveredPoints()));
        details.put("missingPoints", cleanList(r.missingPoints()));
        details.put("improvedAnswer", r.improvedAnswer() == null ? "" : r.improvedAnswer().strip());
        details.put("advice", r.advice() == null ? "" : r.advice().strip());
        details.put("answerQuality", r.answerQuality() == null ? "ANSWERED" : r.answerQuality());
        String detailsJson = json.write(details);
        try {
            tx.executeWithoutResult(status -> answerRepository.findById(answerId).ifPresent(answer -> {
                if (!evaluationRepository.existsByAnswerId(answerId)) {
                    evaluationRepository.save(new Evaluation(answer, relevance, accuracy, completeness, clarity,
                            Scoring.answerScore(relevance, accuracy, completeness, clarity), feedback, detailsJson));
                }
            }));
        } catch (DataIntegrityViolationException e) {
            log.info("Réponse {} déjà évaluée", answerId); // course entre deux évaluations : la première est gardée
        }
    }

    private void buildReport(UUID simulationId, Context context) {
        record Computed(BigDecimal global, CriteriaScores criteria, List<ReportItem> items, BigDecimal technical,
                        BigDecimal behavioral, int voiceAnswers, int skipped) {
        }

        Computed computed = tx.execute(status -> {
            List<Evaluation> evaluations = evaluationRepository.findBySimulationId(simulationId).stream()
                    .sorted(java.util.Comparator.comparingInt(e -> e.getAnswer().getQuestion().getOrderNumber()))
                    .toList();
            if (evaluations.isEmpty()) {
                throw new AiServiceException("Aucune réponse à évaluer pour cette simulation.");
            }
            List<ReportItem> items = new ArrayList<>();
            List<BigDecimal> technical = new ArrayList<>();
            List<BigDecimal> behavioral = new ArrayList<>();
            int voice = 0;
            int skipped = 0;
            for (Evaluation e : evaluations) {
                Answer a = e.getAnswer();
                Question q = a.getQuestion();
                Map<?, ?> d = e.getDetails() == null ? Map.of() : json.read(e.getDetails(), Map.class);
                items.add(new ReportItem(q.getQuestionText(), a.getContent(), e.getScoreGlobal().doubleValue(),
                        e.getFeedback(), q.getCategory(), a.isSkipped(),
                        new CriteriaScores(e.getScoreRelevance(), e.getScoreAccuracy(), e.getScoreCompleteness(),
                                e.getScoreClarity()),
                        stringList(d.get("coveredPoints")), stringList(d.get("missingPoints"))));
                if ("TECHNICAL".equals(q.getCategory())) {
                    technical.add(e.getScoreGlobal());
                } else if ("HR".equals(q.getCategory())) {
                    behavioral.add(e.getScoreGlobal());
                }
                if (a.getMode() == AnswerMode.VOICE && !a.isSkipped()) {
                    voice++;
                }
                if (a.isSkipped()) {
                    skipped++;
                }
            }
            CriteriaScores criteria = new CriteriaScores(
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreRelevance).toList()).doubleValue(),
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreAccuracy).toList()).doubleValue(),
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreCompleteness).toList()).doubleValue(),
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreClarity).toList()).doubleValue());
            // Score global = moyenne des notes des questions (chaque note = moyenne des 4 critères) :
            // il est donc toujours cohérent avec le détail par question et la moyenne des critères.
            BigDecimal global = Scoring.average(evaluations.stream().map(Evaluation::getScoreGlobal).toList());
            return new Computed(global, criteria, items,
                    technical.isEmpty() ? null : Scoring.average(technical),
                    behavioral.isEmpty() ? null : Scoring.average(behavioral), voice, skipped);
        });

        GenerateReportResponse report = aiClient.generateReport(new GenerateReportRequest(
                context.interviewType(), context.targetPosition(), computed.global().doubleValue(),
                computed.criteria(), computed.items(),
                computed.technical() == null ? null : computed.technical().doubleValue(),
                computed.behavioral() == null ? null : computed.behavioral().doubleValue(),
                computed.voiceAnswers()));

        List<String> strengths = cleanList(report.strengths());
        List<String> improvements = cleanList(report.improvements());
        String summary = report.summary() == null || report.summary().isBlank()
                ? "Synthèse indisponible." : report.summary().strip();

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("level", report.level() == null ? Scoring.level(computed.global()) : report.level());
        details.put("technicalScore", computed.technical());
        details.put("behavioralScore", computed.behavioral());
        details.put("communicationScore", BigDecimal.valueOf(computed.criteria().clarity()));
        details.put("technicalAssessment", blankToEmpty(report.technicalAssessment()));
        details.put("behavioralAssessment", blankToEmpty(report.behavioralAssessment()));
        details.put("communicationAssessment", blankToEmpty(report.communicationAssessment()));
        details.put("recommendations", cleanList(report.recommendations()));
        details.put("voiceAnswers", computed.voiceAnswers());
        details.put("skippedQuestions", computed.skipped());
        details.put("consistencyWarnings", cleanList(report.consistencyWarnings()));
        String detailsJson = json.write(details);

        tx.executeWithoutResult(status -> simulationRepository.findById(simulationId).ifPresent(sim -> {
            if (sim.getStatus() != SimulationStatus.EVALUATING) {
                return;
            }
            if (!reportRepository.existsBySimulationId(simulationId)) {
                reportRepository.save(new Report(sim, computed.global(), json.write(computed.criteria()),
                        json.write(strengths), json.write(improvements), summary, detailsJson));
            }
            sim.complete();
        }));
    }

    private static String blankToEmpty(String value) {
        return value == null ? "" : value.strip();
    }

    private static List<String> stringList(Object value) {
        if (!(value instanceof List<?> list)) {
            return List.of();
        }
        return list.stream().filter(v -> v instanceof String s && !s.isBlank()).map(v -> ((String) v).strip()).toList();
    }

    private static List<String> cleanList(List<String> values) {
        if (values == null) {
            return List.of();
        }
        return values.stream().filter(v -> v != null && !v.isBlank()).map(String::strip).toList();
    }

    private void fail(UUID simulationId, String message) {
        tx.executeWithoutResult(status -> simulationRepository.findById(simulationId).ifPresent(sim -> {
            if (sim.getStatus() == SimulationStatus.GENERATING_QUESTIONS
                    || sim.getStatus() == SimulationStatus.EVALUATING) {
                sim.fail(message);
            }
        }));
    }
}
