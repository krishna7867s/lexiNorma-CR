import { createHash, timingSafeEqual } from 'node:crypto'
import { Router, json } from 'express'
import { agentLog, fail, id, transaction } from '../services/agentAccess.js'
import { readInvoice } from '../services/agentOperations.js'

const digest = value => createHash('sha256').update(value).digest()

export function createAutomationRouter(pool, providers, env = process.env) {
  const router = Router()
  const destination = env.N8N_DEMO_DESTINATION ?? 'buzon5@lexinorma.example'

  function authenticate(key, demo = false) {
    const secret = env[key]
    return (req, res, next) => {
      if (!secret || secret.length < 32 || (demo && !providers.simulated)) {
        return res.status(503).json({ error: { message: 'Automatización no habilitada.' } })
      }
      const header = req.get('authorization') ?? ''
      if (!timingSafeEqual(digest(header), digest(`Bearer ${secret}`))) {
        return res.status(401).json({ error: { message: 'Credencial de automatización inválida.' } })
      }
      next()
    }
  }

  function demoInbox() {
    if (!/^[\w.+-]+@lexinorma\.example$/.test(destination)) {
      fail(503, 'Configurá un buzón ficticio en lexinorma.example.')
    }
    return destination
  }

  async function log(db, action, state, status = 200) {
    await db.query(
      `INSERT INTO public.bitacoras_integraciones (servicio, endpoint_accion, estado_http, exito, detalle_respuesta)
       VALUES ('n8n', $1, $2, $3, $4)`, [action, status, status < 400, state],
    )
  }

  function run(path, action, envKey, demo, operation) {
    router.post(path, authenticate(envKey, demo), json({ limit: '16kb' }), async (req, res) => {
      let outcome
      try {
        outcome = await transaction(pool, async db => {
          const result = await operation(db, req.body ?? {})
          await log(db, action, result.aviso_registrado ? 'Aviso simulado registrado' :
            result.desactualizada ? 'Lectura sin actualizar' : 'Operación completada',
            result.http ?? 200)
          return result
        })
      } catch (error) {
        await log(pool, action, 'Operación rechazada o fallida', error.status ?? 500)
        throw error
      }
      const { http = 200, ...data } = outcome
      res.status(http).json(data)
    })
  }

  run('/facturas', 'Recepción de factura ficticia', 'N8N_INVOICE_TOKEN', true, async (db, body) => {
    const recipient = demoInbox()
    if (body.expediente !== 'DEMO-001' || !/^N8N-DEMO-[\w-]{1,48}$/.test(body.numero ?? '') ||
        !['0000000000', '0000000001', '0000000002'].includes(body.identificacion) ||
        body.emisor !== 'Proveedor ficticio LexiNorma') {
      fail(400, 'Usá la factura ficticia del flujo de demostración.')
    }
    const { rows: [user] } = await db.query(
      `SELECT u.id_usuario AS "userId" FROM public.usuarios u
       JOIN public.expedientes e ON e.id_abogado_responsable = u.id_usuario
       WHERE e.codigo_caso = 'DEMO-001' AND u.correo = 'colaborador5@lexinorma.example' AND u.estado = 'activo'
         AND EXISTS (SELECT 1 FROM public.usuario_roles ur JOIN public.roles r USING (id_rol)
                     WHERE ur.id_usuario = u.id_usuario AND r.nombre = 'Colaborador')`,
    )
    if (!user) fail(503, 'Prepará la cuenta Colaborador de la demo.')
    const actor = { ...user, role: 'Colaborador' }
    const invoice = await readInvoice(db, actor, body, providers, { retry: true })
    const { rowCount } = await db.query(
      `UPDATE public.facturas SET aviso_demo_en = now()
       WHERE id_factura = $1 AND aviso_demo_en IS NULL`, [invoice.id],
    )
    if (invoice.creado) await agentLog(db, 'facturas', actor,
      invoice.estado === 'pendiente_revision' ? 'pendiente' : 'completada', 'Recepción automatizada ficticia')
    return { ...invoice, aviso_registrado: rowCount === 1, destinatario_simulado: recipient }
  })

  run('/tipo-cambio', 'Sincronización de tipo de cambio', 'N8N_EXCHANGE_TOKEN', false, async db => {
    const rate = await providers.refreshExchange(db)
    return { ...rate, http: rate.fecha ? 200 : 503 }
  })

  run('/bajas', 'Resolución ficticia de baja', 'N8N_REMOVAL_TOKEN', true, async (db, body) => {
    const recipient = demoInbox()
    const { rows: [record] } = await db.query(
      `SELECT s.id_solicitud::text AS id, s.id_usuario, s.estado, s.identidad_confirmada, s.aviso_demo_en
       FROM public.solicitudes_eliminacion_datos s JOIN public.usuarios u USING (id_usuario)
       WHERE s.id_solicitud = $1 AND s.es_demo
         AND u.correo ~ '^baja5-(confirmada|pendiente)(-[a-z0-9]{1,16})?@lexinorma[.]example$'
       FOR UPDATE OF s`, [id(body.id)],
    )
    if (!record) fail(404, 'La solicitud ficticia no está disponible.')
    if (!record.identidad_confirmada || !['confirmada', 'resuelta'].includes(record.estado)) {
      fail(409, 'La solicitud requiere confirmación de identidad.')
    }
    const resolved = record.estado === 'confirmada'
    if (resolved) {
      await db.query(
        `UPDATE public.usuarios SET estado = 'inactivo', actualizado_en = now()
         WHERE id_usuario = $1`, [record.id_usuario],
      )
      await db.query(
        `UPDATE public.tokens_cuenta SET usado_en = now() WHERE id_usuario = $1 AND usado_en IS NULL`, [record.id_usuario],
      )
    }
    await db.query(
      `UPDATE public.solicitudes_eliminacion_datos
       SET estado = 'resuelta', fecha_resolucion = COALESCE(fecha_resolucion, now()),
           aviso_demo_en = COALESCE(aviso_demo_en, now()),
           detalle_retencion_legal = 'Demostración. Acceso revocado y folio ficticio conservado.'
       WHERE id_solicitud = $1 AND (estado = 'confirmada' OR aviso_demo_en IS NULL)`, [record.id],
    )
    return { id: record.id, estado: 'resuelta', resuelta_ahora: resolved,
      aviso_registrado: !record.aviso_demo_en, destinatario_simulado: recipient }
  })

  return router
}
