export const staff = ['Administrador', 'Colaborador']
export const review = ['Administrador', 'Auditor']
export const financial = [...staff, 'Auditor']

export const agents = [
  { id: 'facturas', name: 'Lector de facturas', roles: staff },
  { id: 'conversion', name: 'Contable multimoneda', roles: financial },
  { id: 'consultas', name: 'Triaje de consultas', roles: [...staff, 'Cliente'] },
  { id: 'reportes', name: 'Analista de reportes', roles: review },
  { id: 'privacidad', name: 'Asistente de privacidad', roles: financial },
  { id: 'comunicados', name: 'Generador de comunicados', roles: staff },
]

export const loggedAgents = [...agents.map(agent => agent.id), 'asistente_juridico', 'contradicciones']

export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}

export function field(value, maximum, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) {
    fail(400, `Revisá el campo ${label}.`)
  }
  return value.trim()
}

export function id(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,18}$/.test(value) ||
      BigInt(value) > 9223372036854775807n) fail(400, 'Revisá el identificador.')
  return value
}

export function date(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    fail(400, 'Ingresá una fecha válida.')
  }
  return value
}

export function amount(value) {
  if (typeof value !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(value)) {
    fail(400, 'Ingresá un importe válido con hasta dos decimales.')
  }
  const [whole, decimal = ''] = value.split('.')
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'))
}

export const todayCR = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())

export async function transaction(pool, operation) {
  const connection = await pool.connect()
  try {
    await connection.query('BEGIN')
    const result = await operation(connection)
    await connection.query('COMMIT')
    return result
  } catch (error) {
    await connection.query('ROLLBACK')
    throw error
  } finally {
    connection.release()
  }
}

export async function agentLog(db, agent, actor, state, summary) {
  await db.query(
    `INSERT INTO public.bitacoras_agentes
       (nombre_agente, id_usuario, rol_ejecutor, estado_ejecucion, entrada_resumida, version_plantilla)
     VALUES ($1, $2, $3, $4, $5, 'bloque-5')`, [agent, actor.userId, actor.role, state, summary],
  )
}
