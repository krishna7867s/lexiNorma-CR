-- 008: Gobernanza de datos Ley N.° 8968 (versiones de políticas, consentimientos y motivo de baja)
CREATE TABLE IF NOT EXISTS public.versiones_politicas (
  id_politica bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tipo varchar(20) NOT NULL CHECK (tipo IN ('privacidad', 'terminos')),
  version varchar(30) NOT NULL,
  contenido text NOT NULL,
  vigente_desde timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tipo, version)
);

CREATE TABLE IF NOT EXISTS public.consentimientos_usuario (
  id_consentimiento bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_usuario bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  id_politica bigint NOT NULL REFERENCES public.versiones_politicas(id_politica),
  aceptado boolean NOT NULL DEFAULT true,
  fecha_aceptacion timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.solicitudes_eliminacion_datos
  ADD COLUMN IF NOT EXISTS motivo text;

INSERT INTO public.versiones_politicas (tipo, version, contenido, vigente_desde)
VALUES
  ('privacidad', '2026-12-01', 'Política de Privacidad y Tratamiento de Datos Personales conforme a la Ley N.° 8968 de Costa Rica.', '2026-12-01T00:00:00Z'),
  ('terminos', '2026-12-01', 'Términos y Condiciones de Uso de LexiNorma CR y límites de responsabilidad de los agentes de IA.', '2026-12-01T00:00:00Z')
ON CONFLICT (tipo, version) DO NOTHING;

-- Roles iniciales requeridos por la plataforma
INSERT INTO public.roles (nombre, descripcion)
VALUES
  ('Cliente', 'Acceso a expedientes asignados, consulta contractual y triaje de consultas'),
  ('Colaborador', 'Gestión operativa de facturas, consultas, comunicados y análisis contractual'),
  ('Auditor', 'Lectura de métricas agregadas, conversiones, privacidad y bitácora de agentes'),
  ('Administrador', 'Alcance institucional sobre agentes, integraciones y auditoría')
ON CONFLICT (nombre) DO NOTHING;
