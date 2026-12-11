BEGIN;

CREATE TABLE IF NOT EXISTS lexinorma_private.tareas_contradicciones (
  id_bitacora bigint PRIMARY KEY REFERENCES lexinorma_private.borradores_contradicciones(id_bitacora) ON DELETE CASCADE,
  asignado_a bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  creado_por bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  vence_el date NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  cerrado_en timestamptz,
  cerrado_por bigint REFERENCES public.usuarios(id_usuario),
  CHECK ((cerrado_en IS NULL) = (cerrado_por IS NULL))
);

ALTER TABLE lexinorma_private.tareas_contradicciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lexinorma_private.tareas_contradicciones FROM PUBLIC, anon, authenticated;

COMMIT;
