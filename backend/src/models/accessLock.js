import { transaction } from '../services/agentAccess.js'

async function logAccess(db, userId, actorId, action) {
  await db.query(
    'INSERT INTO lexinorma_private.bitacora_seguridad (id_usuario, id_actor, accion) VALUES ($1, $2, $3)',
    [userId, actorId, action],
  )
}

export function createAccessLock(pool) {
  return {
    async recordLoginAttempt(userId, passwordHash, correct) {
      return transaction(pool, async db => {
        const { rows: [user] } = await db.query(
          `SELECT password_hash FROM public.usuarios
           WHERE id_usuario = $1 AND estado = 'activo' FOR UPDATE`, [userId],
        )
        if (!user || user.password_hash !== passwordHash) return false

        const { rows: [state] } = await db.query(
          `SELECT acceso_bloqueado_hasta IS NOT NULL AS had_lock,
             COALESCE(acceso_bloqueado_hasta > clock_timestamp(), false) AS locked
           FROM public.usuarios WHERE id_usuario = $1`, [userId],
        )
        if (state.locked) return false
        if (state.had_lock) await logAccess(db, userId, null, 'desbloqueo_por_expiracion')

        if (correct) {
          await db.query(
            `UPDATE public.usuarios SET fallos_acceso = '{}', acceso_bloqueado_hasta = NULL
             WHERE id_usuario = $1 AND (cardinality(fallos_acceso) > 0 OR acceso_bloqueado_hasta IS NOT NULL)`,
            [userId],
          )
          return true
        }

        const { rows: [result] } = await db.query(
          `WITH attempts AS (
             SELECT ARRAY(
               SELECT at FROM unnest(fallos_acceso) AS at
               WHERE acceso_bloqueado_hasta IS NULL AND at > statement_timestamp() - interval '15 minutes'
             ) || statement_timestamp() AS recent
             FROM public.usuarios WHERE id_usuario = $1
           )
           UPDATE public.usuarios
           SET fallos_acceso = CASE WHEN cardinality(recent) >= 5 THEN '{}' ELSE recent END,
             acceso_bloqueado_hasta = CASE WHEN cardinality(recent) >= 5
               THEN statement_timestamp() + interval '15 minutes' ELSE NULL END
           FROM attempts WHERE id_usuario = $1 RETURNING acceso_bloqueado_hasta IS NOT NULL AS locked`,
          [userId],
        )
        if (result.locked) await logAccess(db, userId, null, 'bloqueo_acceso')
        return false
      })
    },

    async listLockedAccounts() {
      const { rows } = await pool.query(
        `SELECT id_usuario::text AS id, nombre_completo AS nombre, correo, acceso_bloqueado_hasta AS "hasta"
         FROM public.usuarios WHERE estado = 'activo' AND acceso_bloqueado_hasta > clock_timestamp()
         ORDER BY acceso_bloqueado_hasta, id_usuario LIMIT 100`,
      )
      return rows
    },

    async unlockAccount(userId, actorId) {
      return transaction(pool, async db => {
        const { rowCount } = await db.query(
          `UPDATE public.usuarios SET acceso_bloqueado_hasta = NULL, fallos_acceso = '{}'
           WHERE id_usuario = $1 AND estado = 'activo' AND acceso_bloqueado_hasta > clock_timestamp()`,
          [userId],
        )
        if (!rowCount) return false
        await logAccess(db, userId, actorId, 'desbloqueo_manual')
        return true
      })
    },
  }
}
