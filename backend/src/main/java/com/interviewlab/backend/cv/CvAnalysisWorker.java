package com.interviewlab.backend.cv;

import com.interviewlab.backend.ai.AiClient;
import com.interviewlab.backend.ai.AiDtos.CvAnalysis;
import com.interviewlab.backend.ai.AiDtos.StructureCvRequest;
import com.interviewlab.backend.ai.AiServiceException;
import com.interviewlab.backend.common.JsonSupport;
import com.interviewlab.backend.cv.dto.CvProfile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Analyse d'un CV en arrière-plan, en étapes visibles par le candidat :
 * 1) EXTRACTING_TEXT : lecture du PDF et structuration des rubriques par règles (rapide, sans LLM ;
 *    OCR seulement si le PDF est une image) ;
 * 2) STRUCTURING : uniquement si certaines rubriques n'ont pas pu être structurées, le LLM les complète ;
 * 3) SAVING : enregistrement du profil.
 * Les appels IA (longs) se font hors transaction ; seules les lectures/écritures en base sont transactionnelles.
 */
@Component
public class CvAnalysisWorker {

    private static final Logger log = LoggerFactory.getLogger(CvAnalysisWorker.class);

    private final CvRepository cvRepository;
    private final CvStorage storage;
    private final AiClient aiClient;
    private final JsonSupport json;
    private final TransactionTemplate tx;

    public CvAnalysisWorker(CvRepository cvRepository, CvStorage storage, AiClient aiClient,
                            JsonSupport json, TransactionTemplate tx) {
        this.cvRepository = cvRepository;
        this.storage = storage;
        this.aiClient = aiClient;
        this.json = json;
        this.tx = tx;
    }

    public void analyze(UUID cvId) {
        Optional<Cv> found = cvRepository.findById(cvId);
        if (found.isEmpty() || found.get().getStatus() != CvStatus.ANALYZING) {
            return; // supprimé entre-temps, ou déjà traité
        }
        Cv cv = found.get();
        long started = System.currentTimeMillis();
        try {
            byte[] pdf = storage.read(cv.getStoragePath());

            step(cvId, CvAnalysisStep.EXTRACTING_TEXT);
            CvAnalysis analysis = aiClient.extractCv(pdf, cv.getOriginalFilename());
            List<String> needsAi = analysis.needsAi() == null ? List.of() : analysis.needsAi();

            if (!needsAi.isEmpty()) {
                step(cvId, CvAnalysisStep.STRUCTURING);
                analysis = aiClient.structureCv(new StructureCvRequest(analysis.text(), analysis.profile(),
                        needsAi, analysis.method()));
            }

            step(cvId, CvAnalysisStep.SAVING);
            CvProfile profile = analysis.profile() == null ? new CvProfile(List.of(), List.of(), List.of(), List.of())
                    : analysis.profile();
            String profileJson = json.write(profile.normalized());
            String method = analysis.method();
            update(cvId, c -> c.markReady(profileJson, method));
            log.info("CV {} analysé en {} ms (méthode {}, rubriques complétées par l'IA : {})", cvId,
                    System.currentTimeMillis() - started, method, needsAi.isEmpty() ? "aucune" : needsAi);
        } catch (AiServiceException e) {
            update(cvId, c -> c.markFailed(e.getMessage()));
        } catch (RuntimeException e) {
            log.error("Analyse du CV {} impossible", cvId, e);
            update(cvId, c -> c.markFailed("L'analyse du CV a échoué. Vous pouvez relancer l'analyse."));
        }
    }

    private void step(UUID cvId, CvAnalysisStep step) {
        update(cvId, c -> {
            if (c.getStatus() == CvStatus.ANALYZING) {
                c.setAnalysisStep(step);
            }
        });
    }

    private void update(UUID cvId, java.util.function.Consumer<Cv> change) {
        tx.executeWithoutResult(status -> cvRepository.findById(cvId).ifPresent(change));
    }
}
