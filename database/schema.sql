-- InterviewLab – Schéma PostgreSQL du MVP

CREATE TABLE users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    last_name      VARCHAR(100) NOT NULL,
    first_name     VARCHAR(100) NOT NULL,
    email          VARCHAR(255) NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE cvs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    original_filename  VARCHAR(255) NOT NULL,
    storage_path       VARCHAR(500) NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'ANALYZING'
                       CHECK (status IN ('ANALYZING', 'READY', 'FAILED')),
    profile            JSONB,
    error_message      VARCHAR(500),
    uploaded_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE simulations (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    cv_id            UUID         REFERENCES cvs (id) ON DELETE SET NULL,
    interview_type   VARCHAR(20)  NOT NULL
                     CHECK (interview_type IN ('TECHNICAL', 'HR', 'MIXED')),
    target_position  VARCHAR(150) NOT NULL,
    question_count   SMALLINT     NOT NULL CHECK (question_count BETWEEN 1 AND 20),
    status           VARCHAR(25)  NOT NULL DEFAULT 'GENERATING_QUESTIONS'
                     CHECK (status IN ('GENERATING_QUESTIONS', 'READY', 'IN_PROGRESS',
                                       'EVALUATING', 'COMPLETED', 'INTERRUPTED', 'FAILED')),
    error_message    VARCHAR(500),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    started_at       TIMESTAMPTZ,
    ended_at         TIMESTAMPTZ,
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE questions (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id    UUID     NOT NULL REFERENCES simulations (id) ON DELETE CASCADE,
    order_number     SMALLINT NOT NULL CHECK (order_number >= 1),
    question_text    TEXT     NOT NULL,
    expected_points  JSONB    NOT NULL,
    UNIQUE (simulation_id, order_number)
);

CREATE TABLE answers (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id  UUID        NOT NULL UNIQUE REFERENCES questions (id) ON DELETE CASCADE,
    mode         VARCHAR(5)  NOT NULL CHECK (mode IN ('VOICE', 'TEXT')),
    content      TEXT        NOT NULL,
    answered_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE evaluations (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    answer_id           UUID         NOT NULL UNIQUE REFERENCES answers (id) ON DELETE CASCADE,
    score_relevance     SMALLINT     NOT NULL CHECK (score_relevance BETWEEN 0 AND 10),
    score_accuracy      SMALLINT     NOT NULL CHECK (score_accuracy BETWEEN 0 AND 10),
    score_completeness  SMALLINT     NOT NULL CHECK (score_completeness BETWEEN 0 AND 10),
    score_clarity       SMALLINT     NOT NULL CHECK (score_clarity BETWEEN 0 AND 10),
    score_global        NUMERIC(3,1) NOT NULL CHECK (score_global BETWEEN 0 AND 10),
    feedback            TEXT         NOT NULL,
    evaluated_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE reports (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id    UUID         NOT NULL UNIQUE REFERENCES simulations (id) ON DELETE CASCADE,
    global_score     NUMERIC(3,1) NOT NULL CHECK (global_score BETWEEN 0 AND 10),
    criteria_scores  JSONB        NOT NULL,
    strengths        JSONB        NOT NULL,
    improvements     JSONB        NOT NULL,
    summary          TEXT         NOT NULL,
    generated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_cvs_user_id ON cvs (user_id);
CREATE INDEX idx_simulations_user_created ON simulations (user_id, created_at DESC);
CREATE INDEX idx_simulations_status_updated ON simulations (status, updated_at);
-- ---------------------------------------------------------------- V2 (ajouts idempotents)
-- Également appliqués automatiquement par le backend au démarrage (backend/src/main/resources/db/upgrade-v2.sql)
ALTER TABLE cvs ADD COLUMN IF NOT EXISTS content_hash VARCHAR(64);
ALTER TABLE cvs ADD COLUMN IF NOT EXISTS analysis_step VARCHAR(30);
ALTER TABLE cvs ADD COLUMN IF NOT EXISTS extraction_method VARCHAR(30);
CREATE INDEX IF NOT EXISTS idx_cvs_user_hash ON cvs (user_id, content_hash);
ALTER TABLE questions ADD COLUMN IF NOT EXISTS category VARCHAR(20);
ALTER TABLE questions ADD COLUMN IF NOT EXISTS focus TEXT;
ALTER TABLE answers ADD COLUMN IF NOT EXISTS skipped BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE evaluations ADD COLUMN IF NOT EXISTS details JSONB;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS details JSONB;
