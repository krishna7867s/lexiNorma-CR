import { createAuditRecorder } from '../services/audit.js'
import { fail, transaction } from '../services/agentAccess.js'
import { createAccessLock } from './accessLock.js'
import { createUserManagement } from './userManagement.js'

export function createAccounts(pool) {
  async function assignedRoles(userId) {
    const { rows } = await pool.query(
      `SELECT r.nombre FROM public.roles r JOIN public.usuario_roles ur ON r.id_rol = ur.id_rol
       WHERE ur.id_usuario = $1 ORDER BY r.nombre`, [userId],
    )
    return rows.map(({ nombre }) => nombre)
  }

  return {
    ...createAccessLock(pool),
    ...createUserManagement(pool),
    assignedRoles,
    async findByEmail(email) {
      const { rows } = await pool.query(
        'SELECT id_usuario, password_hash FROM public.usuarios WHERE correo = $1 AND estado = $2',
        [email, 'activo'],
      )
      return rows[0]
    },
    async findActiveUserByEmail(email) {
      const { rows } = await pool.query(
        'SELECT id_usuario, nombre_completo, correo FROM public.usuarios WHERE correo = $1 AND estado = $2',
        [email, 'activo'],
      )
      return rows[0]
    },
    async findCredentialsById(userId) {
      const { rows } = await pool.query(
        'SELECT id_usuario, nombre_completo, correo, password_hash, estado FROM public.usuarios WHERE id_usuario = $1',
        [userId],
      )
      return rows[0]
    },
    async createSession(userId, hash, expiration) {
      await pool.query(
        'INSERT INTO public.tokens_cuenta (id_usuario, hash_token, tipo, expira_en) VALUES ($1, $2, $3, $4)',
        [userId, hash, 'sesion', expiration],
      )
    },
    async findSession(userId, hash) {
      const { rows } = await pool.query(
        `SELECT u.id_usuario, u.nombre_completo FROM public.usuarios u
         JOIN public.tokens_cuenta t ON t.id_usuario = u.id_usuario
         WHERE u.id_usuario = $1 AND u.estado = 'activo' AND t.hash_token = $2
         AND t.tipo = 'sesion' AND t.usado_en IS NULL AND t.expira_en > CURRENT_TIMESTAMP`,
        [userId, hash],
      )
      return rows[0] ? { name: rows[0].nombre_completo, roles: await assignedRoles(userId) } : null
    },
    async rotateSessionRole({ userId, oldHash, newHash, expiration, previousRole, role, ip }) {
      return transaction(pool, async db => {
        const { rowCount } = await db.query(
          `UPDATE public.tokens_cuenta t SET usado_en = CURRENT_TIMESTAMP
           WHERE t.id_usuario = $1 AND t.hash_token = $2 AND t.tipo = 'sesion'
             AND t.usado_en IS NULL AND t.expira_en > CURRENT_TIMESTAMP
             AND EXISTS (
               SELECT 1 FROM public.usuarios u JOIN public.usuario_roles ur USING (id_usuario)
               JOIN public.roles r USING (id_rol)
               WHERE u.id_usuario = $1 AND u.estado = 'activo' AND r.nombre = $3
             )`, [userId, oldHash, role],
        )
        if (!rowCount) return false
        await db.query(
          "INSERT INTO public.tokens_cuenta (id_usuario, hash_token, tipo, expira_en) VALUES ($1, $2, 'sesion', $3)",
          [userId, newHash, expiration],
        )
        await db.query(
          `INSERT INTO lexinorma_private.bitacora_seguridad
            (id_usuario, id_actor, accion, rol_anterior, rol_nuevo)
           VALUES ($1, $1, 'cambio_rol_activo', $2, $3)`, [userId, previousRole, role],
        )
        await createAuditRecorder(db)({ actor: userId, action: 'cambio_rol_activo', resource: 'cuenta:' + userId, ip })
        return true
      })
    },
    async revokeSession(userId, hash) {
      const { rowCount } = await pool.query(
        `UPDATE public.tokens_cuenta SET usado_en = CURRENT_TIMESTAMP
         WHERE id_usuario = $1 AND hash_token = $2 AND tipo = 'sesion' AND usado_en IS NULL`,
        [userId, hash],
      )
      return rowCount > 0
    },
    async registerClient({ name, email, passwordHash, privacyVersion, termsVersion }) {
      return transaction(pool, async db => {
        const { rows: existing } = await db.query(
          'SELECT id_usuario FROM public.usuarios WHERE correo = $1', [email],
        )
        if (existing.length) fail(409, 'Ya existe una cuenta registrada con ese correo.')

        const { rows: [user] } = await db.query(
          `INSERT INTO public.usuarios (nombre_completo, correo, password_hash, estado)
           VALUES ($1, $2, $3, 'pendiente') RETURNING id_usuario, nombre_completo`,
          [name, email, passwordHash],
        )
        await db.query(
          `INSERT INTO public.versiones_politicas (tipo, version, contenido, vigente_desde)
           VALUES ('privacidad', $1, 'Política de Privacidad Ley N.° 8968', CURRENT_TIMESTAMP),
                  ('terminos', $2, 'Términos y Condiciones de Uso', CURRENT_TIMESTAMP)
           ON CONFLICT (tipo, version) DO NOTHING`,
          [privacyVersion, termsVersion],
        )
        await db.query(
          `INSERT INTO public.consentimientos_usuario (id_usuario, id_politica, aceptado)
           SELECT $1, id_politica, true
           FROM public.versiones_politicas
           WHERE (tipo = 'privacidad' AND version = $2)
              OR (tipo = 'terminos' AND version = $3)`,
          [user.id_usuario, privacyVersion, termsVersion],
        )
        await db.query(
          `INSERT INTO lexinorma_private.bitacora_seguridad (id_usuario, id_actor, accion, antes, despues)
           VALUES ($1, NULL, 'solicitud_registro', '{}'::jsonb, $2::jsonb)`,
          [user.id_usuario, JSON.stringify({ estado: 'pendiente', roles: [] })],
        )
        await createAuditRecorder(db)({ actor: null, action: 'solicitud_registro', resource: 'cuenta:' + user.id_usuario })
        return { id: String(user.id_usuario), name: user.nombre_completo, status: 'pendiente', roles: [] }
      })
    },
    async createPasswordResetToken(userId, hash, expiration) {
      await pool.query(
        `INSERT INTO public.tokens_cuenta (id_usuario, hash_token, tipo, expira_en)
         VALUES ($1, $2, 'recuperacion', $3)`,
        [userId, hash, expiration],
      )
    },
    async consumePasswordResetToken(hash, newPasswordHash) {
      return transaction(pool, async db => {
        const { rows: [token] } = await db.query(
          `SELECT t.id_token, t.id_usuario
           FROM public.tokens_cuenta t
           JOIN public.usuarios u ON u.id_usuario = t.id_usuario
           WHERE t.hash_token = $1 AND t.tipo = 'recuperacion'
             AND t.usado_en IS NULL AND t.expira_en > CURRENT_TIMESTAMP
             AND u.estado = 'activo'
           FOR UPDATE OF t`,
          [hash],
        )
        if (!token) fail(400, 'El enlace de recuperación es inválido o ya venció.')

        await db.query(
          'UPDATE public.tokens_cuenta SET usado_en = CURRENT_TIMESTAMP WHERE id_token = $1',
          [token.id_token],
        )
        await db.query(
          'UPDATE public.usuarios SET password_hash = $2, actualizado_en = CURRENT_TIMESTAMP WHERE id_usuario = $1',
          [token.id_usuario, newPasswordHash],
        )
        await db.query(
          `UPDATE public.tokens_cuenta SET usado_en = CURRENT_TIMESTAMP
           WHERE id_usuario = $1 AND tipo = 'sesion' AND usado_en IS NULL`,
          [token.id_usuario],
        )
        return true
      })
    },
    async updateContactProfile(userId, { name, phone }) {
      const { rows: [user] } = await pool.query(
        `UPDATE public.usuarios SET nombre_completo = $2, telefono = $3, actualizado_en = now()
         WHERE id_usuario = $1 RETURNING id_usuario::text AS id, nombre_completo AS name, telefono AS phone`,
        [userId, name, phone],
      )
      return user ?? null
    },
    async getGovernanceProfile(userId) {
      const { rows: [user] } = await pool.query(
        `SELECT id_usuario::text AS id, nombre_completo AS name, correo AS email, telefono AS phone, estado, creado_en AS "createdAt"
         FROM public.usuarios WHERE id_usuario = $1`,
        [userId],
      )
      if (!user) return null
      const { rows: consents } = await pool.query(
        `SELECT p.tipo AS type, p.version, c.aceptado AS accepted, c.fecha_aceptacion AS "acceptedAt"
         FROM public.consentimientos_usuario c
         JOIN public.versiones_politicas p USING (id_politica)
         WHERE c.id_usuario = $1
         ORDER BY c.fecha_aceptacion DESC`,
        [userId],
      )
      const { rows: deletions } = await pool.query(
        `SELECT id_solicitud::text AS id, estado, fecha_solicitud AS "requestedAt",
                fecha_resolucion AS "resolvedAt", detalle_retencion_legal AS "retentionDetail"
         FROM public.solicitudes_eliminacion_datos WHERE id_usuario = $1 ORDER BY id_solicitud DESC LIMIT 10`,
        [userId],
      )
      return { ...user, consents, deletionRequests: deletions }
    },
    async deactivateAccount({ userId, reason, retentionDetail, ip }) {
      return transaction(pool, async db => {
        const { rows: [user] } = await db.query(
          'SELECT id_usuario, estado FROM public.usuarios WHERE id_usuario = $1 FOR UPDATE',
          [userId],
        )
        if (!user || user.estado !== 'activo') {
          fail(409, 'La cuenta ya no se encuentra activa.')
        }
        const { rows: [request] } = await db.query(
          `INSERT INTO public.solicitudes_eliminacion_datos
             (id_usuario, identidad_confirmada, estado, motivo, detalle_retencion_legal, fecha_resolucion)
           VALUES ($1, true, 'resuelta', $2, $3, CURRENT_TIMESTAMP)
           RETURNING id_solicitud::text AS id, estado, fecha_resolucion AS "resolvedAt",
                     detalle_retencion_legal AS "retentionDetail"`,
          [userId, reason, retentionDetail],
        )
        await db.query(
          `UPDATE public.usuarios
           SET estado = 'inactivo',
               nombre_completo = $2,
               correo = $3,
               cedula_identificacion = NULL,
               telefono = NULL,
               actualizado_en = CURRENT_TIMESTAMP
           WHERE id_usuario = $1`,
          [userId, `Cuenta anonimizada #${userId}`, `anonimizada-${userId}@lexinorma.invalid`],
        )
        await db.query(
          `UPDATE public.tokens_cuenta SET usado_en = CURRENT_TIMESTAMP
           WHERE id_usuario = $1 AND usado_en IS NULL`,
          [userId],
        )
        await createAuditRecorder(db)({ actor: userId, action: 'baja_cuenta', resource: 'solicitud:' + request.id, ip })
        return request
      })
    },
  }
}
