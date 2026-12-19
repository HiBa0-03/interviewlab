package com.interviewlab.backend.ai;

import com.interviewlab.backend.cv.CvAnalysisWorker;
import com.interviewlab.backend.cv.CvRepository;
import com.interviewlab.backend.cv.CvStatus;
import com.interviewlab.backend.simulation.SimulationRepository;
import com.interviewlab.backend.simulation.SimulationStatus;
import com.interviewlab.backend.simulation.SimulationWorker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Au démarrage, relance les traitements IA interrompus par un arrêt du backend
 * (CV en cours d'analyse, questions en cours de génération, évaluations en cours).
 */
@Component
public class PendingTasksRecovery {

    private static final Logger log = LoggerFactory.getLogger(PendingTasksRecovery.class);

    private final CvRepository cvRepository;
    private final SimulationRepository simulationRepository;
    private final CvAnalysisWorker cvWorker;
    private final SimulationWorker simulationWorker;
    private final AiTaskDispatcher dispatcher;

    public PendingTasksRecovery(CvRepository cvRepository, SimulationRepository simulationRepository,
                                CvAnalysisWorker cvWorker, SimulationWorker simulationWorker,
                                AiTaskDispatcher dispatcher) {
        this.cvRepository = cvRepository;
        this.simulationRepository = simulationRepository;
        this.cvWorker = cvWorker;
        this.simulationWorker = simulationWorker;
        this.dispatcher = dispatcher;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void resumePendingTasks() {
        var cvs = cvRepository.findByStatus(CvStatus.ANALYZING);
        cvs.forEach(cv -> dispatcher.dispatch(() -> cvWorker.analyze(cv.getId())));

        var simulations = simulationRepository.findByStatusIn(
                List.of(SimulationStatus.GENERATING_QUESTIONS, SimulationStatus.EVALUATING));
        simulations.forEach(sim -> {
            var id = sim.getId();
            if (sim.getStatus() == SimulationStatus.GENERATING_QUESTIONS) {
                dispatcher.dispatch(() -> simulationWorker.generateQuestions(id));
            } else {
                dispatcher.dispatch(() -> simulationWorker.evaluate(id));
            }
        });

        if (!cvs.isEmpty() || !simulations.isEmpty()) {
            log.info("Reprise de {} analyse(s) de CV et {} traitement(s) de simulation", cvs.size(), simulations.size());
        }
    }
}
