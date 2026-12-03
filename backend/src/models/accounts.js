export function createAccounts(pool) {
  async function profile(account) {
    const { rows } = await pool.query(
      `SELECT r.nombre FROM public.roles r JOIN public.usuario_roles ur ON r.id_rol = ur.id_rol
       WHERE ur.id_usuario = $1 ORDER BY r.nombre`, [account.id_usuario],
    )
    return { name: account.nombre_completo, roles: rows.map(({ nombre }) => nombre) }
  }

  return {
    async findByEmail(email) {
      const { rows } = await pool.query(
        'SELECT id_usuario, password_hash FROM public.usuarios WHERE correo = $1 AND estado = $2',
        [email, 'activo'],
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
      return rows[0] ? profile(rows[0]) : null
    },
    async revokeSession(userId, hash) {
      await pool.query(
        `UPDATE public.tokens_cuenta SET usado_en = CURRENT_TIMESTAMP
         WHERE id_usuario = $1 AND hash_token = $2 AND tipo = 'sesion' AND usado_en IS NULL`,
        [userId, hash],
      )
    },
  }
}
