package com.interviewlab.backend.simulation;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ScoringTest {

    @Test
    void answerScore_isAverageOfFourCriteriaRoundedToOneDecimal() {
        assertThat(Scoring.answerScore(8, 7, 6, 8)).isEqualByComparingTo("7.3");
        assertThat(Scoring.answerScore(10, 10, 10, 10)).isEqualByComparingTo("10.0");
    }

    @Test
    void clamp_keepsScoresBetween0And10() {
        assertThat(Scoring.clamp(-3)).isZero();
        assertThat(Scoring.clamp(14)).isEqualTo(10);
        assertThat(Scoring.clamp(6)).isEqualTo(6);
    }

    @Test
    void average_ofEmptyListIsZero() {
        assertThat(Scoring.average(List.of())).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(Scoring.average(List.of(7, 8))).isEqualByComparingTo("7.5");
    }

    @Test
    void level_followsIndicativeThresholds() {
        assertThat(Scoring.level(new BigDecimal("1.0"))).isEqualTo("Insuffisant");
        assertThat(Scoring.level(new BigDecimal("4.9"))).isEqualTo("À renforcer");
        assertThat(Scoring.level(new BigDecimal("6.0"))).isEqualTo("Correct");
        assertThat(Scoring.level(new BigDecimal("7.5"))).isEqualTo("Bon");
        assertThat(Scoring.level(new BigDecimal("9.0"))).isEqualTo("Très bon");
    }
}
