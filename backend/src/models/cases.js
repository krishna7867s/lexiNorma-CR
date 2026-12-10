import { fail, field, id, transaction } from '../services/agentAccess.js'
import { assignedCollaborator } from '../services/caseAccess.js'
import { historicalContractStates } from '../services/contractValidity.js'

const statuses = ['Abierto', 'En trámite', 'Cerrado']
const managementFields = `id_expediente::text AS id, codigo_caso AS code, titulo AS title,
  descripcion AS description, estado AS status, id_cliente::text AS client,
  id_abogado_responsable::text AS collaborator`

function caseFields(body) {
  const code = field(body.codigo, 30, 'código').toUpperCase()
  if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(code)) fail(400, 'Usá letras, números y guiones en el código.')
  const title = field(body.titulo, 160, 'título')
  const description = body.descripcion == null || body.descripcion === ''
    ? null : field(body.descripcion, 2000, 'descripción')
  const status = body.estado ?? 'Abierto'
  if (!statuses.includes(status)) fail(400, 'Elegí un estado válido.')
  return [code, title, description, status]
}

const assignees = `SELECT DISTINCT u.id_usuario, u.nombre_completo, r.nombre AS rol
  FROM public.usuarios u
  JOIN public.usuario_roles ur USING (id_usuario)
  JOIN public.roles r USING (id_rol)
  WHERE u.estado = 'activo' AND r.nombre IN ('Cliente', 'Colaborador')`

const clientDocuments = `FROM public.documentos d
  JOIN public.expedientes e ON e.id_expediente = d.id_expediente
  WHERE e.id_cliente = $1 AND e.codigo_caso = $2 AND d.nivel_acceso = 'cliente'`

const documentFields = `d.id_documento::text AS id, d.titulo AS title, d.version,
  d.fecha_vigencia_inicio::text AS "validFrom", d.fecha_vigencia_fin::text AS "validUntil",
  d.estado_vigencia AS status, d.estado_indexacion AS "indexStatus",
  d.motivo_revision AS "reviewReason"`

// Las tablas de hitos y firmas se crean con su migración en Supabase. Mientras no existan,
// el portal muestra estados vacíos en vez de fallar toda la ficha del expediente.
async function optionalRows(pool, sql, params) {
  try {
    return (await pool.query(sql, params)).rows
  } catch (error) {
    if (error.code === '42P01') return []
    throw error
  }
}

