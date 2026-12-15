BEGIN;

CREATE INDEX IF NOT EXISTS idx_auditoria_general_actor
  ON lexinorma_private.auditoria_general (actor);
CREATE INDEX IF NOT EXISTS idx_bitacora_seguridad_actor
  ON lexinorma_private.bitacora_seguridad (id_actor);
CREATE INDEX IF NOT EXISTS idx_bitacora_seguridad_usuario
  ON lexinorma_private.bitacora_seguridad (id_usuario);
CREATE INDEX IF NOT EXISTS idx_borradores_contradicciones_fragmento
  ON lexinorma_private.borradores_contradicciones (id_fragmento);
CREATE INDEX IF NOT EXISTS idx_tareas_contradicciones_asignado
  ON lexinorma_private.tareas_contradicciones (asignado_a);
CREATE INDEX IF NOT EXISTS idx_tareas_contradicciones_cerrado
  ON lexinorma_private.tareas_contradicciones (cerrado_por);
CREATE INDEX IF NOT EXISTS idx_tareas_contradicciones_creado
  ON lexinorma_private.tareas_contradicciones (creado_por);

CREATE INDEX IF NOT EXISTS idx_aprobaciones_usuario
  ON public.aprobaciones (id_usuario);
CREATE INDEX IF NOT EXISTS idx_comunicados_autor
  ON public.comunicados (autor);
CREATE INDEX IF NOT EXISTS idx_comunicados_revisado_por
  ON public.comunicados (revisado_por);
CREATE INDEX IF NOT EXISTS idx_consentimientos_politica
  ON public.consentimientos_usuario (id_politica);
CREATE INDEX IF NOT EXISTS idx_documentos_subido_por
  ON public.documentos (subido_por);
CREATE INDEX IF NOT EXISTS idx_facturas_anulado_por
  ON public.facturas (anulado_por);
CREATE INDEX IF NOT EXISTS idx_facturas_confirmado_por
  ON public.facturas (confirmado_por);
CREATE INDEX IF NOT EXISTS idx_respuestas_tickets_usuario
  ON public.respuestas_tickets (id_usuario);
CREATE INDEX IF NOT EXISTS idx_tickets_respondido_por
  ON public.tickets_consultas (respondido_por);

COMMIT;
