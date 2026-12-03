import bcrypt from 'bcryptjs'
import { createDatabasePool } from '../src/config/database.js'
import { transaction } from '../src/services/agentAccess.js'

const password = process.env.DEMO_STAFF_PASSWORD
const series = process.env.DEMO_BAJA_SERIE ?? ''
if (series && !/^[a-z0-9]{1,16}$/.test(series)) throw new Error('Usá una serie de hasta 16 caracteres alfanuméricos en minúscula.')
if (!password || password.length < 12 || Buffer.byteLength(password) > 72) {
  throw new Error('Configurá DEMO_STAFF_PASSWORD con una contraseña de demostración de 12 a 72 bytes.')
}

const pool = createDatabasePool()
try {
  const hash = await bcrypt.hash(password, 12)
  const fixtures = await transaction(pool, async db => {
    await db.query('LOCK TABLE public.usuarios IN SHARE ROW EXCLUSIVE MODE')
    const result = {}
    for (const [state, confirmed] of [['confirmada', true], ['pendiente', false]]) {
      const suffix = series ? `-${series}` : ''
      const email = `baja5-${state}${suffix}@lexinorma.example`
      const name = `Cuenta ficticia de baja ${state}${suffix}`
      const { rows } = await db.query(
        'SELECT id_usuario, nombre_completo FROM public.usuarios WHERE correo = $1', [email],
      )
      if (rows.length > 1 || (rows.length && rows[0].nombre_completo !== name)) {
        throw new Error('La cuenta de baja ficticia coincide con una cuenta existente.')
      }
      const user = rows[0] ?? (await db.query(
        `INSERT INTO public.usuarios (correo, nombre_completo, password_hash)
         VALUES ($1, $2, $3) RETURNING id_usuario`, [email, name, hash],
      )).rows[0]
      await db.query(
        `INSERT INTO public.solicitudes_eliminacion_datos (id_usuario, identidad_confirmada, estado, es_demo)
         VALUES ($1, $2, $3, true) ON CONFLICT (id_usuario) WHERE es_demo DO NOTHING`,
        [user.id_usuario, confirmed, state],
      )
      const { rows: [request] } = await db.query(
        `SELECT id_solicitud::text AS id, estado FROM public.solicitudes_eliminacion_datos
         WHERE id_usuario = $1 AND es_demo`, [user.id_usuario],
      )
      result[state] = request
    }
    return result
  })
  console.log(JSON.stringify(fixtures))
} finally {
  await pool.end()
}
