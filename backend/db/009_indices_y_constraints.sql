-- Índices de consulta frecuente en PostgreSQL (LexiNorma CR)
CREATE INDEX IF NOT EXISTS idx_tokens_cuenta_usuario_tipo
  ON public.tokens_cuenta (id_usuario, tipo)
  WHERE usado_en IS NULL;

CREATE INDEX IF NOT EXISTS idx_documentos_expediente_vigencia
  ON public.documentos (id_expediente, estado_vigencia, estado_indexacion);

CREATE INDEX IF NOT EXISTS idx_facturas_expediente_estado
  ON public.facturas (id_expediente, estado_revision, fecha_emision);

CREATE INDEX IF NOT EXISTS idx_tickets_expediente_cliente
  ON public.tickets_consultas (id_expediente, id_usuario_cliente, estado);

CREATE INDEX IF NOT EXISTS idx_bitacoras_agentes_filtro
  ON public.bitacoras_agentes (nombre_agente, estado_ejecucion, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_consentimientos_usuario_doc
  ON public.consentimientos_usuario (id_usuario, id_politica, fecha_aceptacion DESC);
