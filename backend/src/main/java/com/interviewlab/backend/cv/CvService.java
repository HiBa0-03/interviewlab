package com.interviewlab.backend.cv;

import com.interviewlab.backend.ai.AiTaskDispatcher;
import com.interviewlab.backend.common.ApiException;
import com.interviewlab.backend.common.JsonSupport;
import com.interviewlab.backend.config.AppProperties;
import com.interviewlab.backend.cv.dto.CvProfile;
import com.interviewlab.backend.cv.dto.CvResponse;
import com.interviewlab.backend.user.User;
import com.interviewlab.backend.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class CvService {

    private static final byte[] PDF_MAGIC = "%PDF-".getBytes(StandardCharsets.US_ASCII);

    private final CvRepository cvRepository;
    private final UserRepository userRepository;
    private final CvStorage storage;
    private final CvAnalysisWorker analysisWorker;
    private final AiTaskDispatcher dispatcher;
    private final JsonSupport json;
    private final long maxBytes;
    private final int maxMb;

    public CvService(CvRepository cvRepository, UserRepository userRepository, CvStorage storage,
                     CvAnalysisWorker analysisWorker, AiTaskDispatcher dispatcher, JsonSupport json,
                     AppProperties properties) {
        this.cvRepository = cvRepository;
        this.userRepository = userRepository;
        this.storage = storage;
        this.analysisWorker = analysisWorker;
        this.dispatcher = dispatcher;
        this.json = json;
        this.maxMb = properties.cv().maxPdfSizeMb();
        this.maxBytes = (long) maxMb * 1024 * 1024;
    }

    @Transactional(readOnly = true)
    public List<CvResponse> list(UUID userId) {
        return cvRepository.findByUserIdOrderByUploadedAtDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public CvResponse get(UUID userId, UUID cvId) {
        return toResponse(findOwned(userId, cvId));
    }

    @Transactional
    public CvResponse upload(UUID userId, MultipartFile file) {
        byte[] content = validatePdf(file);
        String hash = sha256(content);
        User user = userRepository.getReferenceById(userId);
        String storagePath = storage.save(userId, content);
        try {
            Cv cv = new Cv(user, cleanFilename(file.getOriginalFilename()), storagePath);
            cv.setContentHash(hash);
            // Même fichier déjà analysé (avec la version actuelle de l'analyse) : on réutilise le profil, sans retraitement.
            List<Cv> identical = cvRepository.findByUserIdAndContentHashAndStatus(userId, hash, CvStatus.READY);
            Cv previous = identical.stream().filter(c -> c.getExtractionMethod() != null).findFirst().orElse(null);
            if (previous != null) {
                cv.markReady(previous.getProfile(), "CACHE");
                return toResponse(cvRepository.saveAndFlush(cv));
            }
            cv = cvRepository.saveAndFlush(cv);
            UUID cvId = cv.getId();
            dispatcher.dispatch(() -> analysisWorker.analyze(cvId));
            return toResponse(cv);
        } catch (RuntimeException e) {
            storage.delete(storagePath);
            throw e;
        }
    }

    /**
     * Relance l'analyse : après un échec, ou pour réanalyser un CV prêt avec l'analyse V2
     * (rubriques plus complètes : langues, centres d'intérêt, missions et technologies par expérience).
     */
    @Transactional
    public CvResponse retry(UUID userId, UUID cvId) {
        Cv cv = findOwned(userId, cvId);
        if (cv.getStatus() == CvStatus.ANALYZING) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_STATE",
                    "L'analyse de ce CV est déjà en cours.");
        }
        cv.startAnalysis();
        dispatcher.dispatch(() -> analysisWorker.analyze(cvId));
        return toResponse(cv);
    }

    @Transactional
    public void delete(UUID userId, UUID cvId) {
        Cv cv = findOwned(userId, cvId);
        String path = cv.getStoragePath();
        // Les simulations liées sont conservées : la base met leur cv_id à NULL (ON DELETE SET NULL).
        cvRepository.delete(cv);
        cvRepository.flush();
        storage.delete(path);
    }

    Cv findOwned(UUID userId, UUID cvId) {
        return cvRepository.findByIdAndUserId(cvId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CV_NOT_FOUND", "CV introuvable."));
    }

    private byte[] validatePdf(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw invalidFile("Le fichier est vide.");
        }
        if (file.getSize() > maxBytes) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE",
                    "Le fichier dépasse la taille maximale de " + maxMb + " Mo.");
        }
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase(Locale.ROOT);
        if (!name.endsWith(".pdf")) {
            throw invalidFile("Seuls les fichiers PDF sont acceptés.");
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException e) {
            throw invalidFile("Le fichier n'a pas pu être lu.");
        }
        // Vérifie le contenu réel (signature %PDF-) et pas seulement l'extension.
        if (content.length < PDF_MAGIC.length
                || !Arrays.equals(Arrays.copyOf(content, PDF_MAGIC.length), PDF_MAGIC)) {
            throw invalidFile("Le fichier n'est pas un PDF valide.");
        }
        return content;
    }

    static String sha256(byte[] content) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ApiException invalidFile(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILE", message);
    }

    private static String cleanFilename(String original) {
        String name = original == null ? "cv.pdf" : original.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).strip();
        if (name.isEmpty()) {
            name = "cv.pdf";
        }
        return name.length() > 255 ? name.substring(name.length() - 255) : name;
    }

    CvResponse toResponse(Cv cv) {
        CvProfile profile = null;
        if (cv.getStatus() == CvStatus.READY) {
            CvProfile stored = json.read(cv.getProfile(), CvProfile.class);
            profile = stored == null ? null : stored.normalized();
        }
        return new CvResponse(cv.getId(), cv.getOriginalFilename(), cv.getStatus(), profile,
                cv.getErrorMessage(), cv.getUploadedAt(),
                cv.getStatus() == CvStatus.ANALYZING ? cv.getAnalysisStep() : null, cv.getExtractionMethod());
    }
}
