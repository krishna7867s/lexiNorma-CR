BEGIN;

ALTER TABLE lexinorma_private.bitacora_seguridad
  ADD COLUMN IF NOT EXISTS antes jsonb,
  ADD COLUMN IF NOT EXISTS despues jsonb,
  DROP CONSTRAINT IF EXISTS bitacora_seguridad_accion_check;

ALTER TABLE lexinorma_private.bitacora_seguridad
  ADD CONSTRAINT bitacora_seguridad_accion_check CHECK (
    accion IN ('bloqueo_acceso', 'desbloqueo_manual', 'desbloqueo_por_expiracion', 'cambio_rol_activo',
               'asignacion_rol', 'retiro_rol', 'desactivacion_usuario')
  );

COMMIT;
