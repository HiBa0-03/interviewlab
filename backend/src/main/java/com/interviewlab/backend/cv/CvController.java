package com.interviewlab.backend.cv;

import com.interviewlab.backend.cv.dto.CvResponse;
import com.interviewlab.backend.security.AuthenticatedUser;
import com.interviewlab.backend.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/cvs")
@Tag(name = "CV")
public class CvController {

    private final CvService cvService;

    public CvController(CvService cvService) {
        this.cvService = cvService;
    }

    @GetMapping
    @Operation(summary = "Lister mes CV")
    public List<CvResponse> list(@CurrentUser AuthenticatedUser user) {
        return cvService.list(user.id());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Détail d'un CV (avec le profil extrait quand il est prêt)")
    public CvResponse get(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        return cvService.get(user.id(), id);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Importer un CV PDF (l'analyse IA démarre en arrière-plan)")
    public CvResponse upload(@CurrentUser AuthenticatedUser user, @RequestPart("file") MultipartFile file) {
        return cvService.upload(user.id(), file);
    }

    @PostMapping("/{id}/retry")
    @Operation(summary = "Relancer l'analyse d'un CV en échec")
    public CvResponse retry(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        return cvService.retry(user.id(), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Supprimer un CV et son fichier")
    public void delete(@CurrentUser AuthenticatedUser user, @PathVariable UUID id) {
        cvService.delete(user.id(), id);
    }
}
