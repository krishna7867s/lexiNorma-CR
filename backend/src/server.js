import { createApp } from './app.js'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolveAppOrigin } from './config/appOrigin.js'
import { checkDatabaseConnection, createDatabasePool } from './config/database.js'
import { createCases } from './models/cases.js'
import { createAccounts } from './models/accounts.js'
import { createApiRouter } from './routes/auth.js'
import { createProviders } from './services/providers.js'

const host = process.env.HOST ?? '127.0.0.1'
const port = Number(process.env.PORT ?? 3000)
const production = process.env.NODE_ENV === 'production'

if (production && process.env.LEXI_DEMO_PROVIDERS === 'true') {
  throw new Error('Desactivá LEXI_DEMO_PROVIDERS para arrancar en producción.')
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT debe ser un entero entre 1 y 65535.')
}

const secret = process.env.JWT_SECRET
const ttl = Number(process.env.SESSION_TTL_SECONDS ?? 1800)
if (!secret || Buffer.byteLength(secret) < 32) {
  throw new Error('Configurá JWT_SECRET con al menos 32 bytes en backend/.env.')
}
if (!Number.isInteger(ttl) || ttl < 1 || ttl > 86400) {
  throw new Error('SESSION_TTL_SECONDS debe estar entre 1 y 86400.')
}

const secure = process.env.COOKIE_SECURE === 'true'
const origin = resolveAppOrigin()
if (production && !secure) {
  throw new Error('Configurá COOKIE_SECURE=true para iniciar en producción.')
}
const webRoot = process.env.SERVE_WEB === 'true'
  ? fileURLToPath(new URL('../../frontend/dist/', import.meta.url)) : undefined
if (webRoot && !existsSync(new URL('../../frontend/dist/index.html', import.meta.url))) {
  throw new Error('Ejecutá npm run build antes de iniciar Express con SERVE_WEB=true.')
}
if ((production || (webRoot && secure)) &&
    (!URL.canParse(origin) || !origin.startsWith('https://') || new URL(origin).origin !== origin)) {
  throw new Error('Configurá APP_ORIGIN con el origen HTTPS público, sin barra final.')
}
const pool = createDatabasePool()
if (production) {
  try {
    await checkDatabaseConnection(pool)
  } catch (error) {
    // Log only the driver error code; never expose DATABASE_URL or its credentials.
    console.error('PostgreSQL startup check failed:', error?.code ?? error?.name ?? 'unknown error')
    await pool.end()
    throw new Error('PostgreSQL no respondió a la verificación de arranque. Revisá la conexión y el certificado del backend.')
  }
}
const app = createApp(createApiRouter({
  accounts: createAccounts(pool),
  cases: createCases(pool),
  pool,
  providers: createProviders(pool),
  secret,
  ttl,
  secure,
  origin,
}), { secure, webRoot, readinessCheck: () => checkDatabaseConnection(pool) })

app.listen(port, host, () => {
  console.log(`LexiNorma CR en http://${host}:${port}`)
}).on('error', (error) => {
  console.error('No se pudo iniciar LexiNorma CR.', error.message)
  process.exitCode = 1
})
