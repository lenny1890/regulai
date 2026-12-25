-- Traçabilité de l'analyse et durée de conservation des textes clients.
--
-- 1. ml_probability était un flottant inventé par le modèle, sans définition ni
--    modèle d'apprentissage derrière. Indéfendable devant un client ou un
--    investisseur. Remplacé par confidence_analyse, explicitement défini dans le
--    prompt comme le degré de certitude du juriste sur son analyse.
-- 2. prompt_version : si un client conteste dans six mois un verdict rendu
--    aujourd'hui, il faut savoir quelle version du moteur l'a produit.
-- 3. Les textes analysés contiennent des données personnelles (noms, variables
--    de personnalisation) et étaient conservés sans limite, ce qui contrevient
--    au principe de limitation de la conservation. On horodate l'échéance.

ALTER TABLE analyses ADD COLUMN IF NOT EXISTS confidence_analyse REAL;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS prompt_version TEXT;
ALTER TABLE analyses ALTER COLUMN ml_probability DROP NOT NULL;

-- Durée de conservation : 12 mois à compter de l'analyse.
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS purge_at TIMESTAMPTZ;
UPDATE analyses SET purge_at = created_at + INTERVAL '12 months' WHERE purge_at IS NULL;
ALTER TABLE analyses ALTER COLUMN purge_at SET DEFAULT (NOW() + INTERVAL '12 months');

CREATE INDEX IF NOT EXISTS idx_analyses_purge_at ON analyses (purge_at);
