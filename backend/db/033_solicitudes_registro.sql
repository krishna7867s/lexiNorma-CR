BEGIN;

ALTER TABLE public.usuarios
  DROP CONSTRAINT IF EXISTS usuarios_estado_check,
  ADD CONSTRAINT usuarios_estado_check
    CHECK (estado IN ('pendiente', 'activo', 'inactivo', 'suspendido', 'rechazado'));

ALTER TABLE lexinorma_private.bitacora_seguridad
  DROP CONSTRAINT IF EXISTS bitacora_seguridad_accion_check,
  ADD CONSTRAINT bitacora_seguridad_accion_check CHECK (
    accion IN ('bloqueo_acceso', 'desbloqueo_manual', 'desbloqueo_por_expiracion', 'cambio_rol_activo',
               'asignacion_rol', 'retiro_rol', 'desactivacion_usuario', 'creacion_usuario',
               'solicitud_registro', 'aprobacion_solicitud', 'rechazo_solicitud')
  );

ALTER TABLE lexinorma_private.auditoria_general
  DROP CONSTRAINT IF EXISTS auditoria_general_accion_check,
  ADD CONSTRAINT auditoria_general_accion_check CHECK (
    accion IN ('inicio_sesion', 'acceso_fallido', 'cierre_sesion', 'apertura_cita',
               'cambio_rol_activo', 'asignacion_rol', 'retiro_rol', 'desactivacion_usuario',
               'aprobacion_factura', 'aprobacion_comunicado', 'baja_cuenta', 'creacion_usuario',
               'solicitud_registro', 'aprobacion_solicitud', 'rechazo_solicitud')
  );

COMMIT;
