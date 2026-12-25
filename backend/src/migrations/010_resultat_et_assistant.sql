-- Écran de résultat et assistant (docs/plans/2026-11-18-ecran-resultat.md).
--
-- 1. Le verdict en trois états remplace le score à l'affichage. Le score reste en base
--    pour trier en interne. Les anciennes lignes n'ont pas de verdict : l'application le
--    déduit (verdictDe, frontend/src/lib/glossaire.js).
-- 2. `changements_json` : ce que la version corrigée change, et pourquoi.
-- 3. `assistant_echanges` : le fil de l'assistant d'une analyse.
-- 4. `version_retenue_echange_id` : la réécriture choisie, désignée par son échange.
--
-- Migration additive uniquement : rien n'est modifié ni supprimé.

ALTER TABLE analyses ADD COLUMN IF NOT EXISTS verdict TEXT
  CHECK (verdict IN ('revoir', 'corriger', 'rien'));
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS changements_json JSONB;

CREATE TABLE IF NOT EXISTS assistant_echanges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Le fil disparaît avec l'analyse (purge à 12 mois comprise).
  analyse_id UUID NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('utilisateur', 'assistant')),
  type TEXT NOT NULL CHECK (type IN ('reponse', 'reecriture')),
  contenu TEXT NOT NULL,
  -- Réécriture : la version et le résultat de sa revérification. Réponse : ses sources.
  version_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assistant_echanges_analyse ON assistant_echanges (analyse_id, created_at);

-- Supprimer l'échange (ou l'analyse entière) ramène à la version corrigée d'origine.
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS version_retenue_echange_id UUID
  REFERENCES assistant_echanges(id) ON DELETE SET NULL;
