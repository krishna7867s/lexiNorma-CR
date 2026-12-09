BEGIN;

ALTER TABLE public.comunicados
  DROP CONSTRAINT IF EXISTS comunicados_estado_check,
  ADD CONSTRAINT comunicados_estado_check CHECK (estado IN ('borrador', 'aprobado', 'descartado')),
  ADD COLUMN IF NOT EXISTS revisado_por bigint REFERENCES public.usuarios(id_usuario),
  ADD COLUMN IF NOT EXISTS comentario_revision text,
  ADD COLUMN IF NOT EXISTS descartado_en timestamptz;

COMMIT;
