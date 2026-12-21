package com.interviewlab.backend.ai;

/**
 * Le Service IA n'a pas répondu ou a renvoyé une réponse inutilisable. Le message est affichable.
 * {@code upstreamStatus} : code HTTP renvoyé par le Service IA (0 s'il n'a pas répondu).
 */
public class AiServiceException extends RuntimeException {

    private final int upstreamStatus;

    public AiServiceException(String message) {
        this(message, 0, null);
    }

    public AiServiceException(String message, Throwable cause) {
        this(message, 0, cause);
    }

    public AiServiceException(String message, int upstreamStatus, Throwable cause) {
        super(message, cause);
        this.upstreamStatus = upstreamStatus;
    }

    public int getUpstreamStatus() {
        return upstreamStatus;
    }
}
