-- RF-10/11/17: estado del borrador, validación y trazabilidad de la tasa.
ALTER TABLE public.facturas
  ADD COLUMN IF NOT EXISTS estado_revision varchar(24) NOT NULL DEFAULT 'pendiente_revision',
  ADD COLUMN IF NOT EXISTS validacion_hacienda varchar(24) NOT NULL DEFAULT 'pendiente',
  ADD COLUMN IF NOT EXISTS fecha_tipo_cambio date,
  ADD COLUMN IF NOT EXISTS fuente_tipo_cambio varchar(20),
  ADD COLUMN IF NOT EXISTS confirmado_por bigint REFERENCES public.usuarios(id_usuario),
  ADD COLUMN IF NOT EXISTS confirmado_en timestamptz;

-- RF-12/18: la respuesta visible al cliente tiene su propio campo.
ALTER TABLE public.tickets_consultas
  ADD COLUMN IF NOT EXISTS respuesta_enviada text,
  ADD COLUMN IF NOT EXISTS respondido_por bigint REFERENCES public.usuarios(id_usuario),
  ADD COLUMN IF NOT EXISTS respondido_en timestamptz;

-- RF-15: conservar borradores editables fuera de las bitácoras.
CREATE TABLE IF NOT EXISTS public.comunicados (
  id_comunicado bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  autor bigint NOT NULL REFERENCES public.usuarios(id_usuario),
  texto text NOT NULL,
  estado varchar(12) NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'aprobado')),
  creado_en timestamptz NOT NULL DEFAULT now(),
  aprobado_en timestamptz
);
ALTER TABLE public.comunicados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.comunicados FROM PUBLIC, anon, authenticated;
