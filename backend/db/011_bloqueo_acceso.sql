BEGIN;

ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS fallos_acceso timestamptz[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS acceso_bloqueado_hasta timestamptz;

CREATE INDEX IF NOT EXISTS idx_usuarios_acceso_bloqueado
  ON public.usuarios (acceso_bloqueado_hasta) WHERE acceso_bloqueado_hasta IS NOT NULL;

CREATE TABLE IF NOT EXISTS lexinorma_private.bitacora_seguridad (
  id_evento bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  id_actor bigint REFERENCES public.usuarios(id_usuario),
  accion text NOT NULL CHECK (accion IN ('bloqueo_acceso', 'desbloqueo_manual', 'desbloqueo_por_expiracion')),
  creado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE lexinorma_private.bitacora_seguridad ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lexinorma_private.bitacora_seguridad FROM PUBLIC, anon, authenticated;

COMMIT;
