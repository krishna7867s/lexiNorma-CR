BEGIN;

CREATE TABLE IF NOT EXISTS lexinorma_private.borradores_contradicciones (
  id_bitacora bigint PRIMARY KEY REFERENCES public.bitacoras_agentes(id_bitacora) ON DELETE CASCADE,
  id_expediente bigint NOT NULL REFERENCES public.expedientes(id_expediente) ON DELETE CASCADE,
  id_fragmento bigint REFERENCES public.fragmentos_rag(id_fragmento) ON DELETE SET NULL,
  fecha_referencia date NOT NULL,
  resultado jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_borradores_contradicciones_expediente
  ON lexinorma_private.borradores_contradicciones (id_expediente, id_bitacora DESC);

ALTER TABLE lexinorma_private.borradores_contradicciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lexinorma_private.borradores_contradicciones FROM PUBLIC, anon, authenticated;

COMMIT;
