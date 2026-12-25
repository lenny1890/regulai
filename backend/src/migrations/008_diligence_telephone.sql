-- Segment « démarchage téléphonique » du dossier de diligence (14/10/2026) :
-- consentement préalable obligatoire depuis le 11 août 2026.
ALTER TABLE diligences DROP CONSTRAINT IF EXISTS diligences_segment_check;
ALTER TABLE diligences ADD CONSTRAINT diligences_segment_check
  CHECK (segment IN ('b2c', 'client_existant', 'b2b', 'telephone'));
