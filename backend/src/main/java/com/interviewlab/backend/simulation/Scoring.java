package com.interviewlab.backend.simulation;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;

/** Calculs de notes (sur 10, arrondies à une décimale). Faits par le backend, pas par l'IA, pour être fiables. */
public final class Scoring {

    private Scoring() {
    }

    public static int clamp(int score) {
        return Math.max(0, Math.min(10, score));
    }

    public static BigDecimal answerScore(int relevance, int accuracy, int completeness, int clarity) {
        return round((relevance + accuracy + completeness + clarity) / 4.0);
    }

    public static BigDecimal average(Collection<? extends Number> values) {
        if (values.isEmpty()) {
            return BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP);
        }
        double sum = 0;
        for (Number value : values) {
            sum += value.doubleValue();
        }
        return round(sum / values.size());
    }

    /** Niveau indicatif associé à une note sur 10 (mêmes seuils que le Service IA). */
    public static String level(BigDecimal score) {
        double v = score == null ? 0 : score.doubleValue();
        if (v < 2.5) return "Insuffisant";
        if (v < 5) return "À renforcer";
        if (v < 6.5) return "Correct";
        if (v < 8) return "Bon";
        return "Très bon";
    }

    public static BigDecimal round(double value) {
        return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP);
    }
}
