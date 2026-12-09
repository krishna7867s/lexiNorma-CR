BEGIN;

ALTER TABLE lexinorma_private.bitacora_seguridad
  ADD COLUMN IF NOT EXISTS rol_anterior varchar(40),
  ADD COLUMN IF NOT EXISTS rol_nuevo varchar(40);

ALTER TABLE lexinorma_private.bitacora_seguridad
  DROP CONSTRAINT IF EXISTS bitacora_seguridad_accion_check;

ALTER TABLE lexinorma_private.bitacora_seguridad
  ADD CONSTRAINT bitacora_seguridad_accion_check CHECK (
    accion IN ('bloqueo_acceso', 'desbloqueo_manual', 'desbloqueo_por_expiracion', 'cambio_rol_activo')
  );

COMMIT;
