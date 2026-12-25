-- Contrôle de campagne : une campagne regroupe plusieurs messages (email, SMS,
-- bannière, landing, post) d'un même client, pour produire UN rapport daté au
-- nom du client et à l'identité de l'agence.
--
-- Migration additive uniquement : rien n'est modifié ni supprimé.

CREATE TABLE IF NOT EXISTS campagnes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Supprimer un dossier client ne supprime pas ses campagnes : elles redeviennent
  -- « sans dossier », comme les analyses.
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  nom TEXT NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_campagnes_user ON campagnes (user_id);

-- Supprimer une campagne conserve ses analyses (elles redeviennent hors campagne) :
-- une preuve de contrôle ne disparaît pas avec un rangement.
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS campagne_id UUID REFERENCES campagnes(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_analyses_campagne ON analyses (campagne_id);
