BEGIN;

-- Hitos del proceso de cada expediente (línea de tiempo del portal de clientes).
CREATE TABLE IF NOT EXISTS public.expediente_hitos (
  id_hito bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_expediente bigint NOT NULL REFERENCES public.expedientes(id_expediente) ON DELETE CASCADE,
  orden smallint NOT NULL CHECK (orden > 0),
  nombre varchar(120) NOT NULL,
  descripcion varchar(300) NULL,
  estado varchar(20) NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('completado', 'en_curso', 'pendiente')),
  fecha date NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id_expediente, orden)
);

-- Firmas que el cliente debe realizar sobre documentos del expediente.
CREATE TABLE IF NOT EXISTS public.firmas_pendientes (
  id_firma bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_expediente bigint NOT NULL REFERENCES public.expedientes(id_expediente) ON DELETE CASCADE,
  documento varchar(160) NOT NULL,
  fecha_limite date NULL,
  estado varchar(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'firmada')),
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expediente_hitos_expediente ON public.expediente_hitos (id_expediente, orden);
CREATE INDEX IF NOT EXISTS idx_firmas_pendientes_expediente ON public.firmas_pendientes (id_expediente, estado);

-- Igual que las demás tablas internas: solo el backend accede, nunca la API pública de Supabase.
ALTER TABLE public.expediente_hitos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.firmas_pendientes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expediente_hitos FROM anon, authenticated;
REVOKE ALL ON public.firmas_pendientes FROM anon, authenticated;

COMMIT;
