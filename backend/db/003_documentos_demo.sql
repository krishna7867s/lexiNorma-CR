BEGIN;

-- Serialize repeated demo loads because the existing tables have no unique seed key.
LOCK TABLE public.documentos, public.fragmentos_rag IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO public.documentos (
  id_expediente, titulo, categoria, version, fecha_vigencia_inicio,
  fecha_vigencia_fin, estado_vigencia, estado_indexacion, nivel_acceso,
  ruta_archivo, subido_por
)
SELECT e.id_expediente, d.titulo, 'demo', v.numero, v.inicio, v.fin,
       v.estado, 'pendiente', 'cliente',
       'demo/bloque-4/' || e.codigo_caso || '/v' || v.numero,
       COALESCE(e.id_abogado_responsable, e.id_cliente)
FROM (VALUES
  ('DEMO-001', 'Protocolo ficticio de entrega de respaldos'),
  ('DEMO-002', 'Protocolo ficticio de revisión de actas')
) AS d(codigo, titulo)
JOIN public.expedientes e ON e.codigo_caso = d.codigo
CROSS JOIN (VALUES
  (1, DATE '2026-01-01', DATE '2026-05-31', 'historico'),
  (2, DATE '2026-06-01', NULL::date, 'vigente')
) AS v(numero, inicio, fin, estado)
WHERE NOT EXISTS (
  SELECT 1 FROM public.documentos existente
  WHERE existente.id_expediente = e.id_expediente
    AND existente.ruta_archivo = 'demo/bloque-4/' || e.codigo_caso || '/v' || v.numero
);

INSERT INTO public.fragmentos_rag (id_documento, numero_seccion, contenido_texto)
SELECT d.id_documento, s.seccion, s.contenido
FROM (VALUES
  ('DEMO-001', 1, '1', 'Alcance. Este protocolo ficticio regula la entrega mensual de respaldos.'),
  ('DEMO-001', 1, '2', 'Entrega. La persona responsable registra la recepción en una bitácora.'),
  ('DEMO-001', 2, '1', 'Alcance. Este protocolo ficticio regula la entrega quincenal de respaldos.'),
  ('DEMO-001', 2, '2', 'Entrega. La persona responsable registra la recepción y valida el inventario.'),
  ('DEMO-002', 1, '1', 'Alcance. Este protocolo ficticio regula la revisión de actas ordinarias.'),
  ('DEMO-002', 1, '2', 'Revisión. La secretaría documenta las correcciones antes del archivo.'),
  ('DEMO-002', 2, '1', 'Alcance. Este protocolo ficticio cubre actas ordinarias y extraordinarias.'),
  ('DEMO-002', 2, '2', 'Revisión. La secretaría registra las correcciones y la fecha de aprobación.')
) AS s(codigo, version, seccion, contenido)
JOIN public.expedientes e ON e.codigo_caso = s.codigo
JOIN public.documentos d ON d.id_expediente = e.id_expediente
  AND d.ruta_archivo = 'demo/bloque-4/' || s.codigo || '/v' || s.version
WHERE NOT EXISTS (
  SELECT 1 FROM public.fragmentos_rag f
  WHERE f.id_documento = d.id_documento AND f.numero_seccion = s.seccion
);

COMMIT;
