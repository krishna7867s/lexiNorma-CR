BEGIN;

ALTER TABLE public.documentos
  DROP CONSTRAINT IF EXISTS documentos_estado_vigencia_check,
  ADD CONSTRAINT documentos_estado_vigencia_check
    CHECK (estado_vigencia IN ('vigente', 'historico', 'borrador', 'sustituida', 'derogada', 'retirada')),
  DROP CONSTRAINT IF EXISTS documentos_estado_indexacion_check,
  ADD CONSTRAINT documentos_estado_indexacion_check
    CHECK (estado_indexacion IN ('pendiente', 'indexado', 'error', 'retirado')),
  ADD COLUMN IF NOT EXISTS retirado_en timestamptz;

COMMIT;
