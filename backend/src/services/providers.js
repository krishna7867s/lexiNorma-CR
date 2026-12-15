import { date, todayCR } from './agentAccess.js'
import { identification } from './agentOperations.js'

const haciendaUrl = 'https://api.hacienda.go.cr/fe/ae'
const exchangeUrl = 'https://api.hacienda.go.cr/indicadores/tc/dolar'
const requestOptions = () => ({ signal: AbortSignal.timeout(5000), redirect: 'error' })

async function integrationLog(db, service, action, status, result, source) {
  const { rows } = await db.query(
    `INSERT INTO public.bitacoras_integraciones (servicio, endpoint_accion, estado_http, exito, detalle_respuesta)
     VALUES ($1, $2, $3, $4, $5) RETURNING creado_en AS fecha_consulta`,
    [service, action, status, status === 200, `${source} · ${result}`],
  )
  return rows[0]?.fecha_consulta
}

export function createProviders(pool, env = process.env, request = fetch) {
  const simulated = env.LEXI_DEMO_PROVIDERS === 'true'
  const rateSource = simulated ? 'Hacienda simulado' : 'Hacienda'
  const taxSource = simulated ? 'Hacienda simulada' : 'Hacienda'
  const taxCache = new Map()
  const taxCacheTtlMs = 15 * 60 * 1000
  const taxCacheLimit = 500

  async function exchangeFor(reference, db = pool) {
    const { rows: [rate] } = await db.query(
      `SELECT fecha::text, compra::text, venta::text, fuente FROM public.tipos_cambio
       WHERE fecha <= $1 AND fuente = $2 ORDER BY fecha DESC LIMIT 1`, [date(reference), rateSource],
    )
    return rate
  }

  return {
    simulated,
    exchangeFor,
    async hacienda(value, db = pool, type) {
      const issuer = identification(value, type)
      const cached = taxCache.get(issuer)
      if (cached) {
        if (cached.expiresAt > Date.now()) {
          taxCache.delete(issuer)
          taxCache.set(issuer, cached)
          return cached.result
        }
        taxCache.delete(issuer)
      }
      let status = null
      let state = 'error_proveedor'
      let situation
      if (simulated) {
        status = issuer === '0000000000' ? 200 : issuer === '0000000001' ? 404 : 503
        state = status === 200 ? 'encontrado' : status === 404 ? 'no_encontrado' : state
      } else if (!/^0+$|^000000000[12]$/.test(issuer)) {
        try {
          const url = new URL(haciendaUrl)
          url.searchParams.set('identificacion', issuer)
          const response = await request(url, requestOptions())
          status = response.status
          if (status === 404) state = 'no_encontrado'
          if (status === 200) {
            const payload = await response.json()
            if (typeof payload?.nombre === 'string' && payload.nombre.trim()) {
              state = 'encontrado'
              const { estado, moroso, omiso } = payload.situacion ?? {}
              if (typeof estado === 'string' && /^[\p{L} ]{1,80}$/u.test(estado.trim())) {
                situation = { estado: estado.trim(), moroso: ['SI', 'SÍ', 'NO'].includes(moroso) ? moroso : null,
                  omiso: ['SI', 'SÍ', 'NO'].includes(omiso) ? omiso : null }
              }
            } else status = 502
          }
        } catch {
          status = null
        }
      }
      const detail = situation
        ? `${state} · ${situation.estado} · moroso: ${situation.moroso ?? 'sin dato'} · omiso: ${situation.omiso ?? 'sin dato'}`
        : state === 'error_proveedor' ? 'pendiente · error_proveedor' : state
      const queriedAt = await integrationLog(db, 'Hacienda', 'Consulta de identificación', status, detail, taxSource)
      const result = { estado: state, fuente: taxSource, fecha_consulta: queriedAt, situacion: situation ?? null }
      if (state !== 'error_proveedor') {
        if (taxCache.size >= taxCacheLimit) taxCache.delete(taxCache.keys().next().value)
        taxCache.set(issuer, { result, expiresAt: Date.now() + taxCacheTtlMs })
      }
      return result
    },

    async refreshExchange(db = pool) {
      const day = todayCR()
      let reading
      let status = null
      try {
        if (simulated) {
          if (env.LEXI_SIMULATE_EXCHANGE_FAILURE === 'true') {
            throw Object.assign(new Error('Falla simulada'), { providerStatus: 503 })
          }
          reading = { compra: '500.25', venta: '510.75' }
        } else {
          const response = await request(exchangeUrl, requestOptions())
          if (!response.ok) throw Object.assign(new Error('Hacienda no disponible'), { providerStatus: response.status })
          const payload = await response.json()
          const compra = payload?.compra
          const venta = payload?.venta
          const readingAge = compra?.fecha && /^\d{4}-\d{2}-\d{2}$/u.test(compra.fecha)
            ? (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${compra.fecha}T00:00:00Z`)) / 86_400_000
            : Number.POSITIVE_INFINITY
          const dated = compra?.fecha === venta?.fecha && /^\d{4}-\d{2}-\d{2}$/u.test(compra?.fecha ?? '') &&
            readingAge >= 0 && readingAge <= 7 &&
            new Date(`${compra.fecha}T00:00:00Z`).toISOString().slice(0, 10) === compra.fecha
          if (!dated ||
              !Number.isFinite(Number(compra?.valor)) || !Number.isFinite(Number(venta?.valor)) ||
              Number(compra.valor) <= 0 || Number(venta.valor) < Number(compra.valor)) {
            throw Object.assign(new Error('Hacienda no devolvió una lectura USD/CRC válida'), { providerStatus: 502 })
          }
          reading = { compra: compra.valor, venta: venta.valor }
        }
      } catch (error) {
        status = error.providerStatus ?? null
      }
      if (reading) {
        const { rowCount } = await db.query(
          `INSERT INTO public.tipos_cambio (fecha, compra, venta, fuente)
           VALUES ($1, $2, $3, $4) ON CONFLICT (fecha) DO NOTHING`,
          [day, reading.compra, reading.venta, rateSource],
        )
        const stored = await exchangeFor(day, db)
        if (stored?.fecha === day) {
          await integrationLog(db, 'Hacienda', 'Sincronización USD/CRC', 200, 'lectura disponible', rateSource)
          return { ...stored, desactualizada: false, creada: rowCount === 1 }
        }
      }
      const previous = await exchangeFor(day, db)
      await integrationLog(db, 'Hacienda', 'Sincronización USD/CRC', status,
        previous ? 'última lectura conservada' : 'sin lectura disponible', rateSource)
      return { ...previous, fuente: rateSource, desactualizada: true, creada: false,
        aviso: previous ? 'No se pudo actualizar. Se muestra la última lectura disponible.'
          : 'No se pudo actualizar y no hay una lectura disponible.' }
    },
  }
}
