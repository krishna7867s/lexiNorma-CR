-- Tipo de cambio USD/CRC desde la API pública de Hacienda (sin credencial).
-- Se conserva la tabla antigua tipos_cambio_bccr para no borrar historial.
-- La app y las nuevas sincronizaciones leen exclusivamente esta tabla.
CREATE TABLE IF NOT EXISTS public.tipos_cambio (
  id_tipo_cambio bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fecha date NOT NULL UNIQUE,
  compra numeric(10,4) NOT NULL CHECK (compra > 0),
  venta numeric(10,4) NOT NULL CHECK (venta >= compra),
  fuente varchar(30) NOT NULL CHECK (fuente IN ('Hacienda', 'Hacienda simulado')),
  creado_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tipos_cambio ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tipos_cambio FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.tipos_cambio TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.tipos_cambio_id_tipo_cambio_seq TO service_role;
