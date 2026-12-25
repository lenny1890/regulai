-- Dossier de diligence (idée A2, docs/plans/2026-10-09-dossier-de-diligence.md).
-- Un dossier par analyse de campagne. Aucune pièce n'est stockée : seulement ce que
-- l'agence DÉCLARE (disponible, manquante, sans objet) et où se trouve la pièce.

CREATE TABLE IF NOT EXISTS diligences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  analyse_id UUID NOT NULL UNIQUE REFERENCES analyses(id) ON DELETE CASCADE,
  -- La grille appliquée fait partie de la preuve : elle est imprimée sur le rapport.
  grille_version TEXT NOT NULL,
  segment TEXT NOT NULL CHECK (segment IN ('b2c', 'client_existant', 'b2b')),
  reponses JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Statut recalculé à chaque enregistrement par evaluerDiligence(), conservé pour
  -- l'afficher dans les listes sans réévaluer chaque dossier.
  statut TEXT NOT NULL CHECK (statut IN ('a_completer', 'incomplet', 'complet')),
  -- Le texte du formulaire de collecte, analysé par RegulAI (canal « formulaire »).
  formulaire_analyse_id UUID REFERENCES analyses(id) ON DELETE SET NULL,
  -- Trace de l'alerte au client (art. 28.3 RGPD) et de sa décision.
  alerte_envoyee_le TIMESTAMPTZ,
  decision TEXT CHECK (decision IN ('envoi_suspendu', 'pieces_completees', 'envoi_maintenu')),
  decision_le TIMESTAMPTZ,
  decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_diligences_user ON diligences (user_id);
