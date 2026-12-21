package com.interviewlab.backend.user;

import com.interviewlab.backend.security.AuthCookieService;
import com.interviewlab.backend.security.AuthenticatedUser;
import com.interviewlab.backend.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
@Tag(name = "Compte")
public class UserController {

    private final UserService userService;
    private final AuthCookieService cookieService;

    public UserController(UserService userService, AuthCookieService cookieService) {
        this.userService = userService;
        this.cookieService = cookieService;
    }

    @DeleteMapping("/me")
    @Operation(summary = "Supprimer mon compte et toutes mes données")
    public ResponseEntity<Void> deleteMe(@CurrentUser AuthenticatedUser user) {
        userService.deleteAccount(user.id());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookieService.clear().toString())
                .build();
    }
}
