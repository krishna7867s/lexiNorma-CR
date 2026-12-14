BEGIN;

-- Catálogo normativo oficial (SINALEVI / PGR). Se carga con backend/scripts/importarCatalogoLeyes.js.
-- Ley y artículo se guardan como fuente de consulta; no contienen datos personales.

CREATE TABLE IF NOT EXISTS public.catalogo_leyes (
  scij_id bigint PRIMARY KEY,
  identificador text NOT NULL,
  titulo text NOT NULL,
  tipo text NOT NULL,
  fecha_norma date,
  estado text NOT NULL CHECK (estado IN ('vigente', 'derogada', 'sin_confirmar')),
  version text,
  fuente_url text NOT NULL,
  fecha_extraccion date NOT NULL,
  ruta_origen text NOT NULL UNIQUE,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.catalogo_articulos (
  scij_id bigint NOT NULL REFERENCES public.catalogo_leyes (scij_id) ON DELETE CASCADE,
  orden integer NOT NULL CHECK (orden >= 0),
  etiqueta text NOT NULL,
  texto text NOT NULL,
  busqueda tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('spanish', coalesce(etiqueta, '')), 'A') ||
    setweight(to_tsvector('spanish', coalesce(texto, '')), 'B')
  ) STORED,
  PRIMARY KEY (scij_id, orden)
);

CREATE INDEX IF NOT EXISTS catalogo_articulos_busqueda_idx ON public.catalogo_articulos USING GIN (busqueda);
CREATE INDEX IF NOT EXISTS catalogo_leyes_identificador_idx ON public.catalogo_leyes (identificador);
CREATE INDEX IF NOT EXISTS catalogo_leyes_estado_idx ON public.catalogo_leyes (estado);

COMMIT;
