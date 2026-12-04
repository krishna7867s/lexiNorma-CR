import { createApp } from './app.js'
import { createDatabasePool } from './config/database.js'
import { createCases } from './models/cases.js'
import { createAccounts } from './models/accounts.js'
import { createApiRouter } from './routes/auth.js'
import { createProviders } from './services/providers.js'

const host = process.env.HOST ?? '127.0.0.1'
const port = Number(process.env.PORT ?? 3000)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT debe ser un entero entre 1 y 65535.')
}

const secret = process.env.JWT_SECRET
const ttl = Number(process.env.SESSION_TTL_SECONDS ?? 3600)
if (!secret || Buffer.byteLength(secret) < 32) {
  throw new Error('Configurá JWT_SECRET con al menos 32 bytes en backend/.env.')
}
if (!Number.isInteger(ttl) || ttl < 1 || ttl > 86400) {
  throw new Error('SESSION_TTL_SECONDS debe estar entre 1 y 86400.')
}

const secure = process.env.COOKIE_SECURE === 'true'
const pool = createDatabasePool()
const app = createApp(createApiRouter({
  accounts: createAccounts(pool),
  cases: createCases(pool),
  pool,
  providers: createProviders(pool),
  secret,
  ttl,
  secure,
  origin: process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173',
}), { secure })

app.listen(port, host, () => {
  console.log(`LexiNorma CR en http://${host}:${port}`)
}).on('error', (error) => {
  console.error('No se pudo iniciar LexiNorma CR.', error.message)
  process.exitCode = 1
})
