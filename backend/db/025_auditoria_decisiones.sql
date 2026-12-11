BEGIN;

ALTER TABLE lexinorma_private.auditoria_general
  DROP CONSTRAINT IF EXISTS auditoria_general_accion_check,
  ADD CONSTRAINT auditoria_general_accion_check CHECK (
    accion IN ('inicio_sesion', 'acceso_fallido', 'cierre_sesion', 'apertura_cita',
               'cambio_rol_activo', 'asignacion_rol', 'retiro_rol', 'desactivacion_usuario',
               'aprobacion_factura', 'aprobacion_comunicado', 'baja_cuenta')
  );

COMMIT;
