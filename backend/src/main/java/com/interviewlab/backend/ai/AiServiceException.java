package com.interviewlab.backend.ai;

/** Le Service IA n'a pas répondu ou a renvoyé une réponse inutilisable. Le message est affichable. */
public class AiServiceException extends RuntimeException {

    public AiServiceException(String message) {
        super(message);
    }

    public AiServiceException(String message, Throwable cause) {
        super(message, cause);
    }
}
