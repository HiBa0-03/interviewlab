package com.interviewlab.backend.auth;

import com.interviewlab.backend.auth.dto.LoginRequest;
import com.interviewlab.backend.auth.dto.RegisterRequest;
import com.interviewlab.backend.auth.dto.UserResponse;
import com.interviewlab.backend.security.AuthCookieService;
import com.interviewlab.backend.security.AuthenticatedUser;
import com.interviewlab.backend.security.CurrentUser;
import com.interviewlab.backend.security.JwtService;
import com.interviewlab.backend.user.User;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentification")
public class AuthController {

    private final AuthService authService;
    private final JwtService jwtService;
    private final AuthCookieService cookieService;

    public AuthController(AuthService authService, JwtService jwtService, AuthCookieService cookieService) {
        this.authService = authService;
        this.jwtService = jwtService;
        this.cookieService = cookieService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Créer un compte candidat")
    public UserResponse register(@Valid @RequestBody RegisterRequest request) {
        return UserResponse.from(authService.register(request));
    }

    @PostMapping("/login")
    @Operation(summary = "Se connecter (dépose le JWT dans un cookie httpOnly)")
    public ResponseEntity<UserResponse> login(@Valid @RequestBody LoginRequest request) {
        User user = authService.login(request);
        String token = jwtService.generateToken(user.getId(), user.getEmail());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookieService.create(token).toString())
                .body(UserResponse.from(user));
    }

    @PostMapping("/logout")
    @Operation(summary = "Se déconnecter (supprime le cookie)")
    public ResponseEntity<Void> logout() {
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookieService.clear().toString())
                .build();
    }

    @GetMapping("/me")
    @Operation(summary = "Candidat connecté")
    public UserResponse me(@CurrentUser AuthenticatedUser currentUser) {
        return UserResponse.from(authService.getUser(currentUser.id()));
    }
}
