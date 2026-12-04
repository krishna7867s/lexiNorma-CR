BEGIN;

ALTER TABLE public.fragmentos_rag ADD COLUMN IF NOT EXISTS pagina_pdf integer
  CHECK (pagina_pdf > 0);
ALTER TABLE public.documentos ADD COLUMN IF NOT EXISTS motivo_revision varchar(40);

CREATE UNIQUE INDEX IF NOT EXISTS uq_contrato_version
  ON public.documentos (id_expediente, titulo, version)
  WHERE categoria = 'contrato';

CREATE UNIQUE INDEX IF NOT EXISTS uq_contrato_inicio
  ON public.documentos (id_expediente, titulo, fecha_vigencia_inicio)
  WHERE categoria = 'contrato';

CREATE SCHEMA IF NOT EXISTS lexinorma_private;
REVOKE ALL ON SCHEMA lexinorma_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS lexinorma_private.contratos_pdf (
  id_documento bigint PRIMARY KEY REFERENCES public.documentos(id_documento) ON DELETE CASCADE,
  sha256 char(64) NOT NULL,
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 10485760)
);
ALTER TABLE lexinorma_private.contratos_pdf ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lexinorma_private.contratos_pdf FROM PUBLIC, anon, authenticated;

COMMIT;
