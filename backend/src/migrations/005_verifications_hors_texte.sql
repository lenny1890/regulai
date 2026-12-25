-- Les vérifications hors-texte sont les questions dont la réponse conditionne la
-- validité de l'analyse (provenance du fichier, consentement, statut B2B/B2C).
-- Elles protègent l'utilisateur ET l'éditeur : on ne garantit pas la conformité,
-- on l'énonce sous conditions explicites.
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS verifications_hors_texte JSONB DEFAULT '[]'::jsonb;
