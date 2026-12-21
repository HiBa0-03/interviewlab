package com.interviewlab.backend.simulation;

import com.interviewlab.backend.ai.AiTaskDispatcher;
import com.interviewlab.backend.common.ApiException;
import com.interviewlab.backend.common.JsonSupport;
import com.interviewlab.backend.config.AppProperties;
import com.interviewlab.backend.cv.Cv;
import com.interviewlab.backend.cv.CvRepository;
import com.interviewlab.backend.simulation.dto.AnswerRequest;
import com.interviewlab.backend.simulation.dto.AnswerResultResponse;
import com.interviewlab.backend.simulation.dto.CreateSimulationRequest;
import com.interviewlab.backend.user.User;
import com.interviewlab.backend.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SimulationServiceTest {

    @Mock
    private SimulationRepository simulationRepository;
    @Mock
    private AnswerRepository answerRepository;
    @Mock
    private EvaluationRepository evaluationRepository;
    @Mock
    private ReportRepository reportRepository;
    @Mock
    private CvRepository cvRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private SimulationWorker worker;
    @Mock
    private AiTaskDispatcher dispatcher;
    @Mock
    private JsonSupport json;

    private SimulationService service;
    private final UUID userId = UUID.randomUUID();
    private final User user = new User("El Khayat", "Hiba", "hiba@exemple.com", "hash");

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(null, null,
                new AppProperties.Simulation(8, 100, 180, 3), null, null);
        service = new SimulationService(simulationRepository, answerRepository, evaluationRepository,
                reportRepository, cvRepository, userRepository, worker, dispatcher, json, props);
    }

    private Simulation simulationWithQuestions(SimulationStatus status, int count) {
        Simulation sim = new Simulation(user, null, InterviewType.HR, "Développeur", count);
        ReflectionTestUtils.setField(sim, "id", UUID.randomUUID());
        for (int i = 1; i <= count; i++) {
            Question q = new Question(sim, i, "Question " + i, "[]");
            ReflectionTestUtils.setField(q, "id", UUID.randomUUID());
            sim.addQuestion(q);
        }
        ReflectionTestUtils.setField(sim, "status", status);
        when(simulationRepository.findByIdAndUserId(sim.getId(), userId)).thenReturn(Optional.of(sim));
        return sim;
    }

    @Test
    void create_refusesCvThatIsNotReady() {
        Cv cv = new Cv(user, "cv.pdf", "x/y.pdf"); // statut ANALYZING
        UUID cvId = UUID.randomUUID();
        when(cvRepository.findByIdAndUserId(cvId, userId)).thenReturn(Optional.of(cv));

        assertThatThrownBy(() -> service.create(userId,
                new CreateSimulationRequest(cvId, InterviewType.TECHNICAL, "Dev")))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "CV_NOT_READY");
        verify(simulationRepository, never()).saveAndFlush(any());
    }

    @Test
    void lastAnswer_movesToEvaluatingAndStartsEvaluation() {
        Simulation sim = simulationWithQuestions(SimulationStatus.IN_PROGRESS, 2);
        Question first = sim.getQuestions().get(0);
        Question last = sim.getQuestions().get(1);
        Answer firstAnswer = new Answer(first, AnswerMode.TEXT, "déjà répondu");
        Answer lastAnswer = new Answer(last, AnswerMode.TEXT, "ma réponse");
        when(answerRepository.existsByQuestionId(last.getId())).thenReturn(false);
        when(answerRepository.findBySimulationId(sim.getId())).thenReturn(List.of(firstAnswer, lastAnswer));

        AnswerResultResponse result = service.submitAnswer(userId, sim.getId(), last.getId(),
                new AnswerRequest(AnswerMode.TEXT, "  ma réponse  "));

        assertThat(result.nextOrderNumber()).isNull();
        assertThat(result.status()).isEqualTo(SimulationStatus.EVALUATING);
        assertThat(sim.getEndedAt()).isNotNull();
        verify(dispatcher).dispatch(any());
    }

    @Test
    void answer_returnsNextUnansweredQuestion() {
        Simulation sim = simulationWithQuestions(SimulationStatus.IN_PROGRESS, 3);
        Question first = sim.getQuestions().get(0);
        when(answerRepository.findBySimulationId(sim.getId()))
                .thenReturn(List.of(new Answer(first, AnswerMode.VOICE, "ok")));

        AnswerResultResponse result = service.submitAnswer(userId, sim.getId(), first.getId(),
                new AnswerRequest(AnswerMode.VOICE, "ok"));

        assertThat(result.nextOrderNumber()).isEqualTo(2);
        assertThat(result.status()).isEqualTo(SimulationStatus.IN_PROGRESS);
        // V2 : la réponse est évaluée en arrière-plan pendant que le candidat continue.
        verify(dispatcher, times(1)).dispatch(any());
        verify(answerRepository).saveAndFlush(any(Answer.class));
    }

    @Test
    void answer_emptyContentIsRejectedUnlessSkipped() {
        Simulation sim = simulationWithQuestions(SimulationStatus.IN_PROGRESS, 2);
        UUID questionId = sim.getQuestions().get(0).getId();

        assertThatThrownBy(() -> service.submitAnswer(userId, sim.getId(), questionId,
                new AnswerRequest(AnswerMode.TEXT, "   ")))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).getFieldErrors()).containsKey("content"));
        verify(answerRepository, never()).saveAndFlush(any());
    }

    @Test
    void skippedQuestionIsSavedAsSkippedWithEmptyContent() {
        Simulation sim = simulationWithQuestions(SimulationStatus.IN_PROGRESS, 2);
        Question first = sim.getQuestions().get(0);
        when(answerRepository.findBySimulationId(sim.getId()))
                .thenReturn(List.of(new Answer(first, AnswerMode.TEXT, "", true)));

        AnswerResultResponse result = service.submitAnswer(userId, sim.getId(), first.getId(),
                new AnswerRequest(AnswerMode.TEXT, null, true));

        assertThat(result.nextOrderNumber()).isEqualTo(2);
        org.mockito.ArgumentCaptor<Answer> saved = org.mockito.ArgumentCaptor.forClass(Answer.class);
        verify(answerRepository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().isSkipped()).isTrue();
        assertThat(saved.getValue().getContent()).isEmpty();
    }

    @Test
    void answer_tooLongIsRejectedWithFieldError() {
        Simulation sim = simulationWithQuestions(SimulationStatus.IN_PROGRESS, 1);
        String tooLong = "a".repeat(101);

        assertThatThrownBy(() -> service.submitAnswer(userId, sim.getId(), sim.getQuestions().get(0).getId(),
                new AnswerRequest(AnswerMode.TEXT, tooLong)))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).getFieldErrors()).containsKey("content"));
    }

    @Test
    void answer_refusedWhenSimulationNotInProgress() {
        Simulation sim = simulationWithQuestions(SimulationStatus.READY, 1);

        assertThatThrownBy(() -> service.submitAnswer(userId, sim.getId(), sim.getQuestions().get(0).getId(),
                new AnswerRequest(AnswerMode.TEXT, "réponse")))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "INVALID_STATE");
    }

    @Test
    void retry_afterEvaluationFailureRestartsEvaluation() {
        Simulation sim = simulationWithQuestions(SimulationStatus.FAILED, 2);

        service.retry(userId, sim.getId());

        assertThat(sim.getStatus()).isEqualTo(SimulationStatus.EVALUATING);
        verify(dispatcher).dispatch(any());
    }

    @Test
    void retry_refusedWhenNotFailed() {
        Simulation sim = simulationWithQuestions(SimulationStatus.COMPLETED, 1);

        assertThatThrownBy(() -> service.retry(userId, sim.getId()))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "INVALID_STATE");
    }

    @Test
    void unknownSimulationGives404() {
        UUID id = UUID.randomUUID();
        when(simulationRepository.findByIdAndUserId(id, userId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.get(userId, id))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "SIMULATION_NOT_FOUND");
    }
}
