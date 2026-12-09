import { date, fail, id, transaction } from './agentAccess.js'
import { lockEditableContractCase } from './caseAccess.js'

// A withdrawn version is never eligible, even when the query date is historical.
export const historicalContractStates = "('vigente', 'historico', 'sustituida', 'derogada')"

export async function listContractHistory(db, caseId) {
  const { rows } = await db.query(
    `WITH versions AS (
       SELECT d.* FROM public.documentos d
       WHERE d.id_expediente = $1 AND d.categoria = 'contrato' AND d.nivel_acceso = 'cliente'
     ), coverage AS (
       SELECT id_documento, fecha_vigencia_inicio,
         max(COALESCE(fecha_vigencia_fin, 'infinity'::date)) OVER (
           PARTITION BY titulo ORDER BY fecha_vigencia_inicio, id_documento
           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
         ) AS previous_end
       FROM versions WHERE estado_indexacion = 'indexado' AND estado_vigencia IN ${historicalContractStates}
     )
     SELECT v.id_documento::text AS id, v.titulo AS title, v.version, v.estado_vigencia AS status,
       v.fecha_vigencia_inicio::text AS "validFrom", v.fecha_vigencia_fin::text AS "validUntil",
       v.estado_indexacion AS "indexStatus", v.retirado_en AS "withdrawnAt",
       CASE WHEN c.previous_end >= c.fecha_vigencia_inicio THEN 'solape'
            WHEN c.previous_end < c.fecha_vigencia_inicio - 1 THEN 'hueco' END AS "validityAlert"
     FROM versions v LEFT JOIN coverage c USING (id_documento)
     ORDER BY v.titulo, v.version DESC, v.id_documento DESC`, [caseId],
  )
  return rows
}

export async function changeContractValidity(pool, actor, code, versionId, body) {
  const documentId = id(versionId)
  const { accion, confirmar } = body
  if (!['derogar', 'retirar'].includes(accion) || confirmar !== true) {
    fail(400, 'Elegí y confirmá un cambio de vigencia.')
  }
  const effective = accion === 'derogar' ? date(body.fecha) : null

  return transaction(pool, async db => {
    const caseId = await lockEditableContractCase(db, actor, code)
    const { rows: [version] } = await db.query(
      `SELECT estado_vigencia, estado_indexacion, fecha_vigencia_inicio::text AS inicio,
         fecha_vigencia_fin::text AS fin, (fecha_vigencia_fin + 1)::text AS fin_exclusivo
       FROM public.documentos
       WHERE id_documento = $1 AND id_expediente = $2 AND categoria = 'contrato' AND nivel_acceso = 'cliente'`,
      [documentId, caseId],
    )
    if (!version) fail(404, 'La versión no está disponible.')
    if (version.estado_vigencia === 'retirada' && accion === 'retirar') return { id: documentId, status: 'retirada' }
    if (accion === 'derogar') {
      if (version.estado_indexacion !== 'indexado' || ['retirada', 'borrador'].includes(version.estado_vigencia)) {
        fail(409, 'La versión no admite una derogación.')
      }
      if (effective <= version.inicio || (version.fin_exclusivo && effective > version.fin_exclusivo)) {
        fail(409, 'La fecha de derogación debe estar dentro de la vigencia registrada o ser el día siguiente al cierre.')
      }
      const { rows: [updated] } = await db.query(
        `UPDATE public.documentos SET estado_vigencia = 'derogada', fecha_vigencia_fin = $2::date - 1
         WHERE id_documento = $1 RETURNING id_documento::text AS id, estado_vigencia AS status,
         fecha_vigencia_fin::text AS "validUntil"`, [documentId, effective],
      )
      return updated
    }
    await db.query(
      `UPDATE public.documentos SET estado_vigencia = 'retirada', estado_indexacion = 'retirado',
         retirado_en = CURRENT_TIMESTAMP WHERE id_documento = $1`,
      [documentId],
    )
    return { id: documentId, status: 'retirada' }
  })
}
