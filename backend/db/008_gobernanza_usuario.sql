-- 008: Gobernanza de datos Ley N.° 8968 (consentimientos y motivo de baja)
CREATE TABLE IF NOT EXISTS public.consentimientos_usuario (
  id_consentimiento bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  tipo_documento varchar(20) NOT NULL CHECK (tipo_documento IN ('privacidad', 'terminos')),
  version_documento varchar(30) NOT NULL,
  aceptado_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.solicitudes_eliminacion_datos
  ADD COLUMN IF NOT EXISTS motivo text;

-- Roles iniciales requeridos por la plataforma
INSERT INTO public.roles (nombre, descripcion)
VALUES
  ('Cliente', 'Acceso a expedientes asignados, consulta contractual y triaje de consultas'),
  ('Colaborador', 'Gestión operativa de facturas, consultas, comunicados y análisis contractual'),
  ('Auditor', 'Lectura de métricas agregadas, conversiones, privacidad y bitácora de agentes'),
  ('Administrador', 'Alcance institucional sobre agentes, integraciones y auditoría')
ON CONFLICT (nombre) DO NOTHING;
