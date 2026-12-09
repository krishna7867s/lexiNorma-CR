import { date, fail, field, id } from './agentAccess.js'
import { assignedCollaborator } from './caseAccess.js'

export async function summarizeCurrencies(db, actor, query) {
  const from = date(query.desde)
  const to = date(query.hasta)
  if (from > to) fail(400, 'La fecha inicial debe ser anterior o igual a la fecha final.')
  const caseCode = query.expediente === undefined ? null : field(query.expediente, 30, 'expediente').toUpperCase()
  const after = query.despues === undefined ? '0' : id(query.despues)

  const { rows: [report] } = await db.query(
    `WITH confirmed AS MATERIALIZED (
       SELECT f.id_factura, e.codigo_caso AS expediente, f.fecha_emision, f.moneda, f.total,
         CASE WHEN f.moneda = 'CRC' THEN f.total ELSE f.total_crc_equivalente END AS total_crc,
         f.tipo_cambio_aplicado, f.fecha_tipo_cambio, f.fuente_tipo_cambio
       FROM public.facturas f JOIN public.expedientes e USING (id_expediente)
       WHERE f.estado_revision = 'confirmada' AND f.fecha_emision BETWEEN $1::date AND $2::date
         AND ($3::text IS NULL OR e.codigo_caso = $3)
         AND ($4 IN ('Administrador', 'Auditor') OR ($4 = 'Colaborador' AND ${assignedCollaborator('$5')}))
     ), groups AS (
       SELECT expediente, moneda, count(*)::integer AS cantidad, sum(total)::text AS total,
         sum(total_crc)::text AS total_crc, count(*) FILTER (WHERE total_crc IS NULL)::integer AS sin_equivalente
       FROM confirmed GROUP BY expediente, moneda
     ), page AS (
       SELECT id_factura::text AS id, expediente, fecha_emision::text AS fecha, moneda, total::text,
         total_crc::text, tipo_cambio_aplicado::text AS tasa_bccr, fecha_tipo_cambio::text AS fecha_bccr,
         fuente_tipo_cambio AS fuente_bccr
       FROM confirmed WHERE id_factura > $6 ORDER BY id_factura LIMIT 51
     )
     SELECT COALESCE((SELECT jsonb_agg(g ORDER BY expediente, moneda) FROM groups g), '[]') AS grupos,
       COALESCE((SELECT jsonb_agg(p ORDER BY id::bigint) FROM page p), '[]') AS facturas`,
    [from, to, caseCode, actor.role, actor.userId, after],
  )

  const invoices = report.facturas.slice(0, 50)
  return {
    desde: from, hasta: to, grupos: report.grupos, facturas: invoices,
    siguiente: report.facturas.length > 50 ? invoices.at(-1).id : null,
  }
}
