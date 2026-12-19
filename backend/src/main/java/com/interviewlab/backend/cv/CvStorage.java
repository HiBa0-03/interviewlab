package com.interviewlab.backend.cv;

import com.interviewlab.backend.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

/**
 * Stockage des fichiers PDF sur disque : {storageDir}/{userId}/{uuid}.pdf.
 * La base ne contient que le chemin relatif (colonne storage_path).
 */
@Component
public class CvStorage {

    private static final Logger log = LoggerFactory.getLogger(CvStorage.class);

    private final Path root;

    public CvStorage(AppProperties properties) {
        this.root = Path.of(properties.cv().storageDir()).toAbsolutePath().normalize();
    }

    /** Enregistre le fichier et renvoie son chemin relatif. */
    public String save(UUID userId, byte[] content) {
        String relative = userId + "/" + UUID.randomUUID() + ".pdf";
        Path target = resolve(relative);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content);
            return relative;
        } catch (IOException e) {
            throw new UncheckedIOException("Impossible d'enregistrer le CV", e);
        }
    }

    public byte[] read(String relativePath) {
        try {
            return Files.readAllBytes(resolve(relativePath));
        } catch (IOException e) {
            throw new UncheckedIOException("Fichier du CV introuvable", e);
        }
    }

    public void delete(String relativePath) {
        try {
            Files.deleteIfExists(resolve(relativePath));
        } catch (IOException | RuntimeException e) {
            log.warn("Suppression du fichier {} impossible : {}", relativePath, e.getMessage());
        }
    }

    private Path resolve(String relativePath) {
        Path path = root.resolve(relativePath).normalize();
        if (!path.startsWith(root)) {
            throw new IllegalArgumentException("Chemin de fichier invalide");
        }
        return path;
    }
}
