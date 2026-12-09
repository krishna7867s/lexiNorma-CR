import { date, todayCR } from './agentAccess.js'
import { identification } from './agentOperations.js'

const haciendaUrl = 'https://api.hacienda.go.cr/fe/ae'
const bccrUrl = 'https://gee.bccr.fi.cr/Indicadores/Suscripciones/WS/wsindicadoreseconomicos.asmx/ObtenerIndicadoresEconomicosXML'
const requestOptions = () => ({ signal: AbortSignal.timeout(5000), redirect: 'error' })

async function integrationLog(db, service, action, status, result, source) {
  const { rows } = await db.query(
    `INSERT INTO public.bitacoras_integraciones (servicio, endpoint_accion, estado_http, exito, detalle_respuesta)
     VALUES ($1, $2, $3, $4, $5) RETURNING creado_en AS fecha_consulta`,
    [service, action, status, status === 200, `${source} · ${result}`],
  )
  return rows[0]?.fecha_consulta
}

function decodeXml(value) {
  return value.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
}

async function indicator(code, day, env, request) {
  const [year, month, dateOfMonth] = day.split('-')
  const formatted = `${dateOfMonth}/${month}/${year}`
  const response = await request(bccrUrl, {
    ...requestOptions(),
    method: 'POST',
    body: new URLSearchParams({
      Indicador: code, FechaInicio: formatted, FechaFinal: formatted,
      Nombre: env.BCCR_NAME, SubNiveles: 'N', CorreoElectronico: env.BCCR_EMAIL, Token: env.BCCR_TOKEN,
    }),
  })
  if (!response.ok) throw Object.assign(new Error('BCCR no disponible'), { providerStatus: response.status })
  const xml = decodeXml(await response.text())
  const match = xml.match(/<NUM_VALOR>\s*(\d{1,8}(?:\.\d{1,8})?)\s*<\/NUM_VALOR>/i)
  if (!match || Number(match[1]) < 0.0001 || !/<DES_FECHA>/i.test(xml)) {
    throw new Error('BCCR no devolvió un indicador válido')
  }
  const timestamp = xml.match(/<DES_FECHA>\s*(\d{4}-\d{2}-\d{2})/i)?.[1]
  if (timestamp !== day) throw new Error('La lectura del BCCR corresponde a otra fecha')
  return match[1]
}

export function createProviders(pool, env = process.env, request = fetch) {
  const simulated = env.LEXI_DEMO_PROVIDERS === 'true'
  const rateSource = simulated ? 'BCCR simulado' : 'BCCR'
  const taxSource = simulated ? 'Hacienda simulada' : 'Hacienda'

  async function exchangeFor(reference, db = pool) {
    const { rows: [rate] } = await db.query(
      `SELECT fecha::text, compra::text, venta::text, fuente FROM public.tipos_cambio_bccr
       WHERE fecha <= $1 AND fuente = $2 ORDER BY fecha DESC LIMIT 1`, [date(reference), rateSource],
    )
    return rate
  }

  return {
    simulated,
    exchangeFor,
    async hacienda(value, db = pool, type) {
      const issuer = identification(value, type)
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
      return { estado: state, fuente: taxSource, fecha_consulta: queriedAt, situacion: situation ?? null }
    },

    async refreshExchange(db = pool) {
      const day = todayCR()
      let reading
      let status = null
      try {
        if (simulated) {
          if (env.LEXI_SIMULATE_BCCR_FAILURE === 'true') {
            throw Object.assign(new Error('Falla simulada'), { providerStatus: 503 })
          }
          reading = { compra: '500.25', venta: '510.75' }
        } else {
          if (!env.BCCR_NAME || !env.BCCR_EMAIL || !env.BCCR_TOKEN) throw new Error('Sin suscripción BCCR')
          const [compra, venta] = await Promise.all(['317', '318'].map(code => indicator(code, day, env, request)))
          if (Number(compra) > Number(venta)) throw new Error('Lectura inconsistente del BCCR')
          reading = { compra, venta }
        }
      } catch (error) {
        status = error.providerStatus ?? null
      }
      if (reading) {
        const { rowCount } = await db.query(
          `INSERT INTO public.tipos_cambio_bccr (fecha, compra, venta, fuente)
           VALUES ($1, $2, $3, $4) ON CONFLICT (fecha) DO NOTHING`,
          [day, reading.compra, reading.venta, rateSource],
        )
        const stored = await exchangeFor(day, db)
        if (stored?.fecha === day) {
          await integrationLog(db, 'BCCR', 'Sincronización USD/CRC', 200, 'lectura disponible', rateSource)
          return { ...stored, desactualizada: false, creada: rowCount === 1 }
        }
      }
      const previous = await exchangeFor(day, db)
      await integrationLog(db, 'BCCR', 'Sincronización USD/CRC', status,
        previous ? 'última lectura conservada' : 'sin lectura disponible', rateSource)
      return { ...previous, fuente: rateSource, desactualizada: true, creada: false,
        aviso: previous ? 'No se pudo actualizar. Se muestra la última lectura disponible.'
          : 'No se pudo actualizar y no hay una lectura disponible.' }
    },
  }
}
