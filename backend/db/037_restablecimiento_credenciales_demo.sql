BEGIN;

ALTER TABLE lexinorma_private.auditoria_general
  DROP CONSTRAINT IF EXISTS auditoria_general_accion_check;
ALTER TABLE lexinorma_private.auditoria_general
  ADD CONSTRAINT auditoria_general_accion_check CHECK (accion IN (
    'inicio_sesion', 'acceso_fallido', 'cierre_sesion', 'apertura_cita',
    'cambio_rol_activo', 'asignacion_rol', 'retiro_rol', 'desactivacion_usuario',
    'aprobacion_factura', 'aprobacion_comunicado', 'baja_cuenta', 'creacion_usuario',
    'solicitud_registro', 'aprobacion_solicitud', 'rechazo_solicitud',
    'restablecimiento_admin', 'restablecimiento_credenciales_demo'
  ));

ALTER TABLE lexinorma_private.bitacora_seguridad
  DROP CONSTRAINT IF EXISTS bitacora_seguridad_accion_check;
ALTER TABLE lexinorma_private.bitacora_seguridad
  ADD CONSTRAINT bitacora_seguridad_accion_check CHECK (accion IN (
    'bloqueo_acceso', 'desbloqueo_manual', 'desbloqueo_por_expiracion',
    'cambio_rol_activo', 'asignacion_rol', 'retiro_rol', 'desactivacion_usuario',
    'creacion_usuario', 'solicitud_registro', 'aprobacion_solicitud',
    'rechazo_solicitud', 'restablecimiento_admin', 'restablecimiento_credenciales_demo'
  ));

COMMIT;
