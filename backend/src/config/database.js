import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'

export function createDatabasePool() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('Configurá DATABASE_URL en backend/.env.')
  }

  let url
  try {
    url = new URL(connectionString)
  } catch {
    throw new Error('DATABASE_URL debe ser una URI PostgreSQL válida.')
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
      !url.username || !url.password || url.pathname.length < 2) {
    throw new Error('DATABASE_URL debe incluir servidor, usuario, contraseña y base de datos.')
  }

  // Keep TLS settings explicit so URI parameters cannot override certificate verification.
  url.search = ''
  const bundledSupabaseCa = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../certs/prod-ca-2021.crt',
  )
  const isSupabaseHost = url.hostname.endsWith('.supabase.com') ||
    url.hostname.endsWith('.supabase.co')
  const caPath = process.env.DATABASE_CA_FILE ||
    (isSupabaseHost && existsSync(bundledSupabaseCa) ? bundledSupabaseCa : undefined)
  const ssl = { rejectUnauthorized: true }
  if (caPath) ssl.ca = readFileSync(caPath, 'utf8')

  const pool = new Pool({
    connectionString: url.toString(),
    ssl,
    max: 5,
    connectionTimeoutMillis: 5000,
  })

  pool.on('error', (error) => {
    console.error('Se interrumpió una conexión inactiva de PostgreSQL.', error.code ?? error.name)
  })
  return pool
}

/**
 * Verifica que el pool de PostgreSQL responda correctamente.
 */
export async function checkDatabaseConnection(pool) {
  await pool.query({ text: 'SELECT 1', query_timeout: 5000 })
  return true
}
