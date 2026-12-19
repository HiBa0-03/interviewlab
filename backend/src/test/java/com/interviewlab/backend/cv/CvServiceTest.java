package com.interviewlab.backend.cv;

import com.interviewlab.backend.ai.AiTaskDispatcher;
import com.interviewlab.backend.common.ApiException;
import com.interviewlab.backend.common.JsonSupport;
import com.interviewlab.backend.config.AppProperties;
import com.interviewlab.backend.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class CvServiceTest {

    @Mock
    private CvRepository cvRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private CvStorage storage;
    @Mock
    private CvAnalysisWorker worker;
    @Mock
    private AiTaskDispatcher dispatcher;
    @Mock
    private JsonSupport json;

    private CvService service;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(null, new AppProperties.Cv("cv_files", 1), null, null, null);
        service = new CvService(cvRepository, userRepository, storage, worker, dispatcher, json, props);
    }

    @Test
    void rejectsFileWhoseContentIsNotPdf() {
        var file = new MockMultipartFile("file", "cv.pdf", "application/pdf", "bonjour".getBytes());

        assertThatThrownBy(() -> service.upload(UUID.randomUUID(), file))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "INVALID_FILE");
        verifyNoInteractions(storage, cvRepository, dispatcher);
    }

    @Test
    void rejectsNonPdfExtension() {
        var file = new MockMultipartFile("file", "cv.docx", "application/pdf", "%PDF-1.4 ...".getBytes());

        assertThatThrownBy(() -> service.upload(UUID.randomUUID(), file))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "INVALID_FILE");
    }

    @Test
    void rejectsFileLargerThanLimit() {
        byte[] big = new byte[1024 * 1024 + 1];
        var file = new MockMultipartFile("file", "cv.pdf", "application/pdf", big);

        assertThatThrownBy(() -> service.upload(UUID.randomUUID(), file))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "FILE_TOO_LARGE")
                .hasFieldOrPropertyWithValue("status", HttpStatus.PAYLOAD_TOO_LARGE);
    }
}
