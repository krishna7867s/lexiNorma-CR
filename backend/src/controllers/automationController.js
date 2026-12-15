import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { importLawArchive } from '../../scripts/importarCatalogoLeyes.js'
import { extractInvoiceXml } from '../services/invoiceXml.js'
import { agentLog, fail, id, transaction } from '../services/agentAccess.js'
import { readInvoice } from '../services/agentOperations.js'
import { assignedCollaborator } from '../services/caseAccess.js'

export function createAutomationController(pool, providers, env = process.env) {
  const destination = env.N8N_DEMO_DESTINATION ?? 'buzon5@lexinorma.example'

  function demoInbox() {
    if (!/^[\w.+-]+@lexinorma\.example$/.test(destination)) {
      fail(503, 'Configurá un buzón ficticio en lexinorma.example.')
    }
    return destination
  }

  async function log(db, action, state, status = 200) {
    await db.query(
      `INSERT INTO public.bitacoras_integraciones (servicio, endpoint_accion, estado_http, exito, detalle_respuesta)
       VALUES ('n8n', $1, $2, $3, $4)`,
      [action, status, status < 400, state],
    )
  }

  async function executeLogged(action, operation) {
    let outcome
    try {
      outcome = await transaction(pool, async db => {
        const result = await operation(db)
        await log(db, action, result.aviso_registrado ? 'Aviso simulado registrado'
          : result.desactualizada ? 'Lectura sin actualizar' : 'Operación completada',
        result.http ?? 200)
        return result
      })
    } catch (error) {
      await log(pool, action, 'Operación rechazada o fallida', error.status ?? 500)
      throw error
    }
    return outcome
  }

  return {
    async contractReminders(_req, res) {
      const result = await executeLogged('Recordatorios de revisión contractual', async db => {
        const { rowCount } = await db.query(`
          UPDATE lexinorma_private.tareas_contradicciones t
          SET recordatorio_en = now()
          FROM lexinorma_private.borradores_contradicciones d
          JOIN public.expedientes e ON e.id_expediente = d.id_expediente
          WHERE d.id_bitacora = t.id_bitacora AND t.cerrado_en IS NULL
            AND t.recordatorio_en IS NULL AND lower(e.estado) <> 'cerrado'
            AND t.vence_el <= (now() AT TIME ZONE 'America/Costa_Rica')::date + 1`)
        return { recordatorios_registrados: rowCount }
      })
      res.json(result)
    },

    async importLawCatalog(req, res) {
      if (!Buffer.isBuffer(req.body) || req.body.length < 4 || req.body.length > 100 * 1024 * 1024) {
        fail(400, 'El ZIP está vacío o supera el límite permitido.')
      }
      // ZIP starts with PK; reject obvious non-archives before touching disk or the database.
      if (req.body[0] !== 0x50 || req.body[1] !== 0x4b) fail(400, 'El archivo recibido no tiene formato ZIP.')
      const maxAgeDays = Number(env.LAW_CATALOG_MAX_AGE_DAYS ?? 45)
      if (!Number.isInteger(maxAgeDays) || maxAgeDays < 1 || maxAgeDays > 365) fail(503, 'Configurá un límite de antigüedad válido (1 a 365 días).')
      const rawName = req.get('x-filename') ?? 'catalogo-sinalevi.zip'
      const sourceName = rawName.split(/[\\/]/).at(-1).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 160) || 'catalogo-sinalevi.zip'
      const directory = await mkdtemp(join(tmpdir(), 'lexinorma-catalog-'))
      const zipPath = join(directory, `${randomUUID()}.zip`)
      try {
        await writeFile(zipPath, req.body, { flag: 'wx', mode: 0o600 })
        const result = await importLawArchive(zipPath, pool, { sourceName, maxAgeDays })
        await log(pool, 'Importación de catálogo normativo desde Drive',
          result.duplicada ? 'Archivo duplicado, sin cambios' : 'Catálogo importado', 200)
        res.status(result.duplicada ? 200 : 201).json({
          estado: result.duplicada ? 'sin_cambios' : 'importado',
          sha256: result.sha256,
          normas: result.leyes,
          articulos: result.articulos,
          extraccion_desde: result.fechaMasAntigua,
          extraccion_hasta: result.fechaMasReciente,
        })
      } catch (error) {
        try { await log(pool, 'Importación de catálogo normativo desde Drive', 'Carga rechazada o fallida', error.status ?? 500) }
        catch { /* Preserve the original import error if operational logging is unavailable. */ }
        throw error
      } finally {
        await rm(directory, { recursive: true, force: true })
      }
    },

    async receiveInvoiceEmail(req, res) {
      if (providers.simulated) fail(503, 'Configurá proveedores reales para recibir facturas por correo.')
      const code = env.N8N_INVOICE_EMAIL_CASE?.trim()
      if (!code) fail(503, 'Configurá el expediente receptor de facturas.')
      if (!Buffer.isBuffer(req.body) || !req.body.length) fail(400, 'Adjuntá el XML de la factura.')
      const digest = createHash('sha256').update(req.body).digest('hex')
      if (req.get('idempotency-key') !== digest) fail(400, 'La clave debe coincidir con el SHA-256 del adjunto.')

      const outcome = await executeLogged('Recepción de factura por correo', async db => {
        const { rows: [responsible] } = await db.query(`
          SELECT u.id_usuario AS "userId", e.id_expediente
          FROM public.expedientes e JOIN public.usuarios u ON u.id_usuario = e.id_abogado_responsable
          WHERE e.codigo_caso = $1 AND u.estado = 'activo'
            AND EXISTS (SELECT 1 FROM public.usuario_roles ur JOIN public.roles r USING (id_rol)
                        WHERE ur.id_usuario = u.id_usuario AND r.nombre = 'Colaborador')
          FOR UPDATE OF e`, [code])
        if (!responsible) fail(503, 'El expediente receptor requiere un Colaborador responsable activo.')

        const { rows: [previous] } = await db.query(`
          SELECT f.id_factura::text AS id, f.id_expediente
          FROM lexinorma_private.facturas_correo c JOIN public.facturas f USING (id_factura)
          WHERE c.huella = $1`, [digest])
        if (previous) {
          if (String(previous.id_expediente) !== String(responsible.id_expediente)) fail(409, 'El adjunto ya está registrado.')
          return { id: previous.id, creada: false }
        }

        const { campos } = extractInvoiceXml(req.body)
        const actor = { userId: responsible.userId, role: 'Colaborador' }
        const invoice = await readInvoice(db, actor, { ...campos, expediente: code }, providers,
          { source: 'n8n_correo', aiClient: null })
        await db.query('INSERT INTO lexinorma_private.facturas_correo (huella, id_factura) VALUES ($1, $2)', [digest, invoice.id])
        return { id: invoice.id, creada: true }
      })
      res.status(outcome.creada ? 201 : 200).json(outcome)
    },

    async receiveInvoice(req, res) {
      const body = req.body ?? {}
      const outcome = await executeLogged('Recepción de factura ficticia', async db => {
        const recipient = demoInbox()
        if (body.expediente !== 'DEMO-001' || !/^N8N-DEMO-[\w-]{1,48}$/.test(body.numero ?? '') ||
            !['0000000000', '0000000001', '0000000002'].includes(body.identificacion) ||
            body.emisor !== 'Proveedor ficticio LexiNorma') {
          fail(400, 'Usá la factura ficticia del flujo de demostración.')
        }
        const { rows: [user] } = await db.query(
          `SELECT u.id_usuario AS "userId" FROM public.usuarios u
           JOIN public.expedientes e ON ${assignedCollaborator('u.id_usuario')}
           WHERE e.codigo_caso = 'DEMO-001' AND u.correo = 'colaborador5@lexinorma.example' AND u.estado = 'activo'
             AND EXISTS (SELECT 1 FROM public.usuario_roles ur JOIN public.roles r USING (id_rol)
                         WHERE ur.id_usuario = u.id_usuario AND r.nombre = 'Colaborador')`,
        )
        if (!user) fail(503, 'Prepará la cuenta Colaborador de la demo.')
        const actor = { ...user, role: 'Colaborador' }
        const invoice = await readInvoice(db, actor, body, providers, { retry: true })
        const { rowCount } = await db.query(
          `UPDATE public.facturas SET aviso_demo_en = now()
           WHERE id_factura = $1 AND aviso_demo_en IS NULL`,
          [invoice.id],
        )
        if (invoice.creado) {
          await agentLog(db, 'facturas', actor,
            invoice.estado === 'pendiente_revision' ? 'pendiente' : 'completada', 'Recepción automatizada ficticia')
        }
        return { ...invoice, aviso_registrado: rowCount === 1, destinatario_simulado: recipient }
      })
      const { http = 200, ...data } = outcome
      res.status(http).json(data)
    },

    async syncExchange(_req, res) {
      const outcome = await executeLogged('Sincronización de tipo de cambio', async db => {
        const rate = await providers.refreshExchange(db)
        return { ...rate, http: rate.fecha ? 200 : 503 }
      })
      const { http = 200, ...data } = outcome
      res.status(http).json(data)
    },

    async processRemoval(req, res) {
      const body = req.body ?? {}
      const outcome = await executeLogged('Resolución ficticia de baja', async db => {
        const recipient = demoInbox()
        const { rows: [record] } = await db.query(
          `SELECT s.id_solicitud::text AS id, s.id_usuario, s.estado, s.identidad_confirmada, s.aviso_demo_en
           FROM public.solicitudes_eliminacion_datos s JOIN public.usuarios u USING (id_usuario)
           WHERE s.id_solicitud = $1 AND s.es_demo
             AND u.correo ~ '^baja5-(confirmada|pendiente)(-[a-z0-9]{1,16})?@lexinorma[.]example$'
           FOR UPDATE OF s`,
          [id(body.id)],
        )
        if (!record) fail(404, 'La solicitud ficticia no está disponible.')
        if (!record.identidad_confirmada || !['confirmada', 'resuelta'].includes(record.estado)) {
          fail(409, 'La solicitud requiere confirmación de identidad.')
        }
        const resolved = record.estado === 'confirmada'
        if (resolved) {
          await db.query(
            `UPDATE public.usuarios SET estado = 'inactivo', actualizado_en = now()
             WHERE id_usuario = $1`,
            [record.id_usuario],
          )
          await db.query(
            `UPDATE public.tokens_cuenta SET usado_en = now() WHERE id_usuario = $1 AND usado_en IS NULL`,
            [record.id_usuario],
          )
        }
        await db.query(
          `UPDATE public.solicitudes_eliminacion_datos
           SET estado = 'resuelta', fecha_resolucion = COALESCE(fecha_resolucion, now()),
               aviso_demo_en = COALESCE(aviso_demo_en, now()),
               detalle_retencion_legal = 'Demostración. Acceso revocado y folio ficticio conservado.'
           WHERE id_solicitud = $1 AND (estado = 'confirmada' OR aviso_demo_en IS NULL)`,
          [record.id],
        )
        return {
          id: record.id,
          estado: 'resuelta',
          resuelta_ahora: resolved,
          aviso_registrado: !record.aviso_demo_en,
          destinatario_simulado: recipient,
        }
      })
      const { http = 200, ...data } = outcome
      res.status(http).json(data)
    },
  }
}
