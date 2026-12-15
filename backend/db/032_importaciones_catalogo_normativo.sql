BEGIN;

CREATE TABLE IF NOT EXISTS public.importaciones_catalogo_normativo (
  id_importacion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sha256 char(64) NOT NULL UNIQUE CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  nombre_archivo text NOT NULL CHECK (length(nombre_archivo) BETWEEN 1 AND 160),
  cantidad_normas integer NOT NULL CHECK (cantidad_normas >= 0),
  cantidad_articulos integer NOT NULL CHECK (cantidad_articulos >= 0),
  fecha_extraccion_minima date NOT NULL,
  fecha_extraccion_maxima date NOT NULL,
  importada_en timestamptz NOT NULL DEFAULT now(),
  CHECK (fecha_extraccion_minima <= fecha_extraccion_maxima)
);

REVOKE ALL ON public.importaciones_catalogo_normativo FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.importaciones_catalogo_normativo TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.importaciones_catalogo_normativo_id_importacion_seq TO service_role;

COMMIT;
