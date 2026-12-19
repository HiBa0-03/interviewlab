package com.interviewlab.backend.cv;

import com.interviewlab.backend.ai.AiClient;
import com.interviewlab.backend.ai.AiServiceException;
import com.interviewlab.backend.common.JsonSupport;
import com.interviewlab.backend.cv.dto.CvProfile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Optional;
import java.util.UUID;

/**
 * Analyse d'un CV en arrière-plan : lecture du PDF, extraction du profil par le Service IA, enregistrement.
 * L'appel IA (long) se fait hors transaction ; seules les lectures/écritures en base sont transactionnelles.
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
        try {
            byte[] pdf = storage.read(cv.getStoragePath());
            CvProfile profile = aiClient.analyzeCv(pdf, cv.getOriginalFilename());
            String profileJson = json.write(normalize(profile));
            update(cvId, c -> c.markReady(profileJson));
            log.info("CV {} analysé", cvId);
        } catch (AiServiceException e) {
            update(cvId, c -> c.markFailed(e.getMessage()));
        } catch (RuntimeException e) {
            log.error("Analyse du CV {} impossible", cvId, e);
            update(cvId, c -> c.markFailed("L'analyse du CV a échoué. Vous pouvez relancer l'analyse."));
        }
    }

    private void update(UUID cvId, java.util.function.Consumer<Cv> change) {
        tx.executeWithoutResult(status -> cvRepository.findById(cvId).ifPresent(change));
    }

    private static CvProfile normalize(CvProfile p) {
        return new CvProfile(
                p.skills() == null ? java.util.List.of() : p.skills(),
                p.experiences() == null ? java.util.List.of() : p.experiences(),
                p.education() == null ? java.util.List.of() : p.education(),
                p.projects() == null ? java.util.List.of() : p.projects());
    }
}
