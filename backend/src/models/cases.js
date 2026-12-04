const clientDocuments = `FROM public.documentos d
  JOIN public.expedientes e ON e.id_expediente = d.id_expediente
  WHERE e.id_cliente = $1 AND e.codigo_caso = $2 AND d.nivel_acceso = 'cliente'`

const documentFields = `d.id_documento::text AS id, d.titulo AS title, d.version,
  d.fecha_vigencia_inicio::text AS "validFrom", d.fecha_vigencia_fin::text AS "validUntil",
  d.estado_vigencia AS status, d.estado_indexacion AS "indexStatus",
  d.motivo_revision AS "reviewReason"`

export function createCases(pool) {
  return {
    async listForClient(userId) {
      const { rows } = await pool.query(
        `SELECT codigo_caso AS code, titulo AS title, estado AS status
         FROM public.expedientes WHERE id_cliente = $1 ORDER BY codigo_caso`,
        [userId],
      )
      return rows
    },

    async findForClient(userId, code) {
      const { rows } = await pool.query(
        `SELECT codigo_caso AS code, titulo AS title, estado AS status, descripcion AS description
         FROM public.expedientes WHERE id_cliente = $1 AND codigo_caso = $2`,
        [userId, code],
      )
      const record = rows[0]
      if (!record) return

      const documents = await pool.query(
        `SELECT ${documentFields} ${clientDocuments}
         ORDER BY d.titulo, d.version DESC, d.id_documento`,
        [userId, code],
      )
      return { ...record, documents: documents.rows }
    },

    async findDocumentForClient(userId, code, documentId) {
      const { rows } = await pool.query(
        `SELECT ${documentFields}, COALESCE((
           SELECT jsonb_agg(
             jsonb_build_object('id', f.id_fragmento::text, 'number', f.numero_seccion,
                                'text', f.contenido_texto, 'page', f.pagina_pdf)
             ORDER BY f.id_fragmento
           ) FROM public.fragmentos_rag f WHERE f.id_documento = d.id_documento
         ), '[]'::jsonb) AS sections,
         CASE WHEN d.categoria = 'contrato' THEN (
           SELECT jsonb_agg(jsonb_build_object(
             'id', v.id_documento::text, 'version', v.version,
             'indexStatus', v.estado_indexacion, 'reviewReason', v.motivo_revision,
             'validFrom', v.fecha_vigencia_inicio::text, 'validUntil', v.fecha_vigencia_fin::text,
             'clauseId', (
               SELECT f.id_fragmento::text FROM public.fragmentos_rag f
               WHERE f.id_documento = v.id_documento AND f.numero_seccion = '4'
                 AND v.estado_indexacion = 'indexado'
                 AND v.estado_vigencia IN ('vigente', 'historico')
               ORDER BY f.id_fragmento LIMIT 1
             )
           ) ORDER BY v.version DESC, v.id_documento DESC)
           FROM public.documentos v
           WHERE v.id_expediente = d.id_expediente AND v.titulo = d.titulo
             AND v.categoria = d.categoria AND v.nivel_acceso = 'cliente'
         ) END AS history
         ${clientDocuments} AND d.id_documento = $3`,
        [userId, code, documentId],
      )
      return rows[0]
    },
  }
}
