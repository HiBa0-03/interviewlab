package com.interviewlab.backend.simulation;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.UUID;

@Entity
@Table(name = "questions")
public class Question {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "simulation_id", nullable = false, updatable = false)
    private Simulation simulation;

    @Column(name = "order_number", nullable = false)
    private Short orderNumber;

    @Column(name = "question_text", nullable = false, columnDefinition = "text")
    private String questionText;

    /** Points clés attendus (JSON, liste de chaînes). Jamais envoyés au navigateur. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "expected_points", nullable = false)
    private String expectedPoints;

    /** HR (RH / comportementale) ou TECHNICAL. Null pour les questions créées avant la V2. */
    @Column(name = "category", length = 20)
    private String category;

    /** Éléments du CV sur lesquels la question s'appuie (contexte donné à l'évaluateur). */
    @Column(name = "focus", columnDefinition = "text")
    private String focus;

    protected Question() {
    }

    public Question(Simulation simulation, int orderNumber, String questionText, String expectedPointsJson) {
        this.simulation = simulation;
        this.orderNumber = (short) orderNumber;
        this.questionText = questionText;
        this.expectedPoints = expectedPointsJson;
    }

    public Question(Simulation simulation, int orderNumber, String questionText, String expectedPointsJson,
                    String category, String focus) {
        this(simulation, orderNumber, questionText, expectedPointsJson);
        this.category = category;
        this.focus = focus;
    }

    public UUID getId() {
        return id;
    }

    public Simulation getSimulation() {
        return simulation;
    }

    public int getOrderNumber() {
        return orderNumber;
    }

    public String getQuestionText() {
        return questionText;
    }

    public String getExpectedPoints() {
        return expectedPoints;
    }

    public String getCategory() {
        return category;
    }

    public String getFocus() {
        return focus;
    }
}
