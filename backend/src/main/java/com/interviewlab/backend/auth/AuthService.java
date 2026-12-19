package com.interviewlab.backend.auth;

import com.interviewlab.backend.auth.dto.LoginRequest;
import com.interviewlab.backend.auth.dto.RegisterRequest;
import com.interviewlab.backend.common.ApiException;
import com.interviewlab.backend.user.User;
import com.interviewlab.backend.user.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {

    private static final int BCRYPT_MAX_BYTES = 72;

    /**
     * Hachage BCrypt d'un mot de passe quelconque : comparé quand l'e-mail n'existe pas,
     * pour que la réponse prenne le même temps (on ne révèle pas quels e-mails sont inscrits).
     */
    private final String dummyHash;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.dummyHash = passwordEncoder.encode("interviewlab-dummy-password");
    }

    @Transactional
    public User register(RegisterRequest request) {

        if (request.password().getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD",
                    "Le mot de passe est trop long (72 octets maximum).");
        }

        String email = normalizeEmail(request.email());

        if (userRepository.existsByEmail(email)) {
            throw emailAlreadyUsed();
        }

        User user = new User(
                request.lastName().trim(),
                request.firstName().trim(),
                email,
                passwordEncoder.encode(request.password())
        );

        try {
            return userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw emailAlreadyUsed();
        }
    }

    @Transactional(readOnly = true)
    public User login(LoginRequest request) {
        String email = normalizeEmail(request.email());
        boolean tooLong = request.password().getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_BYTES;

        User user = userRepository.findByEmail(email).orElse(null);
        String hash = user != null ? user.getPasswordHash() : dummyHash;
        boolean matches = !tooLong && passwordEncoder.matches(request.password(), hash);

        if (user == null || !matches) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS",
                    "Adresse e-mail ou mot de passe incorrect.");
        }
        return user;
    }

    @Transactional(readOnly = true)
    public User getUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                        "Votre session a expiré. Veuillez vous reconnecter."));
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private ApiException emailAlreadyUsed() {
        return new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_USED",
                "Cette adresse e-mail est déjà utilisée.");
    }
}
