BEGIN;

ALTER TABLE lexinorma_private.tareas_contradicciones
  ADD COLUMN IF NOT EXISTS recordatorio_en timestamptz;

CREATE INDEX IF NOT EXISTS idx_tareas_recordatorio_pendiente
  ON lexinorma_private.tareas_contradicciones (vence_el)
  WHERE cerrado_en IS NULL AND recordatorio_en IS NULL;

COMMIT;
