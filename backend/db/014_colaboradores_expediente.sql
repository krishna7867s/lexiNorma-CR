BEGIN;

CREATE TABLE IF NOT EXISTS lexinorma_private.expediente_colaboradores (
  id_expediente bigint NOT NULL REFERENCES public.expedientes(id_expediente) ON DELETE CASCADE,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  PRIMARY KEY (id_expediente, id_usuario)
);

CREATE INDEX IF NOT EXISTS idx_expediente_colaboradores_usuario
  ON lexinorma_private.expediente_colaboradores (id_usuario, id_expediente);

ALTER TABLE lexinorma_private.expediente_colaboradores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lexinorma_private.expediente_colaboradores FROM PUBLIC, anon, authenticated;

COMMIT;