export function createCases(pool) {
  return {
    async listManaged(actor) {
      const { rows } = await pool.query(
        `SELECT ${managementFields} FROM public.expedientes e
         WHERE ($1 = 'Administrador' OR ${assignedCollaborator('$2')})
         ORDER BY codigo_caso`, [actor.role, actor.userId],
      )
      return rows
    },

    async updateManaged(actor, caseId, body) {
      const fields = caseFields(body)
      try {
        return await transaction(pool, async db => {
          const { rows: [current] } = await db.query(
            `SELECT ${managementFields} FROM public.expedientes e WHERE id_expediente = $1
             AND ($2 = 'Administrador' OR ${assignedCollaborator('$3')}) FOR UPDATE`,
            [caseId, actor.role, actor.userId],
          )
          if (!current) fail(404, 'El expediente no está disponible.')
          if (current.status.toLowerCase() === 'cerrado') fail(409, 'El expediente cerrado es de solo lectura.')
          let { client, collaborator } = current
          if (actor.role === 'Administrador') {
            client = body.cliente === undefined ? client : id(body.cliente)
            collaborator = body.colaborador === undefined ? collaborator : id(body.colaborador)
            const { rows: [valid] } = await db.query(
              `WITH available AS (${assignees})
               SELECT ($1::bigint = $2::bigint OR EXISTS (SELECT 1 FROM available WHERE id_usuario = $1 AND rol = 'Cliente')) AS client,
                      ($3::bigint IS NOT DISTINCT FROM $4::bigint OR EXISTS (SELECT 1 FROM available WHERE id_usuario = $3 AND rol = 'Colaborador')) AS collaborator`,
              [client, current.client, collaborator, current.collaborator],
            )
            if (!valid.client || !valid.collaborator) fail(400, 'Elegí un Cliente y un Colaborador activos.')
          } else if (body.cliente !== undefined || body.colaborador !== undefined) {
            fail(403, 'Solo el Administrador puede cambiar las asignaciones.')
          }
          const { rows: [updated] } = await db.query(
            `UPDATE public.expedientes SET codigo_caso = $1, titulo = $2, descripcion = $3, estado = $4,
               id_cliente = $5, id_abogado_responsable = $6 WHERE id_expediente = $7
             RETURNING ${managementFields}`, [...fields, client, collaborator, caseId],
          )
          if (collaborator && collaborator !== current.collaborator) {
            await db.query(
              'DELETE FROM lexinorma_private.expediente_colaboradores WHERE id_expediente = $1 AND id_usuario = $2',
              [caseId, collaborator],
            )
          }
          return updated
        })
      } catch (error) {
        if (error.code === '23505') fail(409, 'Ya existe un expediente con ese código.')
        throw error
      }
    },

    async listAdditionalCollaborators(caseId) {
      const { rows } = await pool.query(
        `SELECT ARRAY(
           SELECT id_usuario::text FROM lexinorma_private.expediente_colaboradores
           WHERE id_expediente = e.id_expediente ORDER BY id_usuario
         ) AS colaboradores FROM public.expedientes e WHERE e.id_expediente = $1`, [caseId],
      )
      if (!rows.length) fail(404, 'El expediente no está disponible.')
      return rows[0]
    },

    async setAdditionalCollaborator(caseId, userId, assigned) {
      return transaction(pool, async db => {
        const { rows: [record] } = await db.query(
          'SELECT id_abogado_responsable::text AS responsable FROM public.expedientes WHERE id_expediente = $1 FOR UPDATE',
          [caseId],
        )
        if (!record) fail(404, 'El expediente no está disponible.')
        if (!assigned) {
          await db.query(
            'DELETE FROM lexinorma_private.expediente_colaboradores WHERE id_expediente = $1 AND id_usuario = $2',
            [caseId, userId],
          )
          return
        }
        if (record.responsable === userId) fail(409, 'Esa cuenta ya es la responsable del expediente.')
        const { rows: [eligible] } = await db.query(
          `SELECT EXISTS (SELECT 1 FROM (${assignees}) available WHERE id_usuario = $1 AND rol = 'Colaborador') AS ok`,
          [userId],
        )
        if (!eligible.ok) fail(400, 'Elegí un Colaborador activo.')
        await db.query(
          `INSERT INTO lexinorma_private.expediente_colaboradores (id_expediente, id_usuario)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`, [caseId, userId],
        )
      })
    },

    async listAssignees() {
      const { rows } = await pool.query(
        `SELECT id_usuario::text AS id, nombre_completo AS name, rol
         FROM (${assignees}) available ORDER BY nombre_completo, id_usuario`,
      )
      return rows
    },

    async createAssigned(body) {
      const fields = caseFields(body)
      const client = id(body.cliente)
      const collaborator = id(body.colaborador)
      const { rows: [result] } = await pool.query(
        `WITH available AS (${assignees}),
         assignment AS (
           SELECT EXISTS (SELECT 1 FROM available WHERE id_usuario = $5 AND rol = 'Cliente') AS client_ok,
                  EXISTS (SELECT 1 FROM available WHERE id_usuario = $6 AND rol = 'Colaborador') AS collaborator_ok
         ), inserted AS (
           INSERT INTO public.expedientes (codigo_caso, titulo, descripcion, estado, id_cliente, id_abogado_responsable)
           SELECT $1, $2, $3, $4, $5, $6 FROM assignment WHERE client_ok AND collaborator_ok
           ON CONFLICT (codigo_caso) DO NOTHING
           RETURNING ${managementFields}
         )
         SELECT client_ok, collaborator_ok, (SELECT row_to_json(inserted) FROM inserted) AS record
         FROM assignment`, [...fields, client, collaborator],
      )
      if (!result.client_ok || !result.collaborator_ok) fail(400, 'Elegí un Cliente y un Colaborador activos.')
      if (!result.record) fail(409, 'Ya existe un expediente con ese código.')
      return result.record
    },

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
        `SELECT e.id_expediente, codigo_caso AS code, titulo AS title, estado AS status, descripcion AS description,
           (SELECT u.nombre_completo FROM public.usuarios u WHERE u.id_usuario = e.id_abogado_responsable) AS responsable
         FROM public.expedientes e WHERE e.id_cliente = $1 AND e.codigo_caso = $2`,
        [userId, code],
      )
      const { id_expediente: caseId, ...record } = rows[0] ?? {}
      if (!caseId) return

      const documents = await pool.query(
        `SELECT ${documentFields} ${clientDocuments}
         ORDER BY d.titulo, d.version DESC, d.id_documento`,
        [userId, code],
      )
      const [consultas, facturas, hitos, firmas] = await Promise.all([
        pool.query(
          `SELECT count(*)::int AS total,
             count(*) FILTER (WHERE estado IN ('nuevo', 'en_atencion'))::int AS abiertas,
             count(*) FILTER (WHERE estado IN ('respondido', 'cerrado'))::int AS respondidas,
             ROUND((AVG(EXTRACT(EPOCH FROM (respondido_en - creado_en)) / 3600)
               FILTER (WHERE respondido_en IS NOT NULL))::numeric, 1)::float AS "horasRespuesta"
           FROM public.tickets_consultas WHERE id_expediente = $1 AND id_usuario_cliente = $2`,
          [caseId, userId],
        ),
        pool.query(
          `SELECT moneda AS currency, count(*)::int AS count, COALESCE(SUM(total), 0)::float AS total
           FROM public.facturas WHERE id_expediente = $1 AND estado_revision = 'confirmada'
           GROUP BY moneda ORDER BY moneda`,
          [caseId],
        ),
        optionalRows(pool,
          `SELECT orden AS position, nombre AS name, descripcion AS description, estado AS status,
             fecha::text AS date
           FROM public.expediente_hitos WHERE id_expediente = $1 ORDER BY orden`, [caseId]),
        optionalRows(pool,
          `SELECT id_firma::text AS id, documento AS title, fecha_limite::text AS "dueDate"
           FROM public.firmas_pendientes WHERE id_expediente = $1 AND estado = 'pendiente'
           ORDER BY fecha_limite NULLS LAST, id_firma`, [caseId]),
      ])
      return {
        ...record,
        documents: documents.rows,
        consultas: consultas.rows[0],
        facturas: facturas.rows,
        hitos,
        firmas,
      }
    },

    async findDocumentForClient(userId, code, documentId) {
      const { rows } = await pool.query(
        `SELECT ${documentFields}, COALESCE((
           SELECT jsonb_agg(
             jsonb_build_object('id', f.id_fragmento::text, 'number', f.numero_seccion,
                                'text', f.contenido_texto, 'page', f.pagina_pdf)
             ORDER BY f.id_fragmento
           ) FROM public.fragmentos_rag f WHERE f.id_documento = d.id_documento AND d.estado_vigencia <> 'retirada'
         ), '[]'::jsonb) AS sections,
         CASE WHEN d.categoria = 'contrato' THEN (
           SELECT jsonb_agg(jsonb_build_object(
             'id', v.id_documento::text, 'version', v.version,
             'indexStatus', v.estado_indexacion, 'reviewReason', v.motivo_revision, 'status', v.estado_vigencia,
             'validFrom', v.fecha_vigencia_inicio::text, 'validUntil', v.fecha_vigencia_fin::text,
             'clauseId', (
               SELECT f.id_fragmento::text FROM public.fragmentos_rag f
               WHERE f.id_documento = v.id_documento AND f.numero_seccion = '4'
                 AND v.estado_indexacion = 'indexado'
                 AND v.estado_vigencia IN ${historicalContractStates}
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
