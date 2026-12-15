import { createAuditRecorder } from '../services/audit.js'
import { fail, transaction } from '../services/agentAccess.js'
import bcrypt from 'bcryptjs'

const rolesFor = `ARRAY(SELECT r.nombre FROM public.usuario_roles ur JOIN public.roles r USING (id_rol)
  WHERE ur.id_usuario = u.id_usuario ORDER BY r.nombre)`

export function createUserManagement(pool) {
  return {
    async createManagedUser({ name, email, password, role, actorId, ip }) {
      const passwordHash = await bcrypt.hash(password, 12)
      try {
        return await transaction(pool, async db => {
          const { rows: [actor] } = await db.query(
            `SELECT u.id_usuario::text AS id, u.estado, ${rolesFor} AS roles
             FROM public.usuarios u WHERE u.id_usuario = $1 FOR UPDATE`, [actorId],
          )
          if (!actor || actor.estado !== 'activo' || !actor.roles.includes('Administrador')) fail(403, 'Acceso restringido.')
          const { rows: [user] } = await db.query(
            `INSERT INTO public.usuarios (nombre_completo, correo, password_hash, estado)
             VALUES ($1, $2, $3, 'activo') RETURNING id_usuario::text AS id, nombre_completo AS nombre, correo, estado`,
            [name, email, passwordHash],
          )
          const { rows: [assigned] } = await db.query(
            `INSERT INTO public.usuario_roles (id_usuario, id_rol)
             SELECT $1, id_rol FROM public.roles WHERE nombre = $2 RETURNING id_usuario_rol`, [user.id, role],
          )
          if (!assigned) fail(409, 'El rol no está configurado en la base de datos.')
          await db.query(
            `INSERT INTO lexinorma_private.bitacora_seguridad (id_usuario, id_actor, accion, antes, despues)
             VALUES ($1, $2, 'creacion_usuario', '{}'::jsonb, $3::jsonb)`,
            [user.id, actorId, JSON.stringify({ estado: user.estado, roles: [role] })],
          )
          await createAuditRecorder(db)({ actor: actorId, action: 'creacion_usuario', resource: 'cuenta:' + user.id, ip })
          return { ...user, roles: [role] }
        })
      } catch (error) {
        if (error.code === '23505') fail(409, 'Ya existe una cuenta con ese correo electrónico.')
        throw error
      }
    },

    async listManagedUsers({ search, status, after }) {
      const { rows } = await pool.query(
        `SELECT u.id_usuario::text AS id, u.nombre_completo AS nombre, u.correo, u.estado, ${rolesFor} AS roles
         FROM public.usuarios u
         WHERE u.id_usuario > $3
           AND ($2 = '' OR u.estado = $2)
           AND ($1 = '' OR strpos(lower(u.nombre_completo), lower($1)) > 0 OR strpos(lower(u.correo), lower($1)) > 0)
         ORDER BY u.id_usuario LIMIT 51`, [search, status, after],
      )
      const users = rows.slice(0, 50)
      return { usuarios: users, siguiente: rows.length > 50 ? users.at(-1).id : null }
    },

    async manageUser({ userId, actorId, action, role, ip }) {
      if (userId === actorId && (action === 'desactivacion_usuario' || (action === 'retiro_rol' && role === 'Administrador'))) {
        fail(409, 'No podés desactivar tu cuenta ni quitarte el rol Administrador desde esta pantalla.')
      }
      return transaction(pool, async db => {
        // Serializa cambios que afectan al mismo operador o a la misma cuenta.
        await db.query(
          'SELECT id_usuario FROM public.usuarios WHERE id_usuario IN ($1, $2) ORDER BY id_usuario FOR UPDATE',
          [userId, actorId],
        )
        const { rows } = await db.query(
          `SELECT u.id_usuario::text AS id, u.estado, ${rolesFor} AS roles
           FROM public.usuarios u WHERE u.id_usuario IN ($1, $2)`, [userId, actorId],
        )
        const actor = rows.find(user => user.id === actorId)
        if (actor?.estado !== 'activo' || !actor.roles.includes('Administrador')) fail(403, 'Acceso restringido.')
        const user = rows.find(user => user.id === userId)
        if (!user) fail(404, 'No se encontró la cuenta.')

        const before = { estado: user.estado, roles: user.roles }
        const after = { ...before }
        if (action === 'aprobacion_solicitud' || action === 'rechazo_solicitud') {
          if (user.estado !== 'pendiente') fail(409, 'La solicitud ya fue revisada.')
          if (action === 'aprobacion_solicitud') {
            const { rows: [assigned] } = await db.query(
              `INSERT INTO public.usuario_roles (id_usuario, id_rol)
               SELECT $1, id_rol FROM public.roles WHERE nombre = 'Cliente' RETURNING id_usuario_rol`, [userId],
            )
            if (!assigned) fail(409, 'El rol Cliente no está configurado en la base de datos.')
            await db.query("UPDATE public.usuarios SET estado = 'activo', actualizado_en = CURRENT_TIMESTAMP WHERE id_usuario = $1", [userId])
            after.estado = 'activo'
            after.roles = ['Cliente']
          } else {
            await db.query("UPDATE public.usuarios SET estado = 'rechazado', actualizado_en = CURRENT_TIMESTAMP WHERE id_usuario = $1", [userId])
            after.estado = 'rechazado'
          }
        } else if (user.estado === 'pendiente' || user.estado === 'rechazado') {
          fail(409, 'Solo se pueden gestionar roles de cuentas aprobadas.')
        } else if (action === 'desactivacion_usuario') {
          if (user.estado === 'inactivo') return before
          await db.query(
            "UPDATE public.usuarios SET estado = 'inactivo', actualizado_en = CURRENT_TIMESTAMP WHERE id_usuario = $1",
            [userId],
          )
          after.estado = 'inactivo'
        } else if (action === 'asignacion_rol') {
          if (user.roles.includes(role)) return before
          await db.query(
            `INSERT INTO public.usuario_roles (id_usuario, id_rol)
             SELECT $1, id_rol FROM public.roles WHERE nombre = $2`, [userId, role],
          )
          const { rows: [updated] } = await db.query(
            `SELECT ${rolesFor} AS roles FROM public.usuarios u WHERE u.id_usuario = $1`, [userId],
          )
          if (!updated.roles.includes(role)) fail(409, 'El rol no está configurado en la base de datos.')
          after.roles = updated.roles
        } else {
          if (!user.roles.includes(role)) return before
          await db.query(
            `DELETE FROM public.usuario_roles ur USING public.roles r
             WHERE ur.id_usuario = $1 AND ur.id_rol = r.id_rol AND r.nombre = $2`, [userId, role],
          )
          after.roles = user.roles.filter(assigned => assigned !== role)
        }
        if (action !== 'asignacion_rol') {
          await db.query(
            `UPDATE public.tokens_cuenta SET usado_en = CURRENT_TIMESTAMP
             WHERE id_usuario = $1 AND usado_en IS NULL AND ($2 OR tipo = 'sesion')`,
            [userId, action === 'desactivacion_usuario'],
          )
        }
        await db.query(
          `INSERT INTO lexinorma_private.bitacora_seguridad (id_usuario, id_actor, accion, antes, despues)
           VALUES ($1, $2, $3, $4, $5)`, [userId, actorId, action, before, after],
        )
        await createAuditRecorder(db)({ actor: actorId, action, resource: 'cuenta:' + userId, ip })
        return after
      })
    },
  }
}
