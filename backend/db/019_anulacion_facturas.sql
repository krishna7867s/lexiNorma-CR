BEGIN;

ALTER TABLE public.facturas
  ADD COLUMN IF NOT EXISTS anulado_por bigint REFERENCES public.usuarios(id_usuario),
  ADD COLUMN IF NOT EXISTS anulado_en timestamptz,
  ADD COLUMN IF NOT EXISTS motivo_anulacion varchar(500),
  ADD CONSTRAINT facturas_estado_revision_check
    CHECK (estado_revision IN ('borrador', 'pendiente_revision', 'confirmada', 'anulada'));

COMMIT;
