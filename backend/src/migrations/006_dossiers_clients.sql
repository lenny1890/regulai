-- Dossiers clients et identité de l'agence.
--
-- Une agence publie pour plusieurs clients : chaque analyse peut être rangée
-- dans le dossier d'un client, et le rapport porte le nom du client et le logo
-- de l'agence. C'est la base du dossier de diligence.

CREATE TABLE IF NOT EXISTS clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nom TEXT NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_clients_user ON clients (user_id);

-- Supprimer un dossier ne supprime pas les analyses : elles redeviennent « sans
-- dossier ». Une preuve de contrôle ne doit pas disparaître parce qu'on range.
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES clients(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_analyses_user_client ON analyses (user_id, client_id);

-- Identité de l'agence, reprise en tête de chaque rapport.
-- Le logo est stocké en data URL (PNG ou JPEG, taille plafonnée par l'API) :
-- pas besoin de stockage de fichiers, et l'hébergeur peut changer sans migration.
ALTER TABLE users ADD COLUMN IF NOT EXISTS agence_nom TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS agence_logo TEXT;
