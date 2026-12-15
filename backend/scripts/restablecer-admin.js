import { createInterface } from 'node:readline/promises'
import { StringDecoder } from 'node:string_decoder'
import bcrypt from 'bcryptjs'
import { createDatabasePool } from '../src/config/database.js'
import { createAuditRecorder } from '../src/services/audit.js'
import { transaction } from '../src/services/agentAccess.js'

async function readHidden(label) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Ejecutá este comando en una terminal interactiva para ocultar la contraseña al escribirla.')
  }
  process.stdout.write(label)
  process.stdin.setRawMode(true)
  process.stdin.resume()
  return new Promise((resolve, reject) => {
    let value = ''
    const decoder = new StringDecoder('utf8')
    const finish = result => {
      process.stdin.removeListener('data', onData)
      process.stdin.setRawMode(false)
      process.stdin.pause()
      process.stdout.write('\n')
      resolve(result)
    }
    const onData = chunk => {
      for (const char of decoder.write(chunk)) {
        if (char === '\u0003') {
          process.stdin.removeListener('data', onData)
          process.stdin.setRawMode(false)
          process.stdin.pause()
          process.stdout.write('\n')
          reject(new Error('Operación cancelada.'))
          return
        }
        if (char === '\r' || char === '\n') return finish(value)
        if (char === '\u0008' || char === '\u007f') {
          if (value.length) { value = value.slice(0, -1); process.stdout.write('\b \b') }
          continue
        }
        if (char >= ' ' && char !== '\u007f') { value += char; process.stdout.write('*') }
      }
    }
    process.stdin.on('data', onData)
  })
}

const terminal = createInterface({ input: process.stdin, output: process.stdout })
let pool
try {
  const email = (await terminal.question('Correo de la cuenta Administrador activa: ')).trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Ingresá un correo válido.')
  terminal.close()
  const password = await readHidden('Nueva contraseña (12 a 72 bytes): ')
  const confirmation = await readHidden('Repetí la nueva contraseña: ')
  if (Buffer.byteLength(password) < 12 || Buffer.byteLength(password) > 72) throw new Error('La contraseña debe tener entre 12 y 72 bytes.')
  if (password !== confirmation) throw new Error('Las contraseñas no coinciden.')

  pool = createDatabasePool()
  const hash = await bcrypt.hash(password, 12)
  await transaction(pool, async db => {
    const { rows: [admin] } = await db.query(
      `SELECT u.id_usuario::text AS id FROM public.usuarios u
       JOIN public.usuario_roles ur USING (id_usuario) JOIN public.roles r USING (id_rol)
       WHERE lower(u.correo) = $1 AND u.estado = 'activo' AND r.nombre = 'Administrador'
       FOR UPDATE OF u`, [email],
    )
    if (!admin) throw new Error('No se encontró una cuenta Administrador activa con ese correo.')
    await db.query(
      `UPDATE public.usuarios SET password_hash = $2, fallos_acceso = '{}', acceso_bloqueado_hasta = NULL,
       actualizado_en = CURRENT_TIMESTAMP WHERE id_usuario = $1`, [admin.id, hash],
    )
    const { rowCount } = await db.query(
      `UPDATE public.tokens_cuenta SET usado_en = CURRENT_TIMESTAMP
       WHERE id_usuario = $1 AND usado_en IS NULL`, [admin.id],
    )
    await db.query(
      `INSERT INTO lexinorma_private.bitacora_seguridad (id_usuario, id_actor, accion, antes, despues)
       VALUES ($1, $1, 'restablecimiento_admin', '{}'::jsonb, $2::jsonb)`,
      [admin.id, JSON.stringify({ sesiones_y_tokens_revocados: rowCount })],
    )
    await createAuditRecorder(db)({ actor: admin.id, action: 'restablecimiento_admin', resource: 'cuenta:' + admin.id })
  })
  console.log('Contraseña actualizada en Supabase. Iniciá sesión; las sesiones anteriores quedaron revocadas.')
} catch (error) {
  terminal.close()
  console.error(error.message)
  process.exitCode = 1
} finally {
  if (pool) await pool.end()
}
