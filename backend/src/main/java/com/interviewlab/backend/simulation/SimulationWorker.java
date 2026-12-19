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
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Traitements IA d'une simulation, exécutés en arrière-plan :
 * 1) génération des questions à partir du profil du CV, du type d'entretien et du poste ;
 * 2) évaluation de chaque réponse puis construction du rapport.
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
                return new GenerationInput(json.read(cv.getProfile(), CvProfile.class),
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
                    sim.addQuestion(new Question(sim, order++, q.questionText().strip(), json.write(points)));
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

    // ------------------------------------------------------------------ évaluation et rapport

    private record AnswerToEvaluate(UUID answerId, String questionText, List<String> expectedPoints, String content) {
    }

    private record Context(String interviewType, String targetPosition) {
    }

    public void evaluate(UUID simulationId) {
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
                    .map(a -> new AnswerToEvaluate(a.getId(), a.getQuestion().getQuestionText(),
                            json.readStringList(a.getQuestion().getExpectedPoints()), a.getContent()))
                    .toList());

            // Une réponse après l'autre : chaque évaluation est enregistrée dès qu'elle est prête.
            for (AnswerToEvaluate answer : pending) {
                EvaluateAnswerResponse result = aiClient.evaluateAnswer(new EvaluateAnswerRequest(
                        context.interviewType(), context.targetPosition(), answer.questionText(),
                        answer.expectedPoints(), answer.content()));
                saveEvaluation(answer.answerId(), result);
            }

            buildReport(simulationId, context);
            log.info("Simulation {} évaluée", simulationId);
        } catch (AiServiceException e) {
            fail(simulationId, e.getMessage());
        } catch (RuntimeException e) {
            log.error("Évaluation impossible pour la simulation {}", simulationId, e);
            fail(simulationId, "L'évaluation a échoué. Vous pouvez relancer.");
        }
    }

    private void saveEvaluation(UUID answerId, EvaluateAnswerResponse r) {
        int relevance = Scoring.clamp(r.relevance());
        int accuracy = Scoring.clamp(r.accuracy());
        int completeness = Scoring.clamp(r.completeness());
        int clarity = Scoring.clamp(r.clarity());
        String feedback = r.feedback() == null || r.feedback().isBlank()
                ? "Aucun commentaire détaillé." : r.feedback().strip();
        tx.executeWithoutResult(status -> answerRepository.findById(answerId).ifPresent(answer -> {
            if (!evaluationRepository.existsByAnswerId(answerId)) {
                evaluationRepository.save(new Evaluation(answer, relevance, accuracy, completeness, clarity,
                        Scoring.answerScore(relevance, accuracy, completeness, clarity), feedback));
            }
        }));
    }

    private void buildReport(UUID simulationId, Context context) {
        record Computed(BigDecimal global, CriteriaScores criteria, List<ReportItem> items) {
        }

        Computed computed = tx.execute(status -> {
            List<Evaluation> evaluations = evaluationRepository.findBySimulationId(simulationId);
            if (evaluations.isEmpty()) {
                throw new AiServiceException("Aucune réponse à évaluer pour cette simulation.");
            }
            List<ReportItem> items = new ArrayList<>();
            for (Evaluation e : evaluations) {
                items.add(new ReportItem(e.getAnswer().getQuestion().getQuestionText(), e.getAnswer().getContent(),
                        e.getScoreGlobal().doubleValue(), e.getFeedback()));
            }
            CriteriaScores criteria = new CriteriaScores(
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreRelevance).toList()).doubleValue(),
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreAccuracy).toList()).doubleValue(),
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreCompleteness).toList()).doubleValue(),
                    Scoring.average(evaluations.stream().map(Evaluation::getScoreClarity).toList()).doubleValue());
            BigDecimal global = Scoring.average(evaluations.stream().map(Evaluation::getScoreGlobal).toList());
            return new Computed(global, criteria, items);
        });

        GenerateReportResponse report = aiClient.generateReport(new GenerateReportRequest(
                context.interviewType(), context.targetPosition(), computed.global().doubleValue(),
                computed.criteria(), computed.items()));

        List<String> strengths = cleanList(report.strengths());
        List<String> improvements = cleanList(report.improvements());
        String summary = report.summary() == null || report.summary().isBlank()
                ? "Synthèse indisponible." : report.summary().strip();

        tx.executeWithoutResult(status -> simulationRepository.findById(simulationId).ifPresent(sim -> {
            if (sim.getStatus() != SimulationStatus.EVALUATING) {
                return;
            }
            if (!reportRepository.existsBySimulationId(simulationId)) {
                reportRepository.save(new Report(sim, computed.global(), json.write(computed.criteria()),
                        json.write(strengths), json.write(improvements), summary));
            }
            sim.complete();
        }));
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
