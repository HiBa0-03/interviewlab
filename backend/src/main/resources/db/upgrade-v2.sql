-- InterviewLab V2 : mise à niveau du schéma, exécutée à chaque démarrage du backend (avant la validation Hibernate).
-- Uniquement des ajouts idempotents (IF NOT EXISTS) : aucune table, colonne ni donnée existante n'est modifiée ou supprimée.

-- CV : empreinte du fichier (évite de réanalyser un CV identique), étape d'analyse et méthode d'extraction
ALTER TABLE cvs ADD COLUMN IF NOT EXISTS content_hash VARCHAR(64);
ALTER TABLE cvs ADD COLUMN IF NOT EXISTS analysis_step VARCHAR(30);
ALTER TABLE cvs ADD COLUMN IF NOT EXISTS extraction_method VARCHAR(30);
CREATE INDEX IF NOT EXISTS idx_cvs_user_hash ON cvs (user_id, content_hash);

-- Questions : catégorie (HR / TECHNICAL) et éléments du CV sur lesquels la question s'appuie
ALTER TABLE questions ADD COLUMN IF NOT EXISTS category VARCHAR(20);
ALTER TABLE questions ADD COLUMN IF NOT EXISTS focus TEXT;

-- Réponses : question passée volontairement
ALTER TABLE answers ADD COLUMN IF NOT EXISTS skipped BOOLEAN NOT NULL DEFAULT FALSE;

-- Évaluations : justification par critère, éléments présents / oubliés, exemple de réponse améliorée, conseil
ALTER TABLE evaluations ADD COLUMN IF NOT EXISTS details JSONB;

-- Rapports : bilans technique / comportemental / communication, recommandations, niveau
ALTER TABLE reports ADD COLUMN IF NOT EXISTS details JSONB;
