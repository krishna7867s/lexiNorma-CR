BEGIN;
LOCK TABLE public.documentos, public.fragmentos_rag IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO public.documentos (
  id_expediente, titulo, categoria, version, fecha_vigencia_inicio, fecha_vigencia_fin,
  estado_vigencia, estado_indexacion, nivel_acceso, ruta_archivo, subido_por
)
SELECT e.id_expediente, 'Contrato ficticio de servicios', 'contrato', v.numero, v.inicio, v.fin,
       v.estado, 'indexado', 'cliente', 'demo/contrato/' || e.codigo_caso || '/v' || v.numero,
       COALESCE(e.id_abogado_responsable, e.id_cliente)
FROM public.expedientes e
CROSS JOIN (VALUES
  (1, DATE '2026-01-01', DATE '2026-05-31', 'historico'),
  (2, DATE '2026-06-01', NULL::date, 'vigente')
) AS v(numero, inicio, fin, estado)
WHERE e.codigo_caso = 'DEMO-001'
  AND NOT EXISTS (
    SELECT 1 FROM public.documentos d WHERE d.id_expediente = e.id_expediente
      AND d.ruta_archivo = 'demo/contrato/' || e.codigo_caso || '/v' || v.numero
  );

INSERT INTO public.fragmentos_rag (id_documento, numero_seccion, contenido_texto)
SELECT d.id_documento, '4',
       'Cláusula 4. Para terminar el contrato, se exige un preaviso de ' ||
       CASE d.version WHEN 1 THEN '10' ELSE '30' END || ' días.'
FROM public.documentos d JOIN public.expedientes e USING (id_expediente)
WHERE e.codigo_caso = 'DEMO-001' AND d.version IN (1, 2)
  AND d.ruta_archivo = 'demo/contrato/DEMO-001/v' || d.version
  AND NOT EXISTS (
    SELECT 1 FROM public.fragmentos_rag f WHERE f.id_documento = d.id_documento AND f.numero_seccion = '4'
  );

COMMIT;
