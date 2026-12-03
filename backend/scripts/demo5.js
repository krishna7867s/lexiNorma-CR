import bcrypt from 'bcryptjs'
import { createDatabasePool } from '../src/config/database.js'
import { transaction } from '../src/services/agentAccess.js'

const password = process.env.DEMO_STAFF_PASSWORD
if (!password || password.length < 12 || Buffer.byteLength(password) > 72) {
  throw new Error('Configurá DEMO_STAFF_PASSWORD con una contraseña de demostración de 12 a 72 bytes.')
}

const pool = createDatabasePool()
try {
  const hash = await bcrypt.hash(password, 12)
  await transaction(pool, async db => {
    await db.query('LOCK TABLE public.usuarios, public.usuario_roles IN SHARE ROW EXCLUSIVE MODE')
    const accounts = [
      ['colaborador5@lexinorma.example', 'Colaborador Bloque Cinco', 'Colaborador'],
      ['auditor5@lexinorma.example', 'Auditor Bloque Cinco', 'Auditor'],
      ['admin5@lexinorma.example', 'Administrador Bloque Cinco', 'Administrador'],
    ]
    for (const [email, name, role] of accounts) {
      const { rows: existing } = await db.query(
        'SELECT id_usuario, nombre_completo FROM public.usuarios WHERE correo = $1', [email],
      )
      if (existing.length > 1 || (existing.length && existing[0].nombre_completo !== name)) {
        throw new Error('La cuenta de demostración coincide con una cuenta existente.')
      }
      const { rows: [user] } = existing.length
        ? await db.query('UPDATE public.usuarios SET password_hash = $2 WHERE id_usuario = $1 RETURNING id_usuario',
          [existing[0].id_usuario, hash])
        : await db.query(`INSERT INTO public.usuarios (correo, nombre_completo, password_hash)
            VALUES ($1, $2, $3) RETURNING id_usuario`, [email, name, hash])
      await db.query(
        `INSERT INTO public.usuario_roles (id_usuario, id_rol)
         SELECT $1, r.id_rol FROM public.roles r WHERE nombre = $2
           AND NOT EXISTS (SELECT 1 FROM public.usuario_roles ur WHERE ur.id_usuario = $1 AND ur.id_rol = r.id_rol)`,
        [user.id_usuario, role],
      )
      if (role === 'Colaborador') await db.query(
        `UPDATE public.expedientes SET id_abogado_responsable = $1
         WHERE codigo_caso = 'DEMO-001' AND id_abogado_responsable IS NULL`, [user.id_usuario],
      )
    }
    await db.query(
      `INSERT INTO public.tipos_cambio_bccr (fecha, compra, venta, fuente)
       VALUES ('2026-06-01', 500.25, 510.75, 'BCCR simulado') ON CONFLICT (fecha) DO NOTHING`,
    )
  })
  console.log('Cuentas ficticias de 5A preparadas.')
} finally {
  await pool.end()
}
