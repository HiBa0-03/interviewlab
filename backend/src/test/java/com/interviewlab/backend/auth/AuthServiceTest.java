package com.interviewlab.backend.auth;

import com.interviewlab.backend.auth.dto.RegisterRequest;
import com.interviewlab.backend.common.ApiException;
import com.interviewlab.backend.user.User;
import com.interviewlab.backend.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, passwordEncoder);
    }

    @Test
    void register_hashesPasswordAndNormalizesFields() {
        when(userRepository.existsByEmail("hiba@exemple.com")).thenReturn(false);
        when(userRepository.saveAndFlush(any(User.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        RegisterRequest request = new RegisterRequest(
                "  El Khayat ", "Hiba",
                "  Hiba@Exemple.COM ", "MotDePasse123"
        );

        User saved = authService.register(request);

        assertThat(saved.getEmail()).isEqualTo("hiba@exemple.com");
        assertThat(saved.getLastName()).isEqualTo("El Khayat");
        assertThat(saved.getPasswordHash()).isNotEqualTo("MotDePasse123");
        assertThat(passwordEncoder.matches(
                "MotDePasse123", saved.getPasswordHash()
        )).isTrue();
    }

    @Test
    void register_rejectsAlreadyUsedEmail() {
        when(userRepository.existsByEmail("hiba@exemple.com")).thenReturn(true);

        RegisterRequest request = new RegisterRequest(
                "El Khayat", "Hiba",
                "hiba@exemple.com", "MotDePasse123"
        );

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "EMAIL_ALREADY_USED")
                .hasFieldOrPropertyWithValue("status", HttpStatus.CONFLICT);

        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    void register_rejectsPasswordLongerThan72Bytes() {
        String longPassword = "\u00e9".repeat(40);

        RegisterRequest request = new RegisterRequest(
                "El Khayat", "Hiba",
                "hiba@exemple.com", longPassword
        );

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "INVALID_PASSWORD")
                .hasFieldOrPropertyWithValue("status", HttpStatus.BAD_REQUEST);

        verifyNoInteractions(userRepository);
    }
}