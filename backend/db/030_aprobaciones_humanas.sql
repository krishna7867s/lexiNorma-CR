BEGIN;

CREATE TABLE IF NOT EXISTS public.aprobaciones (
  id_aprobacion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_factura bigint NULL REFERENCES public.facturas(id_factura) ON DELETE RESTRICT,
  id_comunicado bigint NULL REFERENCES public.comunicados(id_comunicado) ON DELETE RESTRICT,
  id_usuario bigint NULL REFERENCES public.usuarios(id_usuario) ON DELETE RESTRICT,
  decision varchar(24) NOT NULL CHECK (decision IN (
    'confirmar_factura', 'aprobar_comunicado', 'descartar_comunicado'
  )),
  comentario varchar(500) NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (id_factura IS NOT NULL AND id_comunicado IS NULL AND decision = 'confirmar_factura') OR
    (id_factura IS NULL AND id_comunicado IS NOT NULL AND decision IN ('aprobar_comunicado', 'descartar_comunicado'))
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_aprobaciones_factura
  ON public.aprobaciones (id_factura) WHERE id_factura IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_aprobaciones_comunicado
  ON public.aprobaciones (id_comunicado) WHERE id_comunicado IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_aprobaciones_creado_en
  ON public.aprobaciones (creado_en DESC, id_aprobacion DESC);

ALTER TABLE public.aprobaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aprobaciones FROM PUBLIC, anon, authenticated;

INSERT INTO public.aprobaciones (id_factura, id_usuario, decision, creado_en)
SELECT id_factura, confirmado_por, 'confirmar_factura', COALESCE(confirmado_en, creado_en)
FROM public.facturas
WHERE estado_revision = 'confirmada'
ON CONFLICT DO NOTHING;

INSERT INTO public.aprobaciones (id_comunicado, id_usuario, decision, comentario, creado_en)
SELECT id_comunicado, revisado_por,
       CASE WHEN estado = 'aprobado' THEN 'aprobar_comunicado' ELSE 'descartar_comunicado' END,
       comentario_revision,
       COALESCE(aprobado_en, descartado_en, creado_en)
FROM public.comunicados
WHERE estado IN ('aprobado', 'descartado')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION lexinorma_private.proteger_aprobaciones()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'El registro de aprobaciones solo admite inserciones';
END;
$$;

DROP TRIGGER IF EXISTS aprobaciones_solo_insercion ON public.aprobaciones;
CREATE TRIGGER aprobaciones_solo_insercion
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.aprobaciones
FOR EACH STATEMENT EXECUTE FUNCTION lexinorma_private.proteger_aprobaciones();

COMMIT;
